import { createFileRoute } from '@tanstack/react-router'
import { assistant } from '../../../serverLayer.server'

// One of the app's own Assistant API's Conversations, at the default Assistant API base URL (/api/assistant):
// `GET`, `PATCH` (rename) and `DELETE /api/assistant/conversations/<id>`.
export const Route = createFileRoute('/api/assistant/conversations/$id')({
  server: {
    handlers: {
      GET: ({ params }) => assistant.getConversation(params.id),
      PATCH: ({ request, params }) => assistant.renameConversation(request, params.id),
      DELETE: ({ params }) => assistant.deleteConversation(params.id),
    },
  },
})
