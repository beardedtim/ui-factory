import { createFileRoute } from '@tanstack/react-router'
import { assistant } from '../shell/wiring.server.edge'

// The app's own Assistant API, at the default Assistant API base URL (/api/assistant): every request under it, passed
// on to the answer the app's wiring put together, which says what each one asks (assistantApiAnswer.logic.ts).
const answer = ({ request }: { request: Request }) => assistant(request)

export const Route = createFileRoute('/api/assistant/$')({
  server: { handlers: { GET: answer, POST: answer, PUT: answer, PATCH: answer, DELETE: answer } },
})
