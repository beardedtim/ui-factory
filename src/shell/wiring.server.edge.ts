import { getRequest } from '@tanstack/react-start/server'
import type { Manifest } from './manifest.logic'
import type { SearchResult } from '../search/search.logic'
import type { Document } from '../documents/document.logic'
import { documentAnswer } from '../documents/documentAnswer.logic'
import { documentScript, openingDocument } from '../documents/documentScript.logic'
import { servedDocumentWidget } from '../documents/documentWidget.logic'
import { fixtureReadDocument } from '../documents/fixtureDocuments.edge'
import { assistantApiAnswer } from '../assistant/assistantApiAnswer.logic'
import { inMemoryStore, ownAssistantApi } from '../assistant/ownAssistantApi.logic'
import { assistantEngine } from '../assistant/assistantEngine.edge'
import { allOff, devPaces, devSwitches } from './devSwitches.logic'
import { fixtureDocuments } from '../search/fixtureDocuments.edge'
import { fixtureManifest } from './fixtureManifest.edge'
import { manifestAnswer } from './manifestAnswer.logic'
import type { ReadManifest } from './readManifest.logic'
import { scriptEngine } from '../assistant/scriptEngine.logic'
import { searchAnswer } from '../search/searchAnswer.logic'
import { lookingUpDocuments, searchScript } from '../search/searchScript.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'
import { foundDocuments } from './foundDocuments.logic'

// The server's wiring: the one place in the shell that reads settings and chooses Adapters, putting the server's
// answers together once with what they need. Routes and server functions use only these.

// The settings a build took from its mode's env file (`.env.e2e`, `.env.production`), under the shell's: a setting
// given when the server starts wins. `vite dev` builds nothing, so its settings are the shell's only.
Object.assign(process.env, { ...import.meta.env.BUILD_SETTINGS, ...process.env })

// A production build (`vite build`) has no Dev switches and no scripted assistant: neither the code that reads the Dev
// switches nor the mock assistant's script is in the build, and without an Engine the server fails.
const production = import.meta.env.MODE === 'production'

// The Engine the ASSISTANT_ENGINE setting names (`ollama` or `together`), which a production build must have.
function requiredEngine() {
  const named = assistantEngine()
  if (!named) throw new Error('An Engine must be set: a production build has no scripted assistant, so set ASSISTANT_ENGINE')
  return named
}

// The Dev switches of the request being answered: those the env vars turn on, and the request's own (an end-to-end
// test's); in a production build, every switch off, always. The slow switches' paces come from the env vars too.
const switches = production ? () => allOff : () => devSwitches(process.env, getRequest())
const paces = devPaces(process.env)

// The Engine that writes the Replies: the one ASSISTANT_ENGINE names, or, but in a production build, the mock
// assistant's script, with the part that tries each Widget, which heeds the slow and dropped Reply switches. Each part
// is handed what it uses of the other Widget: Documents' part, the rule of what the assistant has found, and how to
// look documents up with Search; Search's, how to open a document.
const engine = production
  ? requiredEngine()
  : (assistantEngine() ??
    scriptEngine({
      switches,
      paces,
      scripts: [
        documentScript({ found: foundDocuments, lookUp: lookingUpDocuments }),
        searchScript({ open: openingDocument }),
      ],
    }))

// Where documents are found: the fixture. A real documents API is an Adapter of its own, an edge file in src/search,
// picked here.
const find = fixtureDocuments()

// Where documents are read: the fixture. A real documents API is an Adapter of its own, an edge file in src/documents,
// picked here.
const read = fixtureReadDocument()

// The app's own Assistant API: its Replies come from the Engine, and it keeps Conversations in memory, so a restart
// forgets them. It is handed the Widgets the app has, each by its declaration, as served for the request being
// answered (Search finds and reads documents with the Dev switches of the request), and of those only the ones the
// Manifest turns on for this user, and Document, always: Documents is core. Document opens only the documents the
// app's one rule says the assistant has found in the Conversation (foundDocuments.logic.ts). A feature becomes a Widget
// by adding its declaration here, and in the root route for the browser. It answers each HTTP request at the default
// Assistant API base URL, with the Dev switches of the request.
export const assistant = assistantApiAnswer(
  ownAssistantApi({
    engine,
    widgets: async () => {
      const now = switches()
      const declared = [servedSearchWidget({ find, read, switches: now, paces })]
      const on: string[] = await manifest()
      return [...declared.filter(({ name }) => on.includes(name)), servedDocumentWidget({ read, switches: now, found: foundDocuments })]
    },
    store: inMemoryStore(),
  }),
  { base: '/api/assistant', switches },
)

// The search answer, with the Dev switches of the request.
export const search = (query: string): Promise<SearchResult> => searchAnswer(query, { find, switches: switches(), paces })

// The document answer, with the Dev switches of the request. Documents is core: it answers whatever the Manifest says.
export const readDocument = (id: string): Promise<Document | null> =>
  documentAnswer(id, { read, switches: switches() })

// Where the Manifest is read: the features the FEATURES setting names (comma-separated, empty means none), if it is
// set, or else the fixture. A real Manifest API is an Adapter of its own, an edge file beside it, picked here.
const features = process.env.FEATURES
const readManifest: ReadManifest = features === undefined ? fixtureManifest() : async () => features.split(',')

// The features available to this user.
export const manifest = (): Promise<Manifest> => manifestAnswer(readManifest)
