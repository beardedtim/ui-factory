import type { Document } from '../core/search'

// How the server finds documents, in its own words. An Adapter in infrastructure does the finding for each outside
// system that holds documents, and keeps the Contract test beside this file (findDocuments.contract.ts).

// Finds the documents that match this Query, as the outside system judges a match. Throws if it cannot search.
export type FindDocuments = (query: string) => Promise<Document[]>
