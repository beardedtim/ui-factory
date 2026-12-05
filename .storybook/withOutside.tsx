import type { Decorator } from '@storybook/react-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { fakeSearchDocuments } from '../src/search/fakeSearchDocuments.logic'
import { fakeAddresses } from '../src/shell/fakeAddresses.logic'
import { Outside } from '../src/shell/outside.session'

// The one decorator every story runs in: the one provider (`Outside`), filled with Fakes, with a fresh cache per story.
// A story says what the Fakes hold in its parameters: `manifest` for the features the Manifest allows (every feature,
// if it does not say), and `search` for Search (a `FakeSearch`). The Addresses are the Fake ones.
export const withOutside: Decorator = (Story, { parameters }) => (
  <FreshQueryClient>
    <Outside
      manifest={parameters.manifest ?? ['search', 'assistant']}
      addresses={fakeAddresses}
      searchDocuments={fakeSearchDocuments(parameters.search)}
    >
      <Story />
    </Outside>
  </FreshQueryClient>
)

function FreshQueryClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
