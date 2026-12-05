import type { SearchResult, SearchState } from '../core/search'

// What a Search session shows for its Query, given the Query's result, if it has one yet, and whether its search
// failed. Until the Query has a result, it is searching.
export function searchState(
  query: string,
  { result, failed }: { result?: SearchResult; failed: boolean },
): SearchState {
  if (!query) return { kind: 'prompt', query }
  if (failed) return { kind: 'failed', query }
  if (!result) return { kind: 'searching', query }
  if (result.documents.length === 0) return { kind: 'no results', query }
  return { kind: 'results', query, documents: result.documents }
}
