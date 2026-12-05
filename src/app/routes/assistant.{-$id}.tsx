import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { getAssistantApiUrl } from '../../shell/serverFunctions.edge'
import { assistantApi } from '../../clients/assistantApi'
import { AssistantConversations } from '../../hooks/useConversations'
import { AssistantPage } from '../../pages/AssistantPage'
import { requireFeature } from '../../shell/requireFeature.edge'

// The Assistant: `/assistant` is a new Conversation, `/assistant/<id>` the Conversation with that id. One route for
// both, so the page stays on screen when the first Question of a new Conversation moves it to its own address.
export const Route = createFileRoute('/assistant/{-$id}')({
  beforeLoad: requireFeature('assistant'),
  // Where the Assistant API is comes from the server's settings, so pointing at another assistant changes no code.
  // Fetched once and kept, so going from one Conversation to another does not ask the server again.
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['assistantApiUrl'],
      queryFn: () => getAssistantApiUrl(),
      staleTime: Infinity,
    }),
  component: AssistantRoute,
})

function AssistantRoute() {
  const assistantApiUrl = Route.useLoaderData()
  const { id } = Route.useParams()
  const navigate = Route.useNavigate()
  const api = useMemo(() => assistantApi(assistantApiUrl), [assistantApiUrl])
  return (
    <AssistantConversations
      api={api}
      conversationId={id}
      onOpen={(conversationId, { replace }) =>
        navigate({ to: '/assistant/{-$id}', params: { id: conversationId }, replace })
      }
    >
      <AssistantPage />
    </AssistantConversations>
  )
}
