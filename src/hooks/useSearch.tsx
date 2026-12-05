import { createContext, use, useEffect, useRef, type ReactNode } from 'react'
import type { SearchResult } from '../core/search'

// The current search (from the URL, loaded by the route), whether it failed, how to start a new one (by changing
// the URL) and how to retry it.
type Search = { result: SearchResult; failed: boolean; onQueryChange: (query: string) => void; onRetry: () => void }

const SearchContext = createContext<Search | undefined>(undefined)

// How long typing must pause before the search runs.
const pause = 300

// Makes the current search available to useSearch below it.
export function SearchProvider({ children, ...search }: Search & { children: ReactNode }) {
  return <SearchContext value={search}>{children}</SearchContext>
}

// The current search result, whether it failed, `search(query)`, which searches once typing pauses, and `retry()`.
export function useSearch() {
  const context = use(SearchContext)
  if (!context) throw new Error('useSearch needs a SearchProvider above it')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const search = (query: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => context.onQueryChange(query), pause)
  }
  return { result: context.result, failed: context.failed, search, retry: context.onRetry }
}
