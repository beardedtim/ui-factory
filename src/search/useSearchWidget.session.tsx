import { QueryClient, useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { Widget, WorkspaceEdit } from '../assistant/assistant.logic'
import type { DocumentScreen } from '../documents/document.logic'
import { useDocumentById } from '../documents/useDocument.session'
import type { SearchScreen } from './search.logic'
import type { SearchWidgetState } from './searchWidget.logic'
import { searchQueryOptions, useSearchWith } from './useSearch.session'

// What Search as a Widget's sessions are given: the `state` the Widget was sent with, and `edit`, which sends the
// user's Edit to the Assistant API and gives back the Widget's whole state as the API keeps it.
type SentWidget = { state: Widget; edit: (edit: WorkspaceEdit) => Promise<Widget> }

// The Search session of Search as a Widget in the Assistant's Workspace: the same session as on /search, giving the
// same Search Screen. It starts from the Query and the results of the `state` the Widget was sent with, without
// searching again. Each Query the user types after that is the user's Edit, which `edit` sends to the Assistant API:
// the API searches, keeps the Query as the Widget's state, and answers with the results. Its results stay in a cache
// of its own, apart from every other Search session's.
export function useSearchWidget({ state, edit }: SentWidget): SearchScreen {
  const { query = '', results = [] } = state as Partial<SearchWidgetState>
  const search = async (next: string) => {
    const edited = (await edit({ widget: 'search', query: next })) as SearchWidgetState
    return { query: edited.query, documents: edited.results }
  }
  const [cache] = useState(() => {
    const sent = new QueryClient()
    sent.setQueryData(searchQueryOptions(search, query).queryKey, { query, documents: results })
    return sent
  })
  return useSearchWith(search, {
    query,
    // An empty Query runs no search, so the API hears of it once the user settles on it.
    onQueryChange: (next) => {
      if (next === '') search('').catch(() => {})
    },
    cache,
  })
}

// The Documents session of Search as a Widget: the same Document Screen as on /search, showing the document the
// Assistant API says is open, starting from the one in the `state` the Widget was sent with, if any. Opening a
// document, and going back to the results, is the user's Edit, which `edit` sends to the Assistant API, so the
// assistant knows what the user is reading: while the API has not answered the Edit that opens a document, the document
// is loading; if the Edit fails, it couldn't be loaded, and Try again sends it again. Only the API's answer to the
// latest Edit changes which document is open. The document itself is read as on /search.
export function useSearchWidgetDocument({ state, edit }: SentWidget): DocumentScreen {
  const openIn = (widget: Widget) => (widget as Partial<SearchWidgetState>).document?.id
  const [answered, setAnswered] = useState(() => openIn(state))
  const editing = useMutation({ mutationFn: (id: string | null) => edit({ widget: 'search', document: id }) })
  const change = (id: string | null) => editing.mutate(id, { onSuccess: (widget) => setAnswered(openIn(widget)) })
  const reading = useDocumentById(answered)
  const opening = typeof editing.variables === 'string' && !editing.isSuccess ? editing.variables : undefined
  const screen = { open: change, close: () => change(null) }
  if (opening === undefined) return { ...reading, ...screen }
  return {
    state: editing.isError ? { kind: 'failed', id: opening } : { kind: 'loading', id: opening },
    opened: opening,
    ...screen,
    retry: () => change(opening),
  }
}
