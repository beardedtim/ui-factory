import type { AssistantApi, AssistantEvent, ConversationRecord, KeptTurn, OpenWorkspace } from './assistant.logic'
import type { Document } from '../search/search.logic'

// What the fake Assistant API holds, and the switches it starts with.
export type FakeAssistantApi = {
  // The Reply to every Question; "Done." by default.
  reply?: string
  // The Workspace Events (or any others) sent with the Reply to a Question, before its text; none by default.
  workspace?: (question: string) => AssistantEvent[]
  // The documents the API finds for a Query the user types in the Search widget; none by default.
  found?: (query: string) => Document[]
  // The Conversations the API keeps, newest first; none by default.
  conversations?: ConversationRecord[]
  // Every Question, and listing and opening Conversations, fail until `recover()` is called.
  fails?: boolean
  // Every edit of the Workspace fails until `recover()` is called.
  editsFail?: boolean
  // Renaming and deleting Conversations fail until `recover()` is called.
  changesFail?: boolean
  // Replies arrive only when `answer()` is called.
  slow?: boolean
  // Replies send their first word, and the rest only when `answer()` is called.
  streams?: boolean
  // Replies send their first word, then the stream breaks, until `recover()` is called.
  drops?: boolean
}

// The one fake Assistant API, for tests and stories, which keeps the Assistant API contract
// (assistantApi.logic.contract.ts): `api`, and the switches a test or a story's play function can pull. A Question
// in no Conversation makes a new one, "new-1", "new-2"…, titled by the Question; the API keeps each answered Turn, and
// the Workspace the Reply opened, as the user edits it. Like the real one, it fails for a Conversation or a Workspace it
// does not know.
export function fakeAssistantApi({
  reply = 'Done.',
  workspace = () => [],
  found = () => [],
  conversations = [],
  fails = false,
  editsFail = false,
  changesFail = false,
  slow = false,
  streams = false,
  drops = false,
}: FakeAssistantApi = {}) {
  const kept = conversations.map((conversation) => ({ ...conversation, turns: [...conversation.turns] }))
  const workspaces = new Map<string, OpenWorkspace>()
  let made = 0
  let failing = fails
  let editsFailing = editsFail
  let changesFailing = changesFail
  let dropping = drops
  let answerWaiting = () => {}
  const waitForAnswer = () => new Promise<void>((resolve) => (answerWaiting = resolve))
  const failed = () => Promise.reject(new Error('The Assistant API failed'))
  const find = (id: string) => kept.find((conversation) => conversation.id === id)

  const api: AssistantApi = {
    ask: async function* (question, _workspace, conversationId) {
      if (slow) await waitForAnswer()
      if (failing) throw new Error('The Assistant API failed')
      let conversation = conversationId === undefined ? undefined : find(conversationId)
      if (conversationId !== undefined && !conversation) throw new Error('No such Conversation')
      if (conversationId === undefined) {
        made += 1
        conversation = { id: `new-${made}`, title: question, turns: [], workspace: undefined }
        kept.unshift(conversation)
        yield { type: 'conversation.start', id: conversation.id, title: question }
      }
      yield { type: 'message.start', id: crypto.randomUUID() }
      for (const event of workspace(question)) {
        if (event.type === 'workspace.update') {
          const { id, version, widget, query, results } = event
          const opened = { id, version, widget, query, results }
          workspaces.set(id, opened)
          if (conversation) conversation.workspace = opened
        }
        yield event
      }
      const firstWord = /^\S+\s*/.exec(reply)?.[0] ?? reply
      const [first, rest] = streams || dropping ? [firstWord, reply.slice(firstWord.length)] : [reply, '']
      yield { type: 'text.delta', text: first }
      if (dropping) throw new Error('The stream broke')
      if (streams) await waitForAnswer()
      if (rest) yield { type: 'text.delta', text: rest }
      const turn: KeptTurn = { question, parts: [{ type: 'text', text: reply }] }
      conversation?.turns.push(turn)
      yield { type: 'message.end' }
    },
    editWorkspace: async (id, { widget, query }) => {
      if (editsFailing) throw new Error('The Assistant API failed')
      const held = workspaces.get(id) ?? kept.find(({ workspace }) => workspace?.id === id)?.workspace
      if (!held) throw new Error('No such Workspace')
      const edited = { id, version: held.version + 1, widget, query, results: found(query) }
      workspaces.set(id, edited)
      for (const conversation of kept) if (conversation.workspace?.id === id) conversation.workspace = edited
      return edited
    },
    listConversations: async () => (failing ? failed() : kept.map(({ id, title }) => ({ id, title }))),
    getConversation: async (id) => (failing ? failed() : find(id)),
    renameConversation: async (id, title) => {
      const conversation = find(id)
      if (changesFailing || !conversation) return failed()
      conversation.title = title.trim()
      return { id, title: conversation.title }
    },
    deleteConversation: async (id) => {
      const conversation = find(id)
      if (changesFailing || !conversation) return failed()
      kept.splice(kept.indexOf(conversation), 1)
    },
  }
  return {
    api,
    recover: () => {
      failing = false
      editsFailing = false
      changesFailing = false
      dropping = false
    },
    answer: () => answerWaiting(),
  }
}
