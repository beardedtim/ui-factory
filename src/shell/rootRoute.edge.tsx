import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useRouter } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { assistantApiClient } from '../assistant/assistantApiClient.edge'
import { searchDocuments } from '../search/searchDocuments.edge'
import { addresses } from './addresses.edge'
import { AppShell } from './AppShell.page'
import { LoadFailed } from './LoadFailed.view'
import { NotFoundPage } from './NotFoundPage.view'
import { Outside } from './outside.session'
import { getAssistantApiUrl, getManifest } from './serverFunctions.edge'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'UI Factory' },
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
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <ChakraProvider value={defaultSystem}>{children}</ChakraProvider>
        <Scripts />
      </body>
    </html>
  )
}

// The app: every page in the shell, under the one provider, which hands the Sessions the real outside: the Manifest
// the server answered, the app's Addresses, the app's search and the Assistant API at the base URL the server answered.
function App() {
  const { manifest, assistantApiUrl } = Route.useRouteContext()
  const assistantApi = useMemo(() => assistantApiClient(assistantApiUrl), [assistantApiUrl])
  return (
    <Outside manifest={manifest} addresses={addresses} searchDocuments={searchDocuments} assistantApi={assistantApi}>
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
