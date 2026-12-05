import { Badge, Card, Stack, Text } from '@chakra-ui/react'
import type { Document } from '../core/search'

export function SearchResults({ documents }: { documents: Document[] }) {
  return (
    <Stack as="ul" gap="3" listStyleType="none">
      {documents.map(({ id, title, type, snippet }) => (
        <Card.Root as="li" key={id}>
          <Card.Body gap="1">
            <Card.Title>{title}</Card.Title>
            <Badge alignSelf="start">{type}</Badge>
            <Text>{snippet}</Text>
          </Card.Body>
        </Card.Root>
      ))}
    </Stack>
  )
}
