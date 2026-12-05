import { createFileRoute } from '@tanstack/react-router'
import { mockConversation, mockConversationDelete, mockConversationRename } from '../../../../features/assistant.server'

// One of the mock assistant's Conversations, at the default Assistant API base URL (/api/assistant):
// `GET`, `PATCH` (rename) and `DELETE /api/assistant/conversations/<id>`.
export const Route = createFileRoute('/api/assistant/conversations/$id')({
  server: {
    handlers: {
      GET: ({ params }) => mockConversation(params.id),
      PATCH: ({ request, params }) => mockConversationRename(request, params.id),
      DELETE: ({ params }) => mockConversationDelete(params.id),
    },
  },
})
