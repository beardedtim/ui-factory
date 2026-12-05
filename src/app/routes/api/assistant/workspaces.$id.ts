import { createFileRoute } from '@tanstack/react-router'
import { workspaceHandlers } from '../../../../assistant/assistantApiRoutes.edge'

// The app's own Assistant API's Workspaces, at the default Assistant API base URL (/api/assistant):
// `PUT /api/assistant/workspaces/<id>` with the user's edit of the Widget.
export const Route = createFileRoute('/api/assistant/workspaces/$id')({
  server: { handlers: workspaceHandlers },
})
