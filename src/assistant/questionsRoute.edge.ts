import { createFileRoute } from '@tanstack/react-router'
import { assistant } from '../shell/wiring.server.edge'

// The app's own Assistant API, at the default Assistant API base URL (/api/assistant): `POST /api/assistant/questions`,
// passed on to the API the app's wiring put together.
export const Route = createFileRoute('/api/assistant/questions')({
  server: { handlers: { POST: ({ request }) => assistant.ask(request) } },
})
