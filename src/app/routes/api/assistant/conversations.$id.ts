import { createFileRoute } from '@tanstack/react-router'
import { assistantApiConversation, assistantApiConversationDelete, assistantApiConversationRename } from '../../../../features/assistant.server'

// One of the app's own Assistant API's Conversations, at the default Assistant API base URL (/api/assistant):
// `GET`, `PATCH` (rename) and `DELETE /api/assistant/conversations/<id>`.
export const Route = createFileRoute('/api/assistant/conversations/$id')({
  server: {
    handlers: {
      GET: ({ params }) => assistantApiConversation(params.id),
      PATCH: ({ request, params }) => assistantApiConversationRename(request, params.id),
      DELETE: ({ params }) => assistantApiConversationDelete(params.id),
    },
  },
})
