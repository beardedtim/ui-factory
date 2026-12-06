import { Button, Heading, HStack, Spinner, Stack, Text } from '@chakra-ui/react'
import { accentGradient } from '../shell/Atlas.view'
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
  if (status === 'loading')
    return (
      <HStack gap="3" color="fg.muted" justify="center" paddingY="20">
        <Spinner size="sm" color="purple.300" aria-hidden="true" />
        <Text>Loading conversation…</Text>
      </HStack>
    )
  if (status === 'failed')
    return (
      <Stack gap="4" align="center" textAlign="center" paddingY="20">
        <Heading as="h2" fontSize="2xl" fontWeight="semibold" letterSpacing="-0.02em">
          Couldn&apos;t load this conversation
        </Heading>
        <Button rounded="full" {...accentGradient} color="white" paddingX="6" onClick={onRetry}>
          Retry
        </Button>
      </Stack>
    )
  return (
    <Stack gap="4" align="center" textAlign="center" paddingY="20">
      <Heading as="h2" fontSize="2xl" fontWeight="semibold" letterSpacing="-0.02em">
        Conversation not found
      </Heading>
      <Text color="fg.muted">There&apos;s no conversation at this address.</Text>
      <InAppLink
        href={newHref}
        onFollow={onNew}
        {...accentGradient}
        color="white"
        rounded="full"
        paddingX="5"
        paddingY="2.5"
        fontWeight="medium"
        textDecoration="none"
        _hover={{ textDecoration: 'none', opacity: 0.9 }}
      >
        Start a new conversation
      </InAppLink>
    </Stack>
  )
}
