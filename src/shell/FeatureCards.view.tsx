import { Box, Heading, HStack, LinkBox, LinkOverlay, SimpleGrid, Text } from '@chakra-ui/react'
import { accentGradient, glass } from './Atlas.view'
import { FeatureIcon } from './FeatureIcon.view'

// What each feature's tile says it is for, by its title.
const blurbs: Record<string, string> = {
  Search: 'Find any document in your library in a keystroke, and read it right beside the results.',
  Assistant: 'Ask in plain words. Atlas searches, reads and answers, and shows its work as it goes.',
}

// A large tile for each feature, with its icon and what it is for, the whole tile opening it.
export function FeatureCards({ links }: { links: { title: string; href: string }[] }) {
  if (links.length === 0)
    return (
      <Text color="fg.muted" textAlign="center">
        No features are available
      </Text>
    )
  return (
    <SimpleGrid columns={{ base: 1, md: Math.min(links.length, 2) }} gap="5">
      {links.map(({ title, href }) => (
        <LinkBox
          key={href}
          {...glass}
          role="group"
          rounded="2xl"
          padding="7"
          transition="all 0.2s"
          _hover={{
            borderColor: 'purple.500/60',
            bg: 'whiteAlpha.100',
            transform: 'translateY(-2px)',
          }}
          _focusWithin={{ borderColor: 'purple.400' }}
        >
          <Box
            {...accentGradient}
            display="inline-flex"
            padding="3"
            rounded="xl"
            color="white"
            boxShadow="0 8px 24px -8px rgba(139, 92, 246, 0.7)"
          >
            <FeatureIcon title={title} size="6" />
          </Box>
          <Heading as="h3" fontSize="xl" fontWeight="semibold" letterSpacing="-0.01em" marginTop="5">
            <LinkOverlay href={href} _focusVisible={{ outline: 'none' }}>
              {title}
            </LinkOverlay>
          </Heading>
          {blurbs[title] && (
            <Text color="fg.muted" marginTop="2" lineHeight="tall">
              {blurbs[title]}
            </Text>
          )}
          <HStack
            gap="1"
            marginTop="5"
            fontSize="sm"
            fontWeight="medium"
            color="purple.300"
            aria-hidden="true"
            transition="gap 0.2s"
            _groupHover={{ gap: '2' }}
          >
            Open <span>→</span>
          </HStack>
        </LinkBox>
      ))}
    </SimpleGrid>
  )
}
