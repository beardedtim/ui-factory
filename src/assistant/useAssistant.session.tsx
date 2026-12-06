import { QueryClient } from '@tanstack/react-query'
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import { searchQueryOptions, useSearchWith } from '../search/useSearch.session'
import type {
  AssistantApi,
  AssistantEvent,
  Conversation,
  ConversationEntry,
  ConversationRecord,
  OpenWorkspace,
  Proposal,
  Workspace,
} from './assistant.logic'
import type { AssistantScreen } from './assistantScreen.logic'
import {
  ask as addQuestion,
  canAsk,
  canRetry,
  endsReply,
  kept,
  receive,
  retry as askAgain,
  stop as stopReply,
  streamEnded,
} from './conversation.logic'
import { appliedEdit, receiveProposal, updateWorkspace } from './workspace.logic'

const AssistantApiContext = createContext<AssistantApi | undefined>(undefined)

// What every Assistant session below it talks to: the Assistant API the server's settings name in the app, a Fake in
// stories and tests.
export function AssistantOutside({ assistantApi, children }: { assistantApi: AssistantApi; children: ReactNode }) {
  return <AssistantApiContext value={assistantApi}>{children}</AssistantApiContext>
}

// The Assistant API the Assistant's sessions talk to.
export function useAssistantApi(): AssistantApi {
  const assistantApi = use(AssistantApiContext)
  if (!assistantApi) throw new Error("The Assistant's sessions need an AssistantOutside above them")
  return assistantApi
}

// A Widget's Query and results, as the Workspace's Search session caches them.
const cached = ({ query, results }: OpenWorkspace) => ({
  key: searchQueryOptions(async () => ({ query, documents: results }), query).queryKey,
  result: { query, documents: results },
})

// One Assistant session: one Conversation with the assistant, and its Workspace, as the live Assistant Screen. It
// carries on the Conversation `from` as the Assistant API kept it; without one it starts empty, and the API makes the
// Conversation on its first Question, which `onStart` hears of, also when the session is gone by then. Once it is
// gone, a Reply still arriving for it changes nothing, but is not stopped.
//
// `ask(question)` sends nothing for an empty Question or while a Reply is pending, `stop()` cancels the pending Reply
// where it is, and `retry()` asks the last Question again if no Reply came or its stream broke. `apply()` makes the
// assistant's open Proposal, the latest one since the last Question, the user's own Edit, and `dismiss()` drops it.
//
// The Search Screen in the Workspace is a Search session this one drives. It starts afresh each time the assistant
// sends the Widget, from the assistant's Query and results, without searching again. Each Query the user types after
// that goes to the Assistant API, which searches, keeps it as the Widget's state, and answers with the results.
export function useAssistant({
  from,
  onStart = () => {},
}: { from?: ConversationRecord; onStart?: (conversation: ConversationEntry) => void } = {}): AssistantScreen {
  const { ask, editWorkspace } = useAssistantApi()
  const [conversation, setConversation] = useState<Conversation>(() => kept(from?.turns ?? []))
  // How many times the assistant has opened or changed the Widget.
  const [opened, setOpened] = useState(from?.workspace ? 1 : 0)
  // The Widget as the assistant last sent it, or as the user applied the assistant's Proposal: the user's own searches
  // do not change it. Numbered, so the Workspace's Search session starts afresh from each one.
  const [sent, setSent] = useState<{ widget: Workspace; number: number }>({ widget: from?.workspace, number: 0 })
  // The results of the Workspace's Search session, apart from every other Search session's: those sent with the
  // Widget, then those the Assistant API answers the user's searches with.
  const [results] = useState(() => {
    const cache = new QueryClient()
    if (from?.workspace) cache.setQueryData(cached(from.workspace).key, cached(from.workspace).result)
    return cache
  })
  const [proposal, setProposal] = useState<Proposal | undefined>(undefined)
  // The id of the Conversation, once the Assistant API made it, which each Question carries.
  const conversationId = useRef(from?.id)
  // The Workspace as the Assistant API holds it, which each Question carries: as the assistant last sent it, or as the
  // API answered the user's latest edit since.
  const held = useRef<Workspace>(from?.workspace)
  // Whether the session is still on screen, so a Reply still arriving for it changes nothing once it is gone.
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  // Cancels the pending Reply's request.
  const stopping = useRef<AbortController>(undefined)
  // Counts the user's edits and the assistant's changes, so only an answer to the latest of them is kept.
  const changes = useRef(0)
  // The Widget starts afresh from this state, as the API holds it.
  const show = (widget: Workspace) => {
    held.current = widget
    changes.current += 1
    results.clear()
    if (widget) results.setQueryData(cached(widget).key, cached(widget).result)
    setSent(({ number }) => ({ widget, number: number + 1 }))
  }
  // A Workspace Event replaces the Widget, as the assistant sent it; a Proposal replaces any earlier one.
  const receiveWorkspace = (event: AssistantEvent) => {
    setProposal((open) => receiveProposal(open, event))
    const widget = updateWorkspace(held.current, event)
    if (widget === held.current) return
    setOpened((times) => times + 1)
    show(widget)
  }
  // Applies the Reply's Events to the last Turn and to the Workspace as they arrive, and stops reading once the Reply
  // is over or the user stopped it, so nothing the stream does later reaches the next Turn; a failed request fails the
  // Turn, and one that breaks during the Reply interrupts it. Once the session is gone, it still reads the Reply to its
  // end, changing nothing: only Stop cancels the request, so leaving the Conversation does not stop its Reply.
  const answer = async (question: string) => {
    const { signal } = (stopping.current = new AbortController())
    try {
      for await (const event of ask(question, held.current, conversationId.current, signal)) {
        if (signal.aborted) return
        if (event.type === 'conversation.start') onStart({ id: event.id, title: event.title })
        if (live.current) {
          if (event.type === 'conversation.start') conversationId.current = event.id
          setConversation((turns) => receive(turns, event))
          receiveWorkspace(event)
        }
        if (endsReply(event)) break
      }
    } catch {
      // The Turn fails, or is interrupted, once the Events stop, below.
    }
    // A stopped Reply is already over, and the next Turn may have begun.
    if (!signal.aborted) setConversation(streamEnded)
  }
  // The user's search in the Workspace with this id: an Edit, which the Assistant API applies and answers with the
  // Widget's whole state.
  const edit = async (workspaceId: string, query: string) => {
    const change = (changes.current += 1)
    const widget = await editWorkspace(workspaceId, { widget: 'search', query })
    if (change === changes.current) held.current = widget
    return { query: widget.query, documents: widget.results }
  }
  const workspaceId = sent.widget?.id ?? ''
  const search = useSearchWith((query) => edit(workspaceId, query), {
    query: sent.widget?.query,
    // An empty Query runs no search, so the API hears of it once the user settles on it.
    onQueryChange: (next) => {
      if (next === '') edit(workspaceId, '').catch(() => {})
    },
    cache: results,
    restart: sent.number,
  })
  const last = conversation.at(-1)
  return {
    conversation,
    workspace: sent.widget && { widget: sent.widget.widget, search, sent: sent.number, opened },
    ask: (question) => {
      if (!canAsk(conversation, question)) return
      setConversation((turns) => addQuestion(turns, question))
      setProposal(undefined)
      void answer(question.trim())
    },
    stop: () => {
      stopping.current?.abort()
      setConversation(stopReply)
    },
    retry: () => {
      if (!last || !canRetry(conversation)) return
      setConversation(askAgain)
      setProposal(undefined)
      void answer(last.question)
    },
    proposal,
    // The Proposal goes once the API has made it the Widget's state; if the API fails, it stays to try again.
    apply: async () => {
      if (!proposal) return
      const change = (changes.current += 1)
      const widget = await editWorkspace(proposal.id, appliedEdit(proposal)).catch(() => undefined)
      if (!widget || change !== changes.current) return
      show(widget)
      setProposal((open) => (open === proposal ? undefined : open))
    },
    dismiss: () => setProposal(undefined),
  }
}
