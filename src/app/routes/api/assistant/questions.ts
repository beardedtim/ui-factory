import { createFileRoute } from '@tanstack/react-router'
import { assistantApiQuestion } from '../../../../features/assistant.server'
import { assistantEngine } from '../../../../features/assistantEngine.server'

// The app's own Assistant API, at the default Assistant API base URL (/api/assistant): `POST /api/assistant/questions`.
// Its Replies come from the Engine the ASSISTANT_ENGINE setting names (`ollama` or `together`), or else from the mock
// assistant's script.
const engine = assistantEngine()

export const Route = createFileRoute('/api/assistant/questions')({
  server: { handlers: { POST: ({ request }) => assistantApiQuestion(request, undefined, engine) } },
})
