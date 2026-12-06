import { Button, HStack, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { accentGradient } from '../shell/Atlas.view'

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
    <HStack
      role="alert"
      gap="3"
      paddingX="4"
      paddingY="3"
      rounded="xl"
      borderWidth="1px"
      borderColor="purple.500/50"
      bg="purple.500/12"
      boxShadow="0 8px 32px -12px rgba(139, 92, 246, 0.6)"
    >
      <Text as="span" fontSize="lg" color="purple.300" aria-hidden="true">
        ✦
      </Text>
      <Text flex="1" fontWeight="medium" fontSize="sm">
        {children}
      </Text>
      <HStack gap="1">
        <Button size="sm" variant="ghost" rounded="full" onClick={onDismiss}>
          Dismiss
        </Button>
        <Button size="sm" rounded="full" {...accentGradient} color="white" onClick={onApply}>
          Apply
        </Button>
      </HStack>
    </HStack>
  )
}
