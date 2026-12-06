import { Button, CloseButton, Heading, HStack, Spinner, Stack, Text } from '@chakra-ui/react'
import { TypeBadge } from '../shell/TypeBadge.view'
import type { DocumentScreen } from './document.logic'
import { DocumentText } from './DocumentText.view'

// The Document Screen as a reading pane beside the results, as on /search, closed by its close button: the open
// document, as DocumentContent shows it, scrolling in the pane. Nothing while no document is open.
export function DocumentView({ state, close, retry }: Pick<DocumentScreen, 'state' | 'close' | 'retry'>) {
  if (state.kind === 'closed') return null
  return (
    <Stack as="aside" aria-label="Document" position="relative" height={{ md: 'full' }} overflowY={{ md: 'auto' }}>
      <CloseButton
        aria-label="Close the document"
        size="sm"
        rounded="full"
        position="absolute"
        top="5"
        insetEnd="5"
        zIndex="1"
        onClick={close}
      />
      <Stack maxWidth="2xl" width="full" marginX="auto" paddingX={{ base: '6', md: '12' }} paddingY="10">
        <DocumentContent state={state} retry={retry} />
      </Stack>
    </Stack>
  )
}

// The open document, with no way to leave it, for each place that shows one to wrap with its own: its title, type and
// whole text, or that it is loading, doesn't exist, or couldn't be loaded, with Try again. Nothing while none is open.
export function DocumentContent({ state, retry }: Pick<DocumentScreen, 'state' | 'retry'>) {
  switch (state.kind) {
    case 'closed':
      return null
    case 'loading':
      return (
        <HStack gap="3" color="fg.muted">
          <Spinner size="sm" color="purple.300" aria-hidden="true" />
          <Text role="status">Loading the document…</Text>
        </HStack>
      )
    case 'shown':
      return (
        <Stack gap="6">
          <Stack gap="3" paddingBottom="6" borderBottomWidth="1px" borderColor="whiteAlpha.100">
            <TypeBadge type={state.document.type} />
            <Heading as="h3" fontSize="3xl" fontWeight="bold" letterSpacing="-0.03em" lineHeight="1.15">
              {state.document.title}
            </Heading>
          </Stack>
          <DocumentText body={state.document.body} />
        </Stack>
      )
    case 'missing':
      return <Text color="fg.muted">This document doesn&apos;t exist</Text>
    case 'failed':
      return (
        <HStack
          gap="4"
          justify="space-between"
          paddingX="5"
          paddingY="4"
          rounded="xl"
          borderWidth="1px"
          borderColor="red.500/40"
          bg="red.500/10"
        >
          <Text color="red.200">This document couldn&apos;t be loaded</Text>
          <Button size="sm" variant="outline" colorPalette="red" rounded="full" onClick={retry}>
            Try again
          </Button>
        </HStack>
      )
  }
}
