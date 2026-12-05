import type { Document, SearchResult } from '../core/search'
import { devPaces, type DevSwitches, type Paces } from './devSwitches.server'
import type { FindDocuments } from './findDocuments'

// What a search is given by the app: how to find documents, the Dev switches as they are for this request, and how
// slow `search.slow` makes it (by default 2 seconds).
export type SearchNeeds = { find: FindDocuments; switches: DevSwitches; paces?: Paces }

// The search answer, as /search gets it: the documents found for the Query. It takes its pace while the Dev switch
// `search.slow` is on, so a running search can be seen by hand, and fails while `search.fails` is on.
export async function searchAnswer(query: string, needs: SearchNeeds): Promise<SearchResult> {
  await slowDown(needs.switches, needs.paces ?? devPaces({}))
  return { query, documents: await documentsFor(query, needs) }
}

// The documents found for the Query, without the search's pace. Every search fails while the Dev switch
// `search.fails` is on, so the error state can be tried by hand. An empty Query finds nothing.
export async function documentsFor(query: string, { find, switches }: Omit<SearchNeeds, 'paces'>): Promise<Document[]> {
  if (switches['search.fails']) throw new Error('Search failed: the Dev switch search.fails is on')
  return query ? find(query) : []
}

// Takes the search's pace while the Dev switch `search.slow` is on.
async function slowDown(switches: DevSwitches, paces: Paces): Promise<void> {
  if (switches['search.slow']) await new Promise((resolve) => setTimeout(resolve, paces.search))
}
