import type { Decorator } from '@storybook/react-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { fakeSearchDocuments } from '../src/search/fakeSearchDocuments.logic'
import { SearchOutside } from '../src/search/useSearch.session'

// The one decorator every page story runs in: what the Sessions reach outside, as Fakes, with a fresh cache per story.
// A story says what the Fakes hold in its parameters: `search` for Search (a `FakeSearch`).
export const withOutside: Decorator = (Story, { parameters }) => (
  <FreshQueryClient>
    <SearchOutside searchDocuments={fakeSearchDocuments(parameters.search)}>
      <Story />
    </SearchOutside>
  </FreshQueryClient>
)

function FreshQueryClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
