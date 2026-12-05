import { createServerFn } from '@tanstack/react-start'
import { search } from '../app/serverLayer.server'
import type { SearchDocuments } from './search.logic'

// The search answer as a server function: it runs on the server, and the browser calls it over the network.
const searchOnServer = createServerFn()
  .validator((query: string) => query)
  .handler(({ data }) => search(data))

// The documents that match the query, as the app's Search sessions search them.
export const searchDocuments: SearchDocuments = (query) => searchOnServer({ data: query })
