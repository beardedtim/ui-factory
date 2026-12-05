import { createFileRoute } from '@tanstack/react-router'
import { conversationsHandlers } from '../../../../assistant/assistantApiRoutes.edge'

// The app's own Assistant API's Conversations, at the default Assistant API base URL (/api/assistant):
// `GET /api/assistant/conversations`.
export const Route = createFileRoute('/api/assistant/conversations')({
  server: { handlers: conversationsHandlers },
})
