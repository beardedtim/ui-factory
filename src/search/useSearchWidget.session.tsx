import { QueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { Widget, WorkspaceEdit } from '../assistant/assistant.logic'
import type { SearchScreen } from './search.logic'
import type { SearchWidgetState } from './searchWidget.logic'
import { searchQueryOptions, useSearchWith } from './useSearch.session'

// The Search session of Search as a Widget in the Assistant's Workspace: the same session as on /search, giving the
// same Search Screen. It starts from the Query and the results of the `state` the Widget was sent with, without
// searching again. Each Query the user types after that is the user's Edit, which `edit` sends to the Assistant API:
// the API searches, keeps the Query as the Widget's state, and answers with the results. Its results stay in a cache
// of its own, apart from every other Search session's.
export function useSearchWidget({
  state,
  edit,
}: {
  state: Widget
  edit: (edit: WorkspaceEdit) => Promise<Widget>
}): SearchScreen {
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
