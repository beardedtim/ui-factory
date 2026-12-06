import { createFileRoute } from '@tanstack/react-router'
import { assistant } from '../shell/wiring.server.edge'

// One of the app's own Assistant API's Conversations, at the default Assistant API base URL (/api/assistant):
// `GET`, `PATCH` (rename) and `DELETE /api/assistant/conversations/<id>`, passed on to the API the app's wiring put
// together.
export const Route = createFileRoute('/api/assistant/conversations/$id')({
  server: {
    handlers: {
      GET: ({ params }) => assistant.getConversation(params.id),
      PATCH: ({ request, params }) => assistant.renameConversation(request, params.id),
      DELETE: ({ params }) => assistant.deleteConversation(params.id),
    },
  },
})
