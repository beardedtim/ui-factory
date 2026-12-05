import { createFileRoute } from '@tanstack/react-router'
import { mockAssistant } from '../../../../features/assistant.server'

// The mock assistant, at the default Assistant API base URL (/api/assistant): `POST /api/assistant/questions`.
export const Route = createFileRoute('/api/assistant/questions')({
  server: { handlers: { POST: ({ request }) => mockAssistant(request) } },
})
