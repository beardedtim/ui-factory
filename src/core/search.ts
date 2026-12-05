// A document the user can search for.
export type Document = {
  id: string
  title: string
  // What kind of document it is, for example "Policy" or "Report".
  type: string
  snippet: string
}

// The documents that match a query.
export type SearchResult = {
  query: string
  documents: Document[]
}

// What a Search session tells the user, each with the Query it is about.
export type SearchState =
  | { kind: 'prompt'; query: string }
  | { kind: 'searching'; query: string }
  | { kind: 'results'; query: string; documents: Document[] }
  | { kind: 'no results'; query: string }
  | { kind: 'failed'; query: string }
