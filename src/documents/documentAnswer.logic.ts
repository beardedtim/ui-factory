import type { Document } from './document.logic'
import type { ReadDocument } from './readDocument.logic'

// The Dev switches reading a document heeds, as they are for this request.
export type DocumentSwitches = { 'documents.fails': boolean }

// What reading a document is given by the app: how to read documents, and the Dev switches as they are for this request.
export type DocumentNeeds = { read: ReadDocument; switches: DocumentSwitches }

// The document answer, as the app's Documents sessions get it: the document with the id, or `null` if none has it.
// Every read fails while the Dev switch `documents.fails` is on, so the error state can be tried by hand.
export async function documentAnswer(id: string, { read, switches }: DocumentNeeds): Promise<Document | null> {
  if (switches['documents.fails']) throw new Error("Couldn't read the document: the Dev switch documents.fails is on")
  return read(id)
}
