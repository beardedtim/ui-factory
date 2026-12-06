import { Box, Container, Heading, Link, Text, VStack } from '@chakra-ui/react'
import { accentGradient, accentText } from './Atlas.view'

// `homeHref`: the address of the home page, which the app knows.
export function NotFoundPage({ homeHref }: { homeHref: string }) {
  return (
    <Box as="main" flex="1" minHeight="0" overflowY="auto" display="flex">
      <Container margin="auto" paddingY="10">
        <VStack gap="4" textAlign="center">
          <Text
            fontSize="7xl"
            fontWeight="bold"
            letterSpacing="-0.05em"
            lineHeight="1"
            {...accentText}
            aria-hidden="true"
          >
            404
          </Text>
          <Heading as="h2" fontSize="2xl" fontWeight="semibold" letterSpacing="-0.02em">
            Page not found
          </Heading>
          <Text color="fg.muted">There&apos;s nothing at this address.</Text>
          <Link
            href={homeHref}
            {...accentGradient}
            marginTop="4"
            paddingX="5"
            paddingY="2.5"
            rounded="full"
            color="white"
            fontWeight="medium"
            textDecoration="none"
            _hover={{ textDecoration: 'none', opacity: 0.9 }}
          >
            Go home
          </Link>
        </VStack>
      </Container>
    </Box>
  )
}
