import { createFileRoute } from '@tanstack/react-router'
import { assistant } from '../shell/wiring.server.edge'

// The app's own Assistant API's Conversations, at the default Assistant API base URL (/api/assistant):
// `GET /api/assistant/conversations`, passed on to the API the app's wiring put together.
export const Route = createFileRoute('/api/assistant/conversations')({
  server: { handlers: { GET: () => assistant.listConversations() } },
})
