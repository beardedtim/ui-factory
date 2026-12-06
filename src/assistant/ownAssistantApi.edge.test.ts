import { assistantApiContract } from './assistantApi.logic.contract'
import { assistantApiAnswer } from './assistantApiAnswer.logic'
import { assistantApiClient } from './assistantApiClient.edge'
import { inMemoryStore, ownAssistantApi } from './ownAssistantApi.logic'
import { fixtureDocuments } from '../search/fixtureDocuments.edge'
import { fixtureReadDocument } from '../documents/fixtureDocuments.edge'
import { allOff } from '../shell/devSwitches.logic'
import { scriptEngine } from './scriptEngine.logic'
import { searchScript } from '../search/searchScript.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'

// A network where the app's own Assistant API answers every request, as its route passes them on: put together as the
// app does it, with Search as its one Widget, but with every Dev switch off and a store of its own.
const toApp = (): typeof fetch => {
  const answer = assistantApiAnswer(
    ownAssistantApi({
      engine: scriptEngine({ switches: () => allOff, scripts: [searchScript()] }),
      widgets: () => [servedSearchWidget({ find: fixtureDocuments(), read: fixtureReadDocument(), switches: allOff }, { shows: true })],
      store: inMemoryStore(),
    }),
    { base: '/api/assistant', switches: () => allOff },
  )
  return async (url, init) => answer(new Request(new URL(String(url), 'http://app'), init))
}

assistantApiContract("the client, talking to the app's own Assistant API,", () => assistantApiClient('/api/assistant', toApp()))
