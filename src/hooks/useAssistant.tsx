import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import type {
  Ask,
  AssistantEvent,
  Conversation,
  ConversationEntry,
  ConversationRecord,
  EditWorkspace,
  OpenWorkspace,
  Proposal,
  Workspace,
} from '../core/assistant'
import type { SearchResult, SearchScreen } from '../search/search.logic'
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
} from '../features/conversation'
import { appliedEdit, receiveProposal, updateWorkspace } from '../features/workspace'
import { SearchOutside, searchQueryOptions, useSearch } from '../search/useSearch.session'

// What widgets get from an Assistant session: its Conversation, its Reply shown as it arrives, its Workspace as the
// assistant last sent it (the user's own edits do not change it), `ask(question)`, which sends nothing for an empty
// Question or while a Reply is pending, `stop()`, which cancels the pending Reply where it is, and `retry()`, which asks
// the last Question again if no Reply came or its stream broke. And the assistant's open Proposal, if any: the
// latest one since the last Question, which `apply()` makes the user's own Edit and `dismiss()` drops.
type Assistant = {
  conversation: Conversation
  workspace: Workspace
  ask: (question: string) => void
  stop: () => void
  retry: () => void
  proposal: Proposal | undefined
  apply: () => Promise<void>
  dismiss: () => void
}

// What the Workspace's Search session gets from its Assistant session: the Workspace as the assistant last sent it, or
// as the user applied the assistant's Proposal, numbered, so each time it starts afresh, and the search that goes
// through the Assistant API to the Workspace with this id.
type WorkspaceSearch = {
  sent: { widget: Workspace; number: number }
  search: (workspaceId: string, query: string) => Promise<SearchResult>
}

const AssistantContext = createContext<(Assistant & WorkspaceSearch) | undefined>(undefined)

// One Conversation with the assistant that `ask` reaches, and its Workspace, which the user edits with
// `editWorkspace`, for useAssistant and WorkspaceSearchSession below it. It carries on the Conversation `from` as the
// Assistant API kept it; without one it starts empty, and the API makes the Conversation on its first Question, which
// `onStart` hears of. Once it is gone, a Reply still arriving for it changes nothing, but is not stopped.
export function AssistantSession({
  ask,
  editWorkspace,
  from,
  onStart = () => {},
  children,
}: {
  ask: Ask
  editWorkspace: EditWorkspace
  from?: ConversationRecord
  onStart?: (conversation: ConversationEntry) => void
  children: ReactNode
}) {
  const [conversation, setConversation] = useState<Conversation>(() => kept(from?.turns ?? []))
  const [workspace, setWorkspace] = useState<Workspace>(from?.workspace)
  const [sent, setSent] = useState<WorkspaceSearch['sent']>({ widget: from?.workspace, number: 0 })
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
    setSent(({ number }) => ({ widget, number: number + 1 }))
  }
  // A Workspace Event replaces the Widget, as the assistant sent it; a Proposal replaces any earlier one.
  const receiveWorkspace = (event: AssistantEvent) => {
    setProposal((open) => receiveProposal(open, event))
    const widget = updateWorkspace(held.current, event)
    if (widget === held.current) return
    setWorkspace(widget)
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
        if (live.current) {
          if (event.type === 'conversation.start') {
            conversationId.current = event.id
            onStart({ id: event.id, title: event.title })
          }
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
  const last = conversation.at(-1)
  return (
    <AssistantContext
      value={{
        conversation,
        workspace,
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
        sent,
        search: async (workspaceId, query) => {
          const change = (changes.current += 1)
          const widget = await editWorkspace(workspaceId, { widget: 'search', query })
          if (change === changes.current) held.current = widget
          return { query: widget.query, documents: widget.results }
        },
      }}
    >
      {children}
    </AssistantContext>
  )
}

// The Assistant session this widget is in.
export function useAssistant(): Assistant {
  return useSession()
}

// The Search session of the Search widget in the Workspace, its Search Screen handed to `children`; nothing while no
// Search widget is open. It starts afresh each time the assistant sends the Widget, from the assistant's Query and
// results, without searching again. Each Query the user types after that goes to the Assistant API, which searches,
// keeps it as the Widget's state, and answers with the results.
export function WorkspaceSearchSession({ children }: { children: (screen: SearchScreen) => ReactNode }) {
  const { sent, search } = useSession()
  if (sent.widget?.widget !== 'search') return null
  return (
    <SentSearch key={sent.number} widget={sent.widget} search={search}>
      {children}
    </SentSearch>
  )
}

function SentSearch({
  widget: { id, query, results },
  search: searchWorkspace,
  children,
}: {
  widget: OpenWorkspace
  search: WorkspaceSearch['search']
  children: (screen: SearchScreen) => ReactNode
}) {
  const search = (next: string) => searchWorkspace(id, next)
  // A cache of its own, so its results never mix with another Search session's, starting with the assistant's results.
  // A cached result shows without searching again; a new Query always searches.
  const [cache] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { refetchOnMount: false } } })
    client.setQueryData(searchQueryOptions(search, query).queryKey, { query, documents: results })
    return client
  })
  return (
    <QueryClientProvider client={cache}>
      <SearchOutside searchDocuments={search}>
        <SentSearchScreen query={query} search={search}>
          {children}
        </SentSearchScreen>
      </SearchOutside>
    </QueryClientProvider>
  )
}

function SentSearchScreen({
  query,
  search,
  children,
}: {
  query: string
  search: (query: string) => Promise<SearchResult>
  children: (screen: SearchScreen) => ReactNode
}) {
  const screen = useSearch({
    query,
    // An empty Query runs no search, so the API hears of it once the user settles on it.
    onQueryChange: (next) => {
      if (next === '') search('').catch(() => {})
    },
  })
  return children(screen)
}

function useSession() {
  const session = use(AssistantContext)
  if (!session) throw new Error('useAssistant and WorkspaceSearchSession need an AssistantSession above them')
  return session
}
