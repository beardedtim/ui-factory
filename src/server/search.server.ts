import type { Document, SearchResult } from '../core/search'
import type { DevSwitches } from './devSwitches.server'

// What a search is given by the app: the documents it searches, and the Dev switches as they are for this request.
export type SearchNeeds = { documents: Document[]; switches: DevSwitches }

// The search answer, as /search gets it: the documents that match the query. It takes 2 seconds while the Dev switch
// `search.slow` is on, so a running search can be seen by hand, and fails while `search.fails` is on.
export async function searchAnswer(query: string, needs: SearchNeeds): Promise<SearchResult> {
  await slowDown(needs.switches)
  return findDocuments(query, needs)
}

// The documents that match the query, at once. Every search fails while the Dev switch `search.fails` is on, so the
// error state can be tried by hand.
export function findDocuments(query: string, { documents, switches }: SearchNeeds): SearchResult {
  if (switches['search.fails']) throw new Error('Search failed: search.fails is on in config/dev.yaml')
  return { query, documents: matchDocuments(documents, query) }
}

// Takes 2 seconds while the Dev switch `search.slow` is on.
async function slowDown(switches: DevSwitches): Promise<void> {
  if (switches['search.slow']) await new Promise((resolve) => setTimeout(resolve, 2000))
}

// The documents whose title or snippet contains the query, ignoring case. An empty query matches nothing.
export function matchDocuments(documents: Document[], query: string): Document[] {
  const wanted = query.toLowerCase()
  if (!wanted) return []
  return documents.filter(({ title, snippet }) => `${title}\n${snippet}`.toLowerCase().includes(wanted))
}
