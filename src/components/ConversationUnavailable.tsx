import { Button, Heading, Stack, Text } from '@chakra-ui/react'
import { InAppLink } from '../shell/InAppLink.view'

// What shows instead of a Conversation that is not on screen: that it is loading; that there is no Conversation at
// this address, with a link to start a new one (`newHref`, which calls `onNew`); or that it failed to load, with Retry.
export function ConversationUnavailable({
  status,
  newHref,
  onNew,
  onRetry,
}: {
  status: 'loading' | 'not-found' | 'failed'
  newHref: string
  onNew: () => void
  onRetry: () => void
}) {
  if (status === 'loading') return <Text color="fg.muted">Loading conversation…</Text>
  if (status === 'failed')
    return (
      <Stack gap="4" align="start">
        <Heading as="h2" size="md">
          Couldn&apos;t load this conversation
        </Heading>
        <Button onClick={onRetry}>Retry</Button>
      </Stack>
    )
  return (
    <Stack gap="4" align="start">
      <Heading as="h2" size="md">
        Conversation not found
      </Heading>
      <Text>There&apos;s no conversation at this address.</Text>
      <InAppLink href={newHref} onFollow={onNew}>
        Start a new conversation
      </InAppLink>
    </Stack>
  )
}
