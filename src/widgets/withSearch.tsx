import type { Decorator } from '@storybook/react-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import type { Document } from '../core/search'
import { SearchSession } from '../hooks/useSearch'

type StorySearch = {
  // The documents each Query finds; any other Query finds none.
  results: Record<string, Document[]>
  // The starting Query.
  query?: string
  // Every search fails.
  fails?: boolean
  // The Query whose search never settles, to show a search running.
  slow?: string
  onQueryChange?: (query: string) => void
}

// Storybook decorator: renders a widget story inside a real Search session that searches the story's own results,
// with a fresh cache per story.
export const withSearch =
  ({ results, query, fails = false, slow, onQueryChange }: StorySearch): Decorator =>
  (Story) => (
    <FreshQueryClient>
      <SearchSession
        search={async (query) => {
          if (query === slow) await new Promise(() => {})
          if (fails) throw new Error('Search failed')
          return { query, documents: results[query] ?? [] }
        }}
        query={query}
        onQueryChange={onQueryChange}
      >
        <Story />
      </SearchSession>
    </FreshQueryClient>
  )

function FreshQueryClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
