import type { AssistantApi, ConversationRecord, OpenWorkspace } from './assistant.logic'
import { readAssistantEvents } from './assistantEvents.logic'

// The Assistant API at `baseUrl` (see .docs/adr/0001-assistant-api.md):
// - `ask`: `POST <baseUrl>/questions` with the Question, the id of its Conversation, if the API made one yet, and a
//   snapshot of the Workspace, if one is open, answered by a stream of Events; its signal cancels the request;
// - `editWorkspace`: `PUT <baseUrl>/workspaces/<id>` with the user's edit, answered by the Workspace's whole state;
// - `listConversations`: `GET <baseUrl>/conversations`, answered by the Conversations, newest first;
// - `getConversation`: `GET <baseUrl>/conversations/<id>`, answered by the Conversation, or `404` if the API does not
//   know it;
// - `renameConversation`: `PATCH <baseUrl>/conversations/<id>` with the new title, answered by the Conversation as
//   History lists it;
// - `deleteConversation`: `DELETE <baseUrl>/conversations/<id>`.
export function assistantApiClient(baseUrl: string, fetchFn: typeof fetch = fetch): AssistantApi {
  const base = baseUrl.replace(/\/+$/, '')
  return {
    ask: async function* (question, workspace, conversation, signal) {
      const response = await fetchFn(`${base}/questions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({ question, conversation, workspace }),
        signal,
      })
      if (!response.ok || !response.body) throw new Error(`The Assistant API failed: ${response.status}`)
      yield* readAssistantEvents(response.body)
    },
    editWorkspace: async (workspaceId, edit) => {
      const response = await fetchFn(`${base}/workspaces/${encodeURIComponent(workspaceId)}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(edit),
      })
      if (!response.ok) throw new Error(`The Assistant API failed: ${response.status}`)
      return response.json()
    },
    listConversations: async () => {
      const response = await fetchFn(`${base}/conversations`)
      if (!response.ok) throw new Error(`The Assistant API failed: ${response.status}`)
      return response.json()
    },
    getConversation: async (conversationId) => {
      const response = await fetchFn(`${base}/conversations/${encodeURIComponent(conversationId)}`)
      if (response.status === 404) return undefined
      if (!response.ok) throw new Error(`The Assistant API failed: ${response.status}`)
      // The API sends `null` for a Workspace with nothing in it yet.
      const { workspace, ...conversation }: Omit<ConversationRecord, 'workspace'> & { workspace: OpenWorkspace | null } =
        await response.json()
      return { ...conversation, workspace: workspace ?? undefined }
    },
    renameConversation: async (conversationId, title) => {
      const response = await fetchFn(`${base}/conversations/${encodeURIComponent(conversationId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title }),
      })
      if (!response.ok) throw new Error(`The Assistant API failed: ${response.status}`)
      return response.json()
    },
    deleteConversation: async (conversationId) => {
      const response = await fetchFn(`${base}/conversations/${encodeURIComponent(conversationId)}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(`The Assistant API failed: ${response.status}`)
    },
  }
}
