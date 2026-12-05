import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import type { SearchResult, SearchState } from '../core/search'
import { searchState } from '../features/searchState'

// How a Search session runs a search: the documents that match a Query.
type SearchFn = (query: string) => Promise<SearchResult>

// What widgets get from a Search session: its Search state, `search(query)`, which searches once typing pauses, and
// `retry()`, which runs the current Query again.
type Search = { state: SearchState; search: (query: string) => void; retry: () => void }

const SearchContext = createContext<Search | undefined>(undefined)

// How long typing must pause before the search runs.
const pause = 300

// The cached results for a Query. A host preloads them with the same options (e.g. a route's loader), so the session
// starts from them. A cached Query shows its results at once and refreshes them in the background. A failure shows at
// once and stays, also after hydration, until Retry.
export const searchQueryOptions = (search: SearchFn, query: string) =>
  queryOptions({
    queryKey: ['search', query],
    queryFn: () => search(query),
    enabled: query !== '',
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
  })

// One Search session: its Query, starting from `query`, and the Search state it shows, for useSearch below it.
// It never touches the URL; a host that wants to mirror the Query passes `onQueryChange`.
export function SearchSession({
  search,
  query: startingQuery = '',
  onQueryChange,
  children,
}: {
  search: SearchFn
  query?: string
  onQueryChange?: (query: string) => void
  children: ReactNode
}) {
  const [query, setQuery] = useState(startingQuery)
  const options = searchQueryOptions(search, query)
  const { data, isError } = useQuery(options)
  const queryClient = useQueryClient()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const searchAfterPause = (next: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setQuery(next)
      onQueryChange?.(next)
    }, pause)
  }
  return (
    <SearchContext
      value={{
        state: searchState(query, { result: data, failed: isError }),
        search: searchAfterPause,
        // Forgets the Query's result, also cached results, so it is searching until the new one arrives.
        retry: () => void queryClient.resetQueries({ queryKey: options.queryKey }),
      }}
    >
      {children}
    </SearchContext>
  )
}

// The Search session this widget is in.
export function useSearch(): Search {
  const session = use(SearchContext)
  if (!session) throw new Error('useSearch needs a SearchSession above it')
  return session
}
