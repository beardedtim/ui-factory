import type { AssistantEvent } from './assistant.logic'
import { assistantApiContract } from './assistantApi.logic.contract'
import { fakeAssistantApi } from './fakeAssistantApi.logic'

// Opens Search for "search for <query>", as the contract asks.
const opensSearch = (question: string): AssistantEvent[] => {
  const query = /^search for (.+)$/.exec(question)?.[1]
  return query ? [{ type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query, results: [] }] : []
}

assistantApiContract('the fake Assistant API', () => fakeAssistantApi({ workspace: opensSearch }).api)
