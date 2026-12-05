import { createFileRoute } from '@tanstack/react-router'
import { requireFeature } from '../shell/requireFeature.edge'
import { searchDocuments } from './searchDocuments.edge'
import { SearchPage } from './SearchPage.page'
import { searchQueryOptions } from './useSearch.session'

// The Search page's route: the shell's routes (`src/shell/routes.edge.ts`) put it at /search.
export const Route = createFileRoute('/search')({
  beforeLoad: requireFeature('search'),
  // The page's Search session mirrors its Query in the URL as `q`, so a search can be shared or reloaded.
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === 'string' && search.q ? { q: search.q } : {},
  // Preloads the results for `q` on the server for the first page load, so a shared link renders its results (or
  // the failure) without JavaScript. Only on page load: the session owns the Query after that.
  loader: ({ context, location }) => {
    const { q } = location.search as { q?: string }
    if (q) return context.queryClient.prefetchQuery(searchQueryOptions(searchDocuments, q))
  },
  shouldReload: false,
  component: SearchRoute,
})

function SearchRoute() {
  const navigate = Route.useNavigate()
  const { q } = Route.useSearch()
  return (
    <SearchPage query={q} onQueryChange={(query) => navigate({ search: query ? { q: query } : {}, replace: true })} />
  )
}
