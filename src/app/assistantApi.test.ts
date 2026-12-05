import { assistantApiContract } from '../core/assistantApi.contract'
import { assistantApi } from '../clients/assistantApi'
import { inMemoryStore, ownAssistantApi } from '../server/assistantApi.server'
import { fixtureDocuments } from '../infrastructure/fixtureDocuments'
import { allOff } from '../server/devSwitches.server'
import { scriptEngine } from '../server/scriptEngine.server'

// A network where the app's own Assistant API answers every request, as its routes pass them on: put together as the
// app does it, but with every Dev switch off and a store of its own.
const toApp = (): typeof fetch => {
  const app = ownAssistantApi({
    engine: scriptEngine({ switches: () => allOff }),
    find: fixtureDocuments(),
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

assistantApiContract("the client, talking to the app's own Assistant API,", () => assistantApi('/api/assistant', toApp()))
