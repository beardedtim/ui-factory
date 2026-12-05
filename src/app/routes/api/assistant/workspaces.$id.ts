import { createFileRoute } from '@tanstack/react-router'
import { assistantApiWorkspaceEdit } from '../../../../features/assistant.server'

// The app's own Assistant API's Workspaces, at the default Assistant API base URL (/api/assistant):
// `PUT /api/assistant/workspaces/<id>` with the user's edit of the Widget.
export const Route = createFileRoute('/api/assistant/workspaces/$id')({
  server: { handlers: { PUT: ({ request, params }) => assistantApiWorkspaceEdit(request, params.id) } },
})
