import type { Decorator } from '@storybook/react-vite'
import type { Ask, AssistantApi, AssistantEvent, ConversationRecord, EditWorkspace } from '../core/assistant'
import type { Document } from '../core/search'
import { AssistantSession } from '../hooks/useAssistant'
import { AssistantConversations } from '../hooks/useConversations'

type StoryAssistant = {
  // The Reply to every Question.
  reply: string
  // The Workspace Events (or any others) sent with the Reply to a Question, before its text.
  workspace?: (question: string) => AssistantEvent[]
  // The documents the Assistant API finds for a Query the user types in the Search widget; none by default.
  found?: (query: string) => Document[]
  // Every Question fails until `recover()` is called.
  fails?: boolean
  // Every edit of the Workspace fails until `recover()` is called.
  editsFail?: boolean
  // Replies arrive only when `answer()` is called.
  slow?: boolean
  // Replies send their first word, and the rest only when `answer()` is called.
  streams?: boolean
  // Replies send their first word, then the stream breaks, until `recover()` is called.
  drops?: boolean
}

// A story's assistant: `ask` and `editWorkspace` to put in an AssistantSession, and the switches the story's play
// function can pull.
export function storyAssistant({
  reply,
  workspace = () => [],
  found = () => [],
  fails = false,
  editsFail = false,
  slow = false,
  streams = false,
  drops = false,
}: StoryAssistant) {
  let failing = fails
  let dropping = drops
  let editsFailing = editsFail
  let answerWaiting = () => {}
  const ask: Ask = async function* (question) {
    if (slow) await new Promise<void>((resolve) => (answerWaiting = resolve))
    if (failing) throw new Error('The Assistant API failed')
    yield { type: 'message.start', id: crypto.randomUUID() }
    yield* workspace(question)
    const firstWord = /^\S+\s*/.exec(reply)?.[0] ?? reply
    const [first, rest] = streams || dropping ? [firstWord, reply.slice(firstWord.length)] : [reply, '']
    yield { type: 'text.delta', text: first }
    if (dropping) throw new Error('The stream broke')
    if (streams) await new Promise<void>((resolve) => (answerWaiting = resolve))
    if (rest) yield { type: 'text.delta', text: rest }
    yield { type: 'message.end' }
  }
  // The version each edit gets: the UI only sends it back, so a count of the edits will do.
  let edits = 0
  const editWorkspace: EditWorkspace = async (id, { widget, query }) => {
    if (editsFailing) throw new Error('The Assistant API failed')
    edits += 1
    return { id, version: edits, widget, query, results: found(query) }
  }
  return {
    ask,
    editWorkspace,
    recover: () => {
      failing = false
      editsFailing = false
      dropping = false
    },
    answer: () => answerWaiting(),
  }
}

type StoryConversations = {
  // The Conversations the Assistant API keeps, newest first.
  conversations?: ConversationRecord[]
  // Listing and opening Conversations fail until `recover()` is called.
  fails?: boolean
  // Renaming and deleting Conversations fail until `recover()` is called.
  changesFail?: boolean
}

// A story's Assistant API with these Conversations: a new Conversation's first Question makes "new", titled by the
// Question, and every Question is answered "Done."; renaming and deleting change what it keeps. And the switch the
// story's play function can pull.
export function storyConversations({ conversations = [], fails = false, changesFail = false }: StoryConversations): {
  api: AssistantApi
  recover: () => void
} {
  const kept = conversations.map((conversation) => ({ ...conversation }))
  let failing = fails
  let changesFailing = changesFail
  const failed = () => Promise.reject(new Error('The Assistant API failed'))
  return {
    api: {
      ask: async function* (question, _workspace, conversationId) {
        if (!conversationId) {
          kept.unshift({ id: 'new', title: question, turns: [], workspace: undefined })
          yield { type: 'conversation.start', id: 'new', title: question }
        }
        yield { type: 'message.start', id: crypto.randomUUID() }
        yield { type: 'text.delta', text: 'Done.' }
        yield { type: 'message.end' }
      },
      editWorkspace: failed,
      listConversations: async () => (failing ? failed() : kept.map(({ id, title }) => ({ id, title }))),
      getConversation: async (id) => (failing ? failed() : kept.find((conversation) => conversation.id === id)),
      renameConversation: async (id, title) => {
        if (changesFailing) return failed()
        const conversation = kept.find((kept) => kept.id === id)!
        conversation.title = title
        return { id, title }
      },
      deleteConversation: async (id) => {
        if (changesFailing) return failed()
        kept.splice(
          kept.findIndex((conversation) => conversation.id === id),
          1,
        )
      },
    },
    recover: () => {
      failing = false
      changesFailing = false
    },
  }
}

// Storybook decorator: renders a widget story inside the Assistant's real Conversations, through the story's Assistant
// API, at the address of the Conversation with this id (none: a new one); going elsewhere calls `onOpen`.
export const withConversations =
  ({
    api,
    conversationId,
    onOpen = () => {},
  }: {
    api: AssistantApi
    conversationId?: string
    onOpen?: (conversationId: string | undefined, options: { replace: boolean }) => void
  }): Decorator =>
  (Story) => (
    <AssistantConversations api={api} conversationId={conversationId} onOpen={onOpen}>
      <Story />
    </AssistantConversations>
  )

// Storybook decorator: renders a widget story inside a real Assistant session that talks to the story's assistant.
export const withAssistant =
  ({ ask, editWorkspace }: { ask: Ask; editWorkspace: EditWorkspace }): Decorator =>
  (Story) => (
    <AssistantSession ask={ask} editWorkspace={editWorkspace}>
      <Story />
    </AssistantSession>
  )
