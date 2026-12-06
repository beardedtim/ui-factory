import type { FindDocuments } from './findDocuments.logic'
import type { FoundDocument, SearchResult } from './search.logic'

// The Dev switches a search heeds, as they are for this request.
export type SearchSwitches = { 'search.fails': boolean; 'search.slow': boolean }

// What a search is given by the app: how to find documents, the Dev switches as they are for this request, and how
// slow `search.slow` makes it, in milliseconds (by default 2 seconds).
export type SearchNeeds = { find: FindDocuments; switches: SearchSwitches; paces?: { search: number } }

// The search answer, as /search gets it: the documents found for the Query. It takes its pace while the Dev switch
// `search.slow` is on, so a running search can be seen by hand, and fails while `search.fails` is on.
export async function searchAnswer(query: string, needs: SearchNeeds): Promise<SearchResult> {
  await slowDown(needs.switches, needs.paces?.search ?? 2000)
  return { query, documents: await documentsFor(query, needs) }
}

// The documents found for the Query, without the search's pace. Every search fails while the Dev switch
// `search.fails` is on, so the error state can be tried by hand. An empty Query finds nothing.
export async function documentsFor(query: string, { find, switches }: Omit<SearchNeeds, 'paces'>): Promise<FoundDocument[]> {
  if (switches['search.fails']) throw new Error('Search failed: the Dev switch search.fails is on')
  return query ? find(query) : []
}

// Takes the search's pace while the Dev switch `search.slow` is on.
async function slowDown(switches: SearchSwitches, pace: number): Promise<void> {
  if (switches['search.slow']) await new Promise((resolve) => setTimeout(resolve, pace))
}
