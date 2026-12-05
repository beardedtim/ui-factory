import { createServerFn } from '@tanstack/react-start'
import type { SearchResult } from '../core/search'
import { searchFixture } from './search.server'

const searchOnServer = createServerFn()
  .validator((query: string) => query)
  .handler(({ data }) => searchFixture(data))

// The documents that match the query. Runs on the server.
export const searchDocuments = (query: string): Promise<SearchResult> => searchOnServer({ data: query })
