import { Container, Heading, Link, Text, VStack } from '@chakra-ui/react'

// `homeHref`: the address of the home page, which the app knows.
export function NotFoundPage({ homeHref }: { homeHref: string }) {
  return (
    <Container as="main" paddingY="6">
      <VStack align="start" gap="4">
        <Heading as="h2">Page not found</Heading>
        <Text>There&apos;s nothing at this address.</Text>
        <Link href={homeHref}>Go home</Link>
      </VStack>
    </Container>
  )
}
