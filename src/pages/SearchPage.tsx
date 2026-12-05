import { Container, Heading, Stack } from '@chakra-ui/react'
import { DocumentSearch } from '../widgets/DocumentSearch'

export function SearchPage() {
  return (
    <Container as="main" paddingY="6">
      <Stack gap="4">
        <Heading as="h2">Search</Heading>
        <DocumentSearch />
      </Stack>
    </Container>
  )
}
