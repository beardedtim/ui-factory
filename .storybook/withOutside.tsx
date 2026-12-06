import type { Decorator, Loader } from '@storybook/react-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { fakeAssistantApi } from '../src/assistant/fakeAssistantApi.logic'
import { DocumentWidget } from '../src/documents/DocumentWidget.page'
import { documentWidget } from '../src/documents/documentWidget.logic'
import { fakeReadDocument } from '../src/documents/fakeReadDocument.logic'
import { fakeSearchDocuments } from '../src/search/fakeSearchDocuments.logic'
import { SearchWidget } from '../src/search/SearchWidget.page'
import { searchWidget } from '../src/search/searchWidget.logic'
import { fakeAddresses } from '../src/shell/fakeAddresses.logic'
import { Outside } from '../src/shell/outside.session'

// The fake Assistant API of a story, made afresh each time the story runs, as it keeps what it is asked. A story says
// what it holds in its `assistant` parameter (a `FakeAssistantApi`), and its play function pulls its switches as
// `loaded.assistant` (`recover()`, `answer()`).
export const fakeAssistant: Loader = ({ parameters }) => ({ assistant: fakeAssistantApi(parameters.assistant) })

// The one decorator every story runs in: the one provider (`Outside`), filled with Fakes, with a fresh cache per story.
// A story says what the Fakes hold in its parameters: `manifest` for the features the Manifest allows (every feature,
// if it does not say), `search` for Search (a `FakeSearch`), `documents` for the documents read (a `FakeDocuments`)
// and `assistant` for the Assistant API. The Addresses are the Fake ones, and the Widgets the app's: Search and
// Document, each by its declaration, with what draws it.
export const withOutside: Decorator = (Story, { parameters, loaded }) => (
  <FreshQueryClient>
    <Outside
      manifest={parameters.manifest ?? ['search', 'assistant']}
      addresses={fakeAddresses}
      searchDocuments={fakeSearchDocuments(parameters.search)}
      readDocument={fakeReadDocument(parameters.documents)}
      assistantApi={loaded.assistant.api}
      widgets={[
        { ...searchWidget, show: (widget) => <SearchWidget {...widget} /> },
        { ...documentWidget, show: (widget) => <DocumentWidget {...widget} /> },
      ]}
    >
      <Story />
    </Outside>
  </FreshQueryClient>
)

function FreshQueryClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
