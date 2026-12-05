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
