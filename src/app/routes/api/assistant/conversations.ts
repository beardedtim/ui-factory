import { createFileRoute } from '@tanstack/react-router'
import { mockConversations } from '../../../../features/assistant.server'

// The mock assistant's Conversations, at the default Assistant API base URL (/api/assistant):
// `GET /api/assistant/conversations`.
export const Route = createFileRoute('/api/assistant/conversations')({
  server: { handlers: { GET: () => mockConversations() } },
})
