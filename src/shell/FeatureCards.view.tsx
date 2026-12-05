import { Card, LinkBox, LinkOverlay, SimpleGrid, Text } from '@chakra-ui/react'

export function FeatureCards({ links }: { links: { title: string; href: string }[] }) {
  if (links.length === 0) return <Text>No features are available</Text>
  return (
    <SimpleGrid minChildWidth="2xs" gap="4">
      {links.map(({ title, href }) => (
        <LinkBox as={Card.Root} key={href}>
          <Card.Body>
            <Card.Title>
              <LinkOverlay href={href}>{title}</LinkOverlay>
            </Card.Title>
          </Card.Body>
        </LinkBox>
      ))}
    </SimpleGrid>
  )
}
