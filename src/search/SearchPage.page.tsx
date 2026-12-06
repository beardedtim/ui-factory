import { Container, Heading, SimpleGrid, Stack } from '@chakra-ui/react'
import { DocumentView } from '../documents/DocumentView.view'
import { useDocument } from '../documents/useDocument.session'
import { SearchView } from './SearchView.view'
import { useSearch } from './useSearch.session'

// The Search page: one Search session, starting from `query`, which tells `onQueryChange` each new Query, and beside
// its results one Documents session, starting from `documentId`, which tells `onDocumentChange` each document opened
// or that it closed. Each result opens its document there.
export function SearchPage({
  query,
  onQueryChange,
  documentId,
  onDocumentChange,
}: {
  query?: string
  onQueryChange?: (query: string) => void
  documentId?: string
  onDocumentChange?: (id: string | undefined) => void
}) {
  const search = useSearch({ query, onQueryChange })
  const documents = useDocument({ documentId, onDocumentChange })
  return (
    <Container as="main" paddingY="6">
      <Stack gap="4">
        <Heading as="h2">Search</Heading>
        <SimpleGrid columns={{ base: 1, lg: documents.opened === undefined ? 1 : 2 }} gap="6" alignItems="start">
          <SearchView {...search} opened={documents.opened} open={documents.open} />
          <DocumentView {...documents} />
        </SimpleGrid>
      </Stack>
    </Container>
  )
}
