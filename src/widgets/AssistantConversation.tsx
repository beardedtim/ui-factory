import { Box } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { ConversationUnavailable } from '../components/ConversationUnavailable'
import { useAddresses } from '../shell/outside.session'
import { CurrentConversation, useCurrentConversation, useHistory } from '../hooks/useConversations'

// The Conversation at the address: `children` (its chat and Workspace) once it is open, starting afresh for each
// Conversation; until then that it is loading, not found, or failed to load.
export function AssistantConversation({ children }: { children: ReactNode }) {
  const { status, retry } = useCurrentConversation()
  const { open } = useHistory()
  const { conversation: conversationHref } = useAddresses()
  if (status === 'open') return <CurrentConversation>{children}</CurrentConversation>
  return (
    <Box flex="1" padding="4">
      <ConversationUnavailable
        status={status}
        newHref={conversationHref()}
        onNew={() => open(undefined)}
        onRetry={retry}
      />
    </Box>
  )
}
