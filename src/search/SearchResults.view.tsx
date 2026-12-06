import { Box, chakra, HStack, Stack, Text } from '@chakra-ui/react'
import { TypeBadge } from '../shell/TypeBadge.view'
import type { FoundDocument } from './search.logic'

// The documents found, each with its title, type and snippet. Given `open`, each title opens its document, and the
// result of the `opened` document is highlighted, with a bar in the accent down its edge.
export function SearchResults({
  documents,
  opened,
  open,
}: {
  documents: FoundDocument[]
  opened?: string
  open?: (id: string) => void
}) {
  return (
    <Stack as="ul" gap="2" listStyleType="none">
      {documents.map(({ id, title, type, snippet }) => {
        const current = id === opened
        return (
          <Box
            as="li"
            key={id}
            position="relative"
            overflow="hidden"
            aria-current={current || undefined}
            paddingX="5"
            paddingY="4"
            rounded="xl"
            borderWidth="1px"
            borderColor={current ? 'purple.500/70' : 'whiteAlpha.100'}
            bg={current ? 'purple.500/12' : 'whiteAlpha.50'}
            transition="all 0.15s"
            _hover={open && !current ? { bg: 'whiteAlpha.100', borderColor: 'whiteAlpha.200' } : undefined}
            _focusWithin={{ borderColor: 'purple.400' }}
            _before={
              current
                ? {
                    content: '""',
                    position: 'absolute',
                    insetY: '0',
                    insetStart: '0',
                    width: '3px',
                    bgGradient: 'to-b',
                    gradientFrom: 'purple.400',
                    gradientTo: 'cyan.400',
                  }
                : undefined
            }
          >
            <Stack gap="1.5">
              <HStack gap="3" justify="space-between" align="start">
                <Text fontWeight="semibold" fontSize="md" letterSpacing="-0.01em">
                  {open ? (
                    // The whole result is the button: its overlay covers the row.
                    <chakra.button
                      textAlign="start"
                      cursor="pointer"
                      _focusVisible={{ outline: 'none' }}
                      _after={{
                        content: '""',
                        position: 'absolute',
                        inset: '0',
                      }}
                      onClick={() => open(id)}
                    >
                      {title}
                    </chakra.button>
                  ) : (
                    title
                  )}
                </Text>
                <TypeBadge type={type} />
              </HStack>
              <Text color="fg.muted" fontSize="sm" lineHeight="tall">
                {snippet}
              </Text>
            </Stack>
          </Box>
        )
      })}
    </Stack>
  )
}
