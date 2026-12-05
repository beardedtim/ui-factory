import { createServerFn } from '@tanstack/react-start'
import type { SearchResult } from '../core/search'
import { searchFixture, slowDown } from './search.server'

const searchOnServer = createServerFn()
  .validator((query: string) => query)
  .handler(async ({ data }) => {
    await slowDown()
    return searchFixture(data)
  })

// The documents that match the query. Runs on the server.
export const searchDocuments = (query: string): Promise<SearchResult> => searchOnServer({ data: query })
