import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Ask, AssistantApi, ConversationEntry, ConversationRecord, EditWorkspace } from '../core/assistant'
import { AssistantSession } from './useAssistant'

// What the History widget gets: the user's Conversations as the Assistant API lists them, newest first, or that they
// are loading or failed to load, with `retry()`; the id of the Conversation on screen, if the API made it yet;
// `open(id)`, which goes to the address of the Conversation with this id, or of a new one; `rename(id, title)` and
// `remove(id)`, which History shows once the API confirms them, deleting the one on screen going to a new one; and
// whether the last of those failed, until the next one is saved.
type History = {
  state: { kind: 'loading' } | { kind: 'failed' } | { kind: 'loaded'; conversations: ConversationEntry[] }
  current: string | undefined
  retry: () => void
  open: (conversationId: string | undefined) => void
  rename: (conversationId: string, title: string) => Promise<void>
  remove: (conversationId: string) => Promise<void>
  changeFailed: boolean
}

// What a widget gets about the Conversation at the address: open (on screen, in CurrentConversation), loading from the
// Assistant API, not known to it, or failed to load, with `retry()`.
type Current = { status: 'open' | 'loading' | 'not-found' | 'failed'; retry: () => void }

// The Conversation on screen: the id it has, if any, and whether the Assistant API made it on this screen, so it needs
// no loading. Numbered, so each Conversation the user goes to starts afresh.
type Shown = { id: string | undefined; startedHere: boolean; number: number }

const ConversationsContext = createContext<
  | {
      history: History
      current: Current
      shown: Shown
      record: ConversationRecord | undefined
      ask: Ask
      editWorkspace: EditWorkspace
      started: (conversation: ConversationEntry) => void
    }
  | undefined
>(undefined)

// The Assistant's Conversations, through `api`, for useHistory, useCurrentConversation and CurrentConversation below
// it: History, and the Conversation at the address, whose id is `conversationId` (none: a new Conversation). Going to
// another Conversation, or to a new one, is `onOpen`'s business; the first Question of a new Conversation goes, with
// `replace`, to the address of the Conversation the API made for it, and the chat carries on there.
export function AssistantConversations(props: {
  api: AssistantApi
  conversationId: string | undefined
  onOpen: (conversationId: string | undefined, options: { replace: boolean }) => void
  children: ReactNode
}) {
  // A cache of its own: whatever fails shows at once, with Retry, and nothing is fetched again behind the user's back.
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }),
  )
  return (
    <QueryClientProvider client={cache}>
      <Conversations {...props} />
    </QueryClientProvider>
  )
}

function Conversations({
  api,
  conversationId,
  onOpen,
  children,
}: {
  api: AssistantApi
  conversationId: string | undefined
  onOpen: (conversationId: string | undefined, options: { replace: boolean }) => void
  children: ReactNode
}) {
  const cache = useQueryClient()
  const list = useQuery({ queryKey: ['conversations'], queryFn: () => api.listConversations() })
  const [changeFailed, setChangeFailed] = useState(false)
  // History once the API confirmed a change, or that it failed and History stays as it was.
  const change = async (
    request: () => Promise<(conversations: ConversationEntry[]) => ConversationEntry[]>,
  ): Promise<boolean> => {
    try {
      const changed = await request()
      cache.setQueryData<ConversationEntry[]>(['conversations'], (conversations) => conversations && changed(conversations))
      setChangeFailed(false)
      return true
    } catch {
      setChangeFailed(true)
      return false
    }
  }
  // Goes to a new, empty Conversation, even from the address of one whose first Question is unanswered.
  const openNew = (options: { replace: boolean }) => {
    setShown((on) => ({ id: undefined, startedHere: false, number: on.number + 1 }))
    onOpen(undefined, options)
  }
  const [shown, setShown] = useState<Shown>({ id: conversationId, startedHere: false, number: 0 })
  // The id of the Conversation on screen now, for a delete the API confirms after the user went elsewhere.
  const onScreen = useRef(shown.id)
  useEffect(() => {
    onScreen.current = shown.id
  })
  // The address the user went to last: when it changes to another Conversation than the one on screen, that one shows.
  const [address, setAddress] = useState(conversationId)
  if (conversationId !== address) {
    setAddress(conversationId)
    if (conversationId !== shown.id) setShown({ id: conversationId, startedHere: false, number: shown.number + 1 })
  }
  // A Conversation the user goes to is loaded afresh each time, as the API keeps it now.
  const toLoad = shown.startedHere ? undefined : shown.id
  const loaded = useQuery({
    queryKey: ['conversation', toLoad],
    // `null`: the API does not know the Conversation.
    queryFn: async () => (await api.getConversation(toLoad!)) ?? null,
    enabled: toLoad !== undefined,
    staleTime: Infinity,
    gcTime: 0,
  })
  const status: Current['status'] =
    toLoad === undefined || loaded.data
      ? 'open'
      : loaded.data === null
        ? 'not-found'
        : loaded.isError
          ? 'failed'
          : 'loading'
  return (
    <ConversationsContext
      value={{
        history: {
          state: list.data
            ? { kind: 'loaded', conversations: list.data }
            : list.isError
              ? { kind: 'failed' }
              : { kind: 'loading' },
          current: shown.id,
          retry: () => void list.refetch(),
          open: (id) => (id === undefined ? openNew({ replace: false }) : onOpen(id, { replace: false })),
          // An empty title keeps the old one.
          rename: async (id, title) => {
            if (!title.trim()) return
            await change(async () => {
              const renamed = await api.renameConversation(id, title.trim())
              return (conversations) => conversations.map((entry) => (entry.id === id ? renamed : entry))
            })
          },
          // If the deleted Conversation is on screen by then, its address is replaced, so Back does not return to it.
          remove: async (id) => {
            const removed = await change(async () => {
              await api.deleteConversation(id)
              return (conversations) => conversations.filter((entry) => entry.id !== id)
            })
            if (removed && id === onScreen.current) openNew({ replace: true })
          },
          changeFailed,
        },
        current: { status, retry: () => void loaded.refetch() },
        shown,
        record: loaded.data ?? undefined,
        // History is listed again each time the API makes a Conversation, even one the user has left meanwhile.
        ask: async function* (...question) {
          for await (const event of api.ask(...question)) {
            if (event.type === 'conversation.start') void cache.invalidateQueries({ queryKey: ['conversations'] })
            yield event
          }
        },
        editWorkspace: api.editWorkspace,
        started: ({ id }) => {
          setShown((on) => ({ ...on, id, startedHere: true }))
          onOpen(id, { replace: true })
        },
      }}
    >
      {children}
    </ConversationsContext>
  )
}

// The Assistant's History.
export function useHistory(): History {
  return useConversations().history
}

// Whether the Conversation at the address is open, loading, unknown, or failed to load.
export function useCurrentConversation(): Current {
  return useConversations().current
}

// The Assistant session of the Conversation on screen, once it is open, for useAssistant and WorkspaceSearchSession
// below it: it starts afresh, from the Conversation as the API keeps it, each time the user goes to another one.
export function CurrentConversation({ children }: { children: ReactNode }) {
  const { shown, record, ask, editWorkspace, started } = useConversations()
  return (
    <AssistantSession
      key={shown.number}
      ask={ask}
      editWorkspace={editWorkspace}
      from={record}
      onStart={started}
    >
      {children}
    </AssistantSession>
  )
}

function useConversations() {
  const conversations = use(ConversationsContext)
  if (!conversations)
    throw new Error('useHistory, useCurrentConversation and CurrentConversation need AssistantConversations above them')
  return conversations
}
