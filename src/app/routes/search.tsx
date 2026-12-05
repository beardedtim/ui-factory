import { createFileRoute, useRouter } from '@tanstack/react-router'
import { searchDocuments } from '../../features/search'
import { SearchProvider } from '../../hooks/useSearch'
import { SearchPage } from '../../pages/SearchPage'
import { requireFeature } from '../requireFeature'

export const Route = createFileRoute('/search')({
  beforeLoad: requireFeature('search'),
  // The query lives in the URL as `q`, so a search can be shared or reloaded.
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === 'string' && search.q ? { q: search.q } : {},
  // Runs on the server for the first page load, so a shared link renders its results without JavaScript.
  loaderDeps: ({ search }) => ({ q: search.q ?? '' }),
  // A failed search still renders the page, so the user can retry it or search for something else.
  loader: ({ deps }) =>
    searchDocuments(deps.q).then(
      (result) => ({ result, failed: false }),
      () => ({ result: { query: deps.q, documents: [] }, failed: true }),
    ),
  component: SearchRoute,
})

function SearchRoute() {
  const navigate = Route.useNavigate()
  const router = useRouter()
  return (
    <SearchProvider
      {...Route.useLoaderData()}
      onQueryChange={(query) => navigate({ search: query ? { q: query } : {}, replace: true })}
      onRetry={() => router.invalidate()}
    >
      <SearchPage />
    </SearchProvider>
  )
}
