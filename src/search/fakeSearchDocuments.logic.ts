import type { FoundDocument, SearchDocuments } from './search.logic'

// What a Fake search holds: the documents each Query finds (any other Query finds none), whether every search fails,
// and the Query whose search never settles, to show a search running.
export type FakeSearch = { results?: Record<string, FoundDocument[]>; fails?: boolean; slow?: string }

// A Fake of how a Search session searches (`SearchDocuments`), for stories and tests.
export const fakeSearchDocuments =
  ({ results = {}, fails = false, slow }: FakeSearch = {}): SearchDocuments =>
  async (query) => {
    if (query === slow) await new Promise(() => {})
    if (fails) throw new Error('Search failed')
    return { query, documents: results[query] ?? [] }
  }
