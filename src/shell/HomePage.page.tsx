import { Box, Container, Heading, Stack, Text } from '@chakra-ui/react'
import { accentText } from './Atlas.view'
import { FeatureCards } from './FeatureCards.view'
import { useFeatureLinks } from './useFeatureLinks.session'

// The home page: a welcome, then a tile for each feature this user may use.
export function HomePage() {
  const links = useFeatureLinks()
  return (
    // Centred in what the header leaves; it scrolls only if the window is too short for it.
    <Box as="main" flex="1" minHeight="0" overflowY="auto" display="flex">
      <Container maxWidth="4xl" margin="auto" paddingY="10">
        <Stack gap="10">
          <Stack gap="4" textAlign="center" align="center">
            <Text
              fontSize="xs"
              fontWeight="semibold"
              letterSpacing="0.2em"
              textTransform="uppercase"
              color="purple.300"
            >
              Your knowledge, on hand
            </Text>
            <Heading
              as="h2"
              fontSize={{ base: '4xl', md: '6xl' }}
              fontWeight="bold"
              letterSpacing="-0.04em"
              lineHeight="1.05"
            >
              What do you want{' '}
              <Box as="span" {...accentText}>
                to know?
              </Box>
            </Heading>
            <Text color="fg.muted" fontSize="lg" maxWidth="xl">
              Search every document, or ask Atlas and let it do the reading for you.
            </Text>
          </Stack>
          <FeatureCards links={links} />
        </Stack>
      </Container>
    </Box>
  )
}
