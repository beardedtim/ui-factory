import { createFileRoute } from '@tanstack/react-router'
import { assistant } from '../shell/wiring.server.edge'

// The app's own Assistant API's Workspaces, at the default Assistant API base URL (/api/assistant):
// `PUT /api/assistant/workspaces/<id>` with the user's Edit of the Widget, passed on to the API the app's wiring put
// together.
export const Route = createFileRoute('/api/assistant/workspaces/$id')({
  server: { handlers: { PUT: ({ request, params }) => assistant.editWorkspace(request, params.id) } },
})
