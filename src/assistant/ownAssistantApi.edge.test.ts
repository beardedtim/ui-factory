import { assistantApiContract } from './assistantApi.logic.contract'
import { assistantApiClient } from './assistantApiClient.edge'
import { inMemoryStore, ownAssistantApi } from './ownAssistantApi.logic'
import { fixtureDocuments } from '../search/fixtureDocuments.edge'
import { allOff } from '../shell/devSwitches.logic'
import { scriptEngine } from './scriptEngine.logic'
import { searchScript } from '../search/searchScript.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'

// A network where the app's own Assistant API answers every request, as its routes pass them on: put together as the
// app does it, with Search as its one Widget, but with every Dev switch off and a store of its own.
const toApp = (): typeof fetch => {
  const app = ownAssistantApi({
    engine: scriptEngine({ switches: () => allOff, scripts: [searchScript] }),
    widgets: () => [servedSearchWidget({ find: fixtureDocuments(), switches: allOff })],
    switches: () => allOff,
    store: inMemoryStore(),
  })
  return async (url, init) => {
    const request = new Request(new URL(String(url), 'http://app'), init)
    const { pathname } = new URL(request.url)
    const workspaceId = /\/workspaces\/([^/]+)$/.exec(pathname)?.[1]
    const conversationId = /\/conversations\/([^/]+)$/.exec(pathname)?.[1]
    if (workspaceId) return app.editWorkspace(request, workspaceId)
    if (conversationId && request.method === 'PATCH') return app.renameConversation(request, conversationId)
    if (conversationId && request.method === 'DELETE') return app.deleteConversation(conversationId)
    if (conversationId) return app.getConversation(conversationId)
    if (pathname.endsWith('/conversations')) return app.listConversations()
    return app.ask(request)
  }
}

assistantApiContract("the client, talking to the app's own Assistant API,", () => assistantApiClient('/api/assistant', toApp()))
