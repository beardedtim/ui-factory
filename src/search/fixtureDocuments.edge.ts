import type { FoundDocument } from './search.logic'
import type { FindDocuments } from './findDocuments.logic'
import { documentsFixture } from '../documents/fixtureDocuments.edge'

// Finds documents in the fixture (Search's `FindDocuments`), or in these documents: those whose title or snippet
// contains the Query, ignoring case, in the fixture's order. An empty Query finds nothing. A real documents API would be
// an Adapter of its own beside this one, doing its own search.
export const fixtureDocuments =
  (documents: FoundDocument[] = fixture): FindDocuments =>
  async (query) => {
    const wanted = query.toLowerCase()
    if (!wanted) return []
    return documents.filter(({ title, snippet }) => `${title}\n${snippet}`.toLowerCase().includes(wanted))
  }

// The fixture: the documents' title, type and snippet, as Search finds them, until a real documents API replaces it.
const fixture: FoundDocument[] = documentsFixture.map(({ id, title, type, snippet }) => ({ id, title, type, snippet }))
