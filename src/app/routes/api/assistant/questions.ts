import { createFileRoute } from '@tanstack/react-router'
import { questionsHandlers } from '../../../../assistant/assistantApiRoutes.edge'

// The app's own Assistant API, at the default Assistant API base URL (/api/assistant): `POST /api/assistant/questions`.
export const Route = createFileRoute('/api/assistant/questions')({
  server: { handlers: questionsHandlers },
})
