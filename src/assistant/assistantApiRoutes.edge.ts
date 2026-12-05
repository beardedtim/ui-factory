import { assistant } from '../shell/wiring.server.edge'

// The HTTP routes of the app's own Assistant API, at the default Assistant API base URL (/api/assistant): each passes
// its request on to the API the app's wiring put together. The router reads routes only from
// `src/app/routes/api/assistant/`, so each file there only registers its handlers from here (ADR 0012).

type Asked = { request: Request }
type One = { params: { id: string } }

// `POST /api/assistant/questions`.
export const questionsHandlers = { POST: ({ request }: Asked) => assistant.ask(request) }

// `GET /api/assistant/conversations`.
export const conversationsHandlers = { GET: () => assistant.listConversations() }

// `GET`, `PATCH` (rename) and `DELETE /api/assistant/conversations/<id>`.
export const conversationHandlers = {
  GET: ({ params }: One) => assistant.getConversation(params.id),
  PATCH: ({ request, params }: Asked & One) => assistant.renameConversation(request, params.id),
  DELETE: ({ params }: One) => assistant.deleteConversation(params.id),
}

// `PUT /api/assistant/workspaces/<id>` with the user's Edit of the Widget.
export const workspaceHandlers = {
  PUT: ({ request, params }: Asked & One) => assistant.editWorkspace(request, params.id),
}
