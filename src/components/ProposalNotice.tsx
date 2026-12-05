import { Alert, Button, HStack } from '@chakra-ui/react'
import type { ReactNode } from 'react'

// A notice pinned above a Widget: what the assistant wants to change (`children`), with Apply and Dismiss.
export function ProposalNotice({
  children,
  onApply,
  onDismiss,
}: {
  children: ReactNode
  onApply: () => void
  onDismiss: () => void
}) {
  return (
    <Alert.Root role="alert" status="info" alignItems="center">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{children}</Alert.Title>
      </Alert.Content>
      <HStack gap="2">
        <Button size="sm" onClick={onApply}>
          Apply
        </Button>
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      </HStack>
    </Alert.Root>
  )
}
