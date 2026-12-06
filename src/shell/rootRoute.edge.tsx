import { ChakraProvider } from '@chakra-ui/react'
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useRouter } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { assistantApiClient } from '../assistant/assistantApiClient.edge'
import type { ShownWidget } from '../assistant/useAssistant.session'
import { DocumentWidget } from '../documents/DocumentWidget.page'
import { documentWidget } from '../documents/documentWidget.logic'
import { readDocumentOnServer } from '../documents/readDocumentOnServer.edge'
import { searchDocuments } from '../search/searchDocuments.edge'
import { SearchWidget } from '../search/SearchWidget.page'
import { searchWidget } from '../search/searchWidget.logic'
import { addresses } from './addresses.edge'
import { AppShell } from './AppShell.page'
import { atlasSystem } from './atlasSystem.edge'
import { LoadFailed } from './LoadFailed.view'
import { NotFoundPage } from './NotFoundPage.view'
import { Outside } from './outside.session'
import { getAssistantApiUrl, getManifest } from './serverFunctions.edge'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Atlas' },
    ],
  }),
  // Each fetched once, on the server for the first page load, and kept in the QueryClient sent with the page, so client
  // navigations reuse it. A failed fetch is not cached, so Retry fetches again.
  // Child routes can read `context.manifest` in their own beforeLoad.
  beforeLoad: async ({ context }) => {
    const [manifest, assistantApiUrl] = await Promise.all([
      context.queryClient.ensureQueryData({ queryKey: ['manifest'], queryFn: () => getManifest(), staleTime: Infinity }),
      // Where the Assistant API is comes from the server's settings, so pointing at another assistant changes no code.
      context.queryClient.ensureQueryData({
        queryKey: ['assistantApiUrl'],
        queryFn: () => getAssistantApiUrl(),
        staleTime: Infinity,
      }),
    ])
    return { manifest, assistantApiUrl }
  },
  shellComponent: Document,
  component: App,
  errorComponent: AppLoadFailed,
  notFoundComponent: () => <NotFoundPage homeHref={addresses.home} />,
})

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        <ChakraProvider value={atlasSystem}>{children}</ChakraProvider>
        <Scripts />
      </body>
    </html>
  )
}

// The Widgets the app has: each by its declaration, with what draws it in the Workspace. A feature becomes a Widget by
// adding its declaration here, and in the server's wiring, where the Manifest says what the assistant may do with it:
// here the app draws whatever Widget the Assistant API opens, as that API may be another's (ADR 0001).
const widgets: ShownWidget[] = [
  { ...searchWidget, show: (widget) => <SearchWidget {...widget} /> },
  { ...documentWidget, show: (widget) => <DocumentWidget {...widget} /> },
]

// The app: every page in the shell, under the one provider, which hands the Sessions the real outside: the Manifest
// the server answered, the app's Addresses, the app's search, how the app reads documents, the Assistant API at the
// base URL the server answered, and the app's Widgets.
function App() {
  const { manifest, assistantApiUrl } = Route.useRouteContext()
  const assistantApi = useMemo(() => assistantApiClient(assistantApiUrl), [assistantApiUrl])
  return (
    <Outside
      manifest={manifest}
      addresses={addresses}
      searchDocuments={searchDocuments}
      readDocument={readDocumentOnServer}
      assistantApi={assistantApi}
      widgets={widgets}
    >
      <AppShell>
        <Outlet />
      </AppShell>
    </Outside>
  )
}

// Without a Manifest the app can't tell which features are on, so it shows nothing but a way to try again.
function AppLoadFailed() {
  const router = useRouter()
  return <LoadFailed onRetry={() => router.invalidate()} />
}
