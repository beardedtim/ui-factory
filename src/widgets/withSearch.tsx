import type { Decorator } from '@storybook/react-vite'
import type { SearchResult } from '../core/search'
import { SearchProvider } from '../hooks/useSearch'

// Storybook decorator: renders a widget story as if the route had loaded this result for the URL's query, or had
// failed to (`failed`). onQueryChange receives each new query and onRetry each retry, as the route would.
export const withSearch =
  (
    result: SearchResult,
    { failed = false, onQueryChange = () => {}, onRetry = () => {} }: Partial<SearchHandlers> = {},
  ): Decorator =>
  (Story) => (
    <SearchProvider result={result} failed={failed} onQueryChange={onQueryChange} onRetry={onRetry}>
      <Story />
    </SearchProvider>
  )

type SearchHandlers = { failed: boolean; onQueryChange: (query: string) => void; onRetry: () => void }
