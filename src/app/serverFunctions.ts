import { createServerFn } from '@tanstack/react-start'
import type { SearchResult } from '../core/search'
import { assistantApiUrl } from './assistantApiUrl'
import { manifest, search } from './serverLayer.server'

// The app's server functions: each runs on the server, and the browser calls it over the network.

// The features available to this user.
export const getManifest = createServerFn().handler(() => manifest())

const searchOnServer = createServerFn()
  .validator((query: string) => query)
  .handler(({ data }) => search(data))

// The documents that match the query.
export const searchDocuments = (query: string): Promise<SearchResult> => searchOnServer({ data: query })

// The base URL of the Assistant API, from the server's settings, so changing the setting needs no rebuild.
export const getAssistantApiUrl = createServerFn().handler(() => assistantApiUrl())
