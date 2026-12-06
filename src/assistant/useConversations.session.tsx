import { QueryClient, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useAddresses } from '../shell/outside.session'
import type { ConversationEntry, ConversationRecord } from './assistant.logic'
import type { HistoryScreen } from './assistantScreen.logic'
import { useAssistantApi } from './useAssistant.session'

// The Conversation at the address. Open: on screen, as an Assistant session that starts from `from`, the Conversation
// as the Assistant API keeps it (none: a new one), and tells `onStart` of the Conversation the API makes for it;
// numbered, so each Conversation the user goes to starts its session afresh. Or loading from the Assistant API, not
// known to it, or failed to load, with `retry()`.
type CurrentConversation =
  | {
      status: 'open'
      number: number
      from: ConversationRecord | undefined
      onStart: (conversation: ConversationEntry) => void
    }
  | { status: 'loading' | 'not-found' | 'failed'; retry: () => void }

// The Conversation on screen: the id it has, if any, and whether the Assistant API made it on this screen, so it needs
// no loading. Numbered, so each Conversation the user goes to starts afresh.
type Shown = { id: string | undefined; startedHere: boolean; number: number }

// The Assistant's Conversations: History, as the live history's Screen, and the Conversation at the address, whose id
// is `conversationId` (none: a new Conversation). Going to another Conversation, or to a new one, is `onOpen`'s
// business; the first Question of a new Conversation goes, with `replace`, to the address of the Conversation the API
// made for it, and the chat carries on there.
//
// `open(id)` goes to the address of the Conversation with this id, or of a new one. History shows `rename(id, title)`
// and `delete(id)` once the API confirms them, deleting the one on screen going to a new one.
export function useConversations({
  conversationId,
  onOpen,
}: {
  conversationId?: string
  onOpen: (conversationId: string | undefined, options: { replace: boolean }) => void
}): { history: HistoryScreen; current: CurrentConversation } {
  const api = useAssistantApi()
  const { conversation: conversationHref } = useAddresses()
  // A cache of its own: whatever fails shows at once, with Retry, and nothing is fetched again behind the user's back.
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }),
  )
  const list = useQuery({ queryKey: ['conversations'], queryFn: () => api.listConversations() }, cache)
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
  // The Conversation on screen now, if the Assistant still is, for what the API confirms after the user went elsewhere.
  const onScreen = useRef<Shown | undefined>(shown)
  useEffect(() => {
    onScreen.current = shown
    return () => {
      onScreen.current = undefined
    }
  })
  // The address the user went to last: when it changes to another Conversation than the one on screen, that one shows.
  const [address, setAddress] = useState(conversationId)
  if (conversationId !== address) {
    setAddress(conversationId)
    if (conversationId !== shown.id) setShown({ id: conversationId, startedHere: false, number: shown.number + 1 })
  }
  // A Conversation the user goes to is loaded afresh each time, as the API keeps it now.
  const toLoad = shown.startedHere ? undefined : shown.id
  const loaded = useQuery(
    {
      queryKey: ['conversation', toLoad],
      // `null`: the API does not know the Conversation.
      queryFn: async () => (await api.getConversation(toLoad!)) ?? null,
      enabled: toLoad !== undefined,
      staleTime: Infinity,
      gcTime: 0,
    },
    cache,
  )
  return {
    history: {
      state: list.data
        ? {
            kind: 'loaded',
            conversations: list.data.map(({ id, title }) => ({
              id,
              title,
              href: conversationHref(id),
              current: id === shown.id,
            })),
          }
        : list.isError
          ? { kind: 'failed' }
          : { kind: 'loading' },
      newHref: conversationHref(),
      changeFailed,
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
      delete: async (id) => {
        const removed = await change(async () => {
          await api.deleteConversation(id)
          return (conversations) => conversations.filter((entry) => entry.id !== id)
        })
        if (removed && id === onScreen.current?.id) openNew({ replace: true })
      },
    },
    current:
      toLoad === undefined || loaded.data
        ? {
            status: 'open',
            number: shown.number,
            from: loaded.data ?? undefined,
            // History is listed again each time the API makes a Conversation, even one the user has left meanwhile;
            // only the one still on screen moves to its address.
            onStart: ({ id }) => {
              void cache.invalidateQueries({ queryKey: ['conversations'] })
              if (onScreen.current?.number !== shown.number) return
              setShown((on) => ({ ...on, id, startedHere: true }))
              onOpen(id, { replace: true })
            },
          }
        : {
            status: loaded.data === null ? 'not-found' : loaded.isError ? 'failed' : 'loading',
            retry: () => void loaded.refetch(),
          },
  }
}
