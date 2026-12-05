import { createFileRoute } from '@tanstack/react-router'
import { assistant } from '../../../serverLayer.server'

// The app's own Assistant API, at the default Assistant API base URL (/api/assistant): `POST /api/assistant/questions`.
export const Route = createFileRoute('/api/assistant/questions')({
  server: { handlers: { POST: ({ request }) => assistant.ask(request) } },
})
