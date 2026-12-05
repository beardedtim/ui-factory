import { ChakraProvider, defaultSystem, Flex } from '@chakra-ui/react'
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useRouter } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { AppHeader } from '../../components/AppHeader'
import { LoadFailed } from '../../components/LoadFailed'
import { getManifest } from '../serverFunctions'
import { AddressesProvider } from '../../hooks/useAddresses'
import { ManifestProvider } from '../../hooks/useManifest'
import { NotFoundPage } from '../../pages/NotFoundPage'
import { searchDocuments } from '../../search/searchDocuments.edge'
import { SearchOutside } from '../../search/useSearch.session'
import { AvailableFeaturesNav } from '../../widgets/AvailableFeaturesNav'
import { addresses } from '../addresses'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'UI Factory' },
    ],
  }),
  // Fetched once, on the server for the first page load, and kept in the QueryClient sent with the page, so client
  // navigations reuse it. A failed fetch is not cached, so Retry fetches again.
  // Child routes can read `context.manifest` in their own beforeLoad.
  beforeLoad: async ({ context }) => ({
    manifest: await context.queryClient.ensureQueryData({
      queryKey: ['manifest'],
      queryFn: () => getManifest(),
      staleTime: Infinity,
    }),
  }),
  shellComponent: Document,
  component: AppShell,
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

function AppShell() {
  const { manifest } = Route.useRouteContext()
  return (
    <ManifestProvider manifest={manifest}>
      <AddressesProvider addresses={addresses}>
        <SearchOutside searchDocuments={searchDocuments}>
          {/* At least the window's height, so a page can fill what the header leaves. */}
          <Flex direction="column" minHeight="100dvh">
            <AppHeader title="UI Factory">
              <AvailableFeaturesNav />
            </AppHeader>
            <Outlet />
          </Flex>
        </SearchOutside>
      </AddressesProvider>
    </ManifestProvider>
  )
}

// Without a Manifest the app can't tell which features are on, so it shows nothing but a way to try again.
function AppLoadFailed() {
  const router = useRouter()
  return <LoadFailed onRetry={() => router.invalidate()} />
}
