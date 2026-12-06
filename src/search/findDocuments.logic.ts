import type { FoundDocument } from './search.logic'

// How Search finds documents, in its own words. An Adapter, an edge file, does the finding for each outside system that
// holds documents, and runs the Contract test beside this file (findDocuments.logic.contract.ts).

// Finds the documents that match this Query, as the outside system judges a match. Throws if it cannot search.
export type FindDocuments = (query: string) => Promise<FoundDocument[]>
