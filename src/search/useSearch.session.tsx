import { queryOptions, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import { searchState, type SearchDocuments, type SearchScreen } from './search.logic'

const SearchDocumentsContext = createContext<SearchDocuments | undefined>(undefined)

// What every Search session below it searches with: the app's search in the app, a Fake in stories and tests.
export function SearchOutside({ searchDocuments, children }: { searchDocuments: SearchDocuments; children: ReactNode }) {
  return <SearchDocumentsContext value={searchDocuments}>{children}</SearchDocumentsContext>
}

// How long typing must pause before the search runs.
const pause = 300

// The cached results for a Query. A host preloads them with the same options (e.g. a route's loader), so the session
// starts from them. A cached Query shows its results at once and refreshes them in the background. A failure shows at
// once and stays, also after hydration, until Retry.
export const searchQueryOptions = (search: SearchDocuments, query: string) =>
  queryOptions({
    queryKey: ['search', query],
    queryFn: () => search(query),
    enabled: query !== '',
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
  })

// One Search session: its Query, starting from `query`, and the live Search Screen. `search(query)` searches once
// typing pauses, and `retry()` runs the current Query again. It never touches the URL; a page that wants to mirror the
// Query passes `onQueryChange`.
export function useSearch(options: { query?: string; onQueryChange?: (query: string) => void } = {}): SearchScreen {
  const searchDocuments = use(SearchDocumentsContext)
  if (!searchDocuments) throw new Error('useSearch needs a SearchOutside above it')
  return useSearchWith(searchDocuments, options)
}

// A Search session that searches with the `searchDocuments` it is handed, whatever the provider holds, as Search does
// as a Widget (useSearchWidget.session.tsx). With a `cache`, its results stay there, apart from every other session's,
// and it shows what the cache holds for the Query it starts from without searching again.
export function useSearchWith(
  searchDocuments: SearchDocuments,
  {
    query: startingQuery = '',
    onQueryChange,
    cache,
  }: { query?: string; onQueryChange?: (query: string) => void; cache?: QueryClient } = {},
): SearchScreen {
  // The Query, and whether the user typed it.
  const [{ query, typed }, setLast] = useState({ query: startingQuery, typed: false })
  const options = searchQueryOptions(searchDocuments, query)
  const { data, isError } = useQuery({ ...options, ...(cache && !typed && { staleTime: Infinity }) }, cache)
  const queryClient = useQueryClient(cache)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return {
    state: searchState(query, { result: data, failed: isError }),
    search: (next) => {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        setLast({ query: next, typed: true })
        onQueryChange?.(next)
      }, pause)
    },
    // Forgets the Query's result, also cached results, so it is searching until the new one arrives.
    retry: () => void queryClient.resetQueries({ queryKey: options.queryKey }),
  }
}
