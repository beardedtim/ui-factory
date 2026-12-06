import { createFileRoute } from '@tanstack/react-router'
import { readDocumentOnServer } from '../documents/readDocumentOnServer.edge'
import { documentQueryOptions } from '../documents/useDocument.session'
import { requireFeature } from '../shell/requireFeature.edge'
import { searchDocuments } from './searchDocuments.edge'
import { SearchPage } from './SearchPage.page'
import { searchQueryOptions } from './useSearch.session'

// What the Search page's link holds: its Query as `q`, and the id of the document open beside the results as
// `document`.
type SearchLink = { q?: string; document?: string }

const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined)

// The Search page's route: the shell's routes (`src/shell/routes.edge.ts`) put it at /search.
export const Route = createFileRoute('/search')({
  beforeLoad: requireFeature('search'),
  // The page mirrors its Search session's Query and its open document in the URL, so both can be shared or reloaded.
  validateSearch: (search: Record<string, unknown>): SearchLink => {
    const [q, documentId] = [text(search.q), text(search.document)]
    return { ...(q && { q }), ...(documentId && { document: documentId }) }
  },
  // Preloads the results for `q`, and the document open, on the server for the first page load, so a shared link
  // renders the results (or the failure), and the open document's title and type, without JavaScript; the document's
  // text appears once the page runs in the browser. Only on page load: the sessions own them after that.
  loader: ({ context, location }) => {
    const { q, document: documentId } = location.search as SearchLink
    return Promise.all([
      q && context.queryClient.prefetchQuery(searchQueryOptions(searchDocuments, q)),
      documentId && context.queryClient.prefetchQuery(documentQueryOptions(readDocumentOnServer, documentId)),
    ])
  },
  shouldReload: false,
  component: SearchRoute,
})

function SearchRoute() {
  const navigate = Route.useNavigate()
  const { q, document: documentId } = Route.useSearch()
  // Changes one part of the link, keeping the other.
  const mirror = (part: SearchLink) =>
    navigate({ search: (link: SearchLink) => ({ ...link, ...part }), replace: true })
  return (
    <SearchPage
      query={q}
      onQueryChange={(query) => mirror({ q: query || undefined })}
      documentId={documentId}
      onDocumentChange={(id) => mirror({ document: id })}
    />
  )
}
