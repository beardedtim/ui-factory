import { Badge, Button, CloseButton, Heading, HStack, Stack, Text } from '@chakra-ui/react'
import type { DocumentScreen, DocumentState } from './document.logic'
import { DocumentText } from './DocumentText.view'

// The Document Screen, as a panel with a close button: the open document's title, type and whole text, or that it is
// loading, doesn't exist, or couldn't be loaded, with Try again. Nothing while no document is open.
export function DocumentView({ state, close, retry }: Pick<DocumentScreen, 'state' | 'close' | 'retry'>) {
  if (state.kind === 'closed') return null
  return (
    <Stack as="aside" aria-label="Document" position="relative" padding="5" paddingEnd="12" borderWidth="1px" rounded="l2">
      <CloseButton aria-label="Close the document" size="sm" position="absolute" top="3" insetEnd="3" onClick={close} />
      <Shows state={state} retry={retry} />
    </Stack>
  )
}

function Shows({ state, retry }: { state: Exclude<DocumentState, { kind: 'closed' }>; retry: () => void }) {
  switch (state.kind) {
    case 'loading':
      return <Text role="status">Loading the document…</Text>
    case 'shown':
      return (
        <Stack gap="4">
          <Stack gap="2">
            <Heading as="h3" size="2xl">
              {state.document.title}
            </Heading>
            <Badge alignSelf="start">{state.document.type}</Badge>
          </Stack>
          <DocumentText body={state.document.body} />
        </Stack>
      )
    case 'missing':
      return <Text>This document doesn&apos;t exist</Text>
    case 'failed':
      return (
        <HStack gap="4">
          <Text>This document couldn&apos;t be loaded</Text>
          <Button onClick={retry}>Try again</Button>
        </HStack>
      )
  }
}
