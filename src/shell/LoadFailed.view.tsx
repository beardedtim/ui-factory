import { Button, Center, Heading, VStack } from '@chakra-ui/react'

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Center as="main" minHeight="100vh">
      <VStack gap="4">
        <Heading as="h1">Couldn&apos;t load the app</Heading>
        <Button onClick={onRetry}>Retry</Button>
      </VStack>
    </Center>
  )
}
