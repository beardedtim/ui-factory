import type { Document, SearchResult } from '../core/search'
import { devPaces, type DevSwitches, type Paces } from './devSwitches.server'

// What a search is given by the app: the documents it searches, the Dev switches as they are for this request, and how
// slow `search.slow` makes it (by default 2 seconds).
export type SearchNeeds = { documents: Document[]; switches: DevSwitches; paces?: Paces }

// The search answer, as /search gets it: the documents that match the query. It takes its pace while the Dev switch
// `search.slow` is on, so a running search can be seen by hand, and fails while `search.fails` is on.
export async function searchAnswer(query: string, needs: SearchNeeds): Promise<SearchResult> {
  await slowDown(needs.switches, needs.paces ?? devPaces({}))
  return findDocuments(query, needs)
}

// The documents that match the query, at once. Every search fails while the Dev switch `search.fails` is on, so the
// error state can be tried by hand.
export function findDocuments(query: string, { documents, switches }: SearchNeeds): SearchResult {
  if (switches['search.fails']) throw new Error('Search failed: the Dev switch search.fails is on')
  return { query, documents: matchDocuments(documents, query) }
}

// Takes the search's pace while the Dev switch `search.slow` is on.
async function slowDown(switches: DevSwitches, paces: Paces): Promise<void> {
  if (switches['search.slow']) await new Promise((resolve) => setTimeout(resolve, paces.search))
}

// The documents whose title or snippet contains the query, ignoring case. An empty query matches nothing.
export function matchDocuments(documents: Document[], query: string): Document[] {
  const wanted = query.toLowerCase()
  if (!wanted) return []
  return documents.filter(({ title, snippet }) => `${title}\n${snippet}`.toLowerCase().includes(wanted))
}
