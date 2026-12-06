import type { Document } from '../documents/document.logic'

// A document as Search finds it: its id, title and type, and a snippet of its text, without the whole of it.
export type FoundDocument = Pick<Document, 'id' | 'title' | 'type'> & { snippet: string }

// The documents that match a query.
export type SearchResult = {
  query: string
  documents: FoundDocument[]
}

// How a Search session runs a search: the documents that match a Query. The app hands its sessions one that asks the
// server; stories and tests hand them a Fake.
export type SearchDocuments = (query: string) => Promise<SearchResult>

// What a Search session tells the user, each with the Query it is about.
export type SearchState =
  | { kind: 'prompt'; query: string }
  | { kind: 'searching'; query: string }
  | { kind: 'results'; query: string; documents: FoundDocument[] }
  | { kind: 'no results'; query: string }
  | { kind: 'failed'; query: string }

// The Search Screen: the Search state, and the actions a person can take on it.
export type SearchScreen = {
  state: SearchState
  search: (query: string) => void
  retry: () => void
}

// What each action of the Search Screen does, in words, for whoever acts on the Screen without seeing it.
export const searchActions = {
  search: 'Searches the documents for a Query, once typing pauses. An empty Query shows the prompt and searches nothing.',
  retry: 'Runs the search for the current Query again, after it failed.',
} satisfies Record<Exclude<keyof SearchScreen, 'state'>, string>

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
