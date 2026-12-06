import type { Document } from './document.logic'
import type { ReadDocument } from './readDocument.logic'

// What a Fake of reading documents holds: the documents it reads (any other id reads none), whether every read fails,
// and the id whose read never settles, to show a document loading.
export type FakeDocuments = { documents?: Document[]; fails?: boolean; slow?: string }

// A Fake of reading a document (`ReadDocument`), for stories and tests.
export const fakeReadDocument =
  ({ documents = [], fails = false, slow }: FakeDocuments = {}): ReadDocument =>
  async (id) => {
    if (id === slow) await new Promise(() => {})
    if (fails) throw new Error('Reading the document failed')
    return documents.find((document) => document.id === id) ?? null
  }
