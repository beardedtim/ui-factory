import { createFileRoute } from '@tanstack/react-router'
import { requireFeature } from '../shell/requireFeature.edge'
import { AssistantPage } from './AssistantPage.page'

// The Assistant page's route: the shell's routes (`src/shell/routes.edge.ts`) put it at /assistant/{-$id}, so
// `/assistant` is a new Conversation and `/assistant/<id>` the Conversation with that id. One route for both, so the
// page stays on screen when the first Question of a new Conversation moves it to its own address.
export const Route = createFileRoute('/assistant/{-$id}')({
  beforeLoad: requireFeature('assistant'),
  component: AssistantRoute,
})

function AssistantRoute() {
  const { id } = Route.useParams()
  const navigate = Route.useNavigate()
  return (
    <AssistantPage
      conversationId={id}
      onOpen={(conversationId, { replace }) =>
        navigate({ to: '/assistant/{-$id}', params: { id: conversationId }, replace })
      }
    />
  )
}
