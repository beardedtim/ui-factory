import { Badge, Card, chakra, Stack, Text } from '@chakra-ui/react'
import type { FoundDocument } from './search.logic'

// The documents found, each with its title, type and snippet. Given `open`, each title opens its document, and the
// result of the `opened` document is highlighted.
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
    <Stack as="ul" gap="3" listStyleType="none">
      {documents.map(({ id, title, type, snippet }) => (
        <Card.Root
          as="li"
          key={id}
          position="relative"
          aria-current={id === opened || undefined}
          {...(id === opened && { borderColor: 'blue.solid', bg: 'blue.subtle' })}
        >
          <Card.Body gap="1">
            <Card.Title>
              {open ? (
                // The whole result is the button: its overlay covers the card.
                <chakra.button
                  textAlign="start"
                  cursor="pointer"
                  _after={{ content: '""', position: 'absolute', inset: '0' }}
                  onClick={() => open(id)}
                >
                  {title}
                </chakra.button>
              ) : (
                title
              )}
            </Card.Title>
            <Badge alignSelf="start">{type}</Badge>
            <Text>{snippet}</Text>
          </Card.Body>
        </Card.Root>
      ))}
    </Stack>
  )
}
