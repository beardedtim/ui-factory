import { existsSync } from 'node:fs'
import type { Document, SearchResult } from '../core/search'
import { documents } from './documents'

// The fixture documents that match the query. Replace this to talk to a real API.
// Every search fails while the fail flag file exists (`.search-fails` in the repo root, the working directory), so
// the error state can be tried by hand: create it to fail, delete it to recover, without a restart.
export function searchFixture(query: string, failFlag = '.search-fails'): SearchResult {
  if (existsSync(failFlag)) throw new Error(`Search failed: ${failFlag} exists`)
  return { query, documents: matchDocuments(documents, query) }
}

// The documents whose title or snippet contains the query, ignoring case. An empty query matches nothing.
export function matchDocuments(documents: Document[], query: string): Document[] {
  const wanted = query.toLowerCase()
  if (!wanted) return []
  return documents.filter(({ title, snippet }) => `${title}\n${snippet}`.toLowerCase().includes(wanted))
}
