import type { Manifest } from '../core/manifest'
import type { SearchResult } from '../core/search'
import { inMemoryStore, ownAssistantApi } from '../server/assistantApi.server'
import { assistantEngine } from '../server/assistantEngine.server'
import { devSwitches } from '../server/devSwitches.server'
import { documents } from '../server/documents'
import { readManifest } from '../server/manifest.server'
import { searchAnswer } from '../server/search.server'

// The server Layer, put together once, with what the app hands it. Routes and server functions use only these.

// The app's own Assistant API: its Replies come from the Engine the ASSISTANT_ENGINE setting names (`ollama` or
// `together`), or else from the mock assistant's script; it searches the fixture documents, reads the Dev switches file
// on each request, and keeps Conversations in memory, so a restart forgets them.
export const assistant = ownAssistantApi({
  engine: assistantEngine(),
  documents,
  switches: () => devSwitches(),
  store: inMemoryStore(),
})

// The search answer over the fixture documents, with the Dev switches file as it is now.
export const search = (query: string): Promise<SearchResult> => searchAnswer(query, { documents, switches: devSwitches() })

// The features available to this user. Replace readManifest to talk to a real API.
export const manifest = (): Promise<Manifest> => readManifest()
