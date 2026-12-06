import type { Document } from './document.logic'

// How Documents reads a document, in its own words. An Adapter, an edge file, reads them from each outside system that
// holds documents, and runs the Contract test beside this file (readDocument.logic.contract.ts).

// Reads the document with this id, or `null` if no document has it. Throws if it cannot read.
export type ReadDocument = (id: string) => Promise<Document | null>
