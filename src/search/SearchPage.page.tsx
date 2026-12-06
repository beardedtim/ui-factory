import { Box, Flex, Heading, Stack } from '@chakra-ui/react'
import { DocumentView } from '../documents/DocumentView.view'
import { useDocument } from '../documents/useDocument.session'
import { SearchView } from './SearchView.view'
import { useSearch } from './useSearch.session'

// The Search page: one Search session, starting from `query`, which tells `onQueryChange` each new Query, and beside
// its results one Documents session, starting from `documentId`, which tells `onDocumentChange` each document opened
// or that it closed. Each result opens its document there. It fills the window under the header: the results scroll in
// their column, centred while no document is open, and the open document scrolls in its own pane on the right.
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
  const reading = documents.opened !== undefined
  return (
    // On a phone-sized window the document sits under the results, and the page scrolls as one.
    <Flex as="main" flex="1" minHeight="0" direction={{ base: 'column', md: 'row' }} overflowY={{ base: 'auto', md: 'hidden' }}>
      <Box flex={{ md: reading ? '0 0 42%' : '1' }} minWidth="0" overflowY={{ md: 'auto' }}>
        <Stack gap="6" maxWidth="3xl" marginX="auto" paddingX={{ base: '5', md: '8' }} paddingY="10">
          <Heading as="h2" fontSize="3xl" fontWeight="bold" letterSpacing="-0.03em">
            Search
          </Heading>
          <SearchView {...search} opened={documents.opened} open={documents.open} />
        </Stack>
      </Box>
      {reading && (
        <Box
          flex={{ md: '1' }}
          minWidth="0"
          borderStartWidth={{ md: '1px' }}
          borderTopWidth={{ base: '1px', md: '0' }}
          borderColor="whiteAlpha.100"
          bg="blackAlpha.400"
        >
          <DocumentView {...documents} />
        </Box>
      )}
    </Flex>
  )
}
