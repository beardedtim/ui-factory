import { Button, Heading, Text, VStack } from '@chakra-ui/react'
import { accentGradient, AtlasMark, AtlasSurface } from './Atlas.view'

// Shown on its own, as without the Manifest there is no app to show around it.
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <AtlasSurface as="main" height="100dvh" display="flex" alignItems="center" justifyContent="center">
      <VStack gap="4" textAlign="center">
        <AtlasMark size="12" />
        <Heading as="h1" fontSize="2xl" fontWeight="semibold" letterSpacing="-0.02em">
          Couldn&apos;t load the app
        </Heading>
        <Text color="fg.muted">Atlas couldn&apos;t start. Try again in a moment.</Text>
        <Button {...accentGradient} color="white" rounded="full" paddingX="6" onClick={onRetry}>
          Retry
        </Button>
      </VStack>
    </AtlasSurface>
  )
}
