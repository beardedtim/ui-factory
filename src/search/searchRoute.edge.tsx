import type { QueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { requireFeature } from '../app/requireFeature'
import { searchDocuments } from './searchDocuments.edge'
import { SearchPage } from './SearchPage.page'
import { searchQueryOptions } from './useSearch.session'

// The Search page's route, for `src/app/routes/search.tsx` to register at /search.
export const searchRoute = {
  beforeLoad: requireFeature('search'),
  // The page's Search session mirrors its Query in the URL as `q`, so a search can be shared or reloaded.
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === 'string' && search.q ? { q: search.q } : {},
  // Preloads the results for `q` on the server for the first page load, so a shared link renders its results (or
  // the failure) without JavaScript. Only on page load: the session owns the Query after that.
  loader: ({ context, location }: { context: { queryClient: QueryClient }; location: { search: { q?: string } } }) => {
    const { q } = location.search
    if (q) return context.queryClient.prefetchQuery(searchQueryOptions(searchDocuments, q))
  },
  shouldReload: false,
  component: SearchRoute,
}

const route = getRouteApi('/search')

function SearchRoute() {
  const navigate = route.useNavigate()
  const { q } = route.useSearch()
  return (
    <SearchPage query={q} onQueryChange={(query) => navigate({ search: query ? { q: query } : {}, replace: true })} />
  )
}
