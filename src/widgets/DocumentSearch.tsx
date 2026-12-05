import { Button, HStack, Stack, Text } from '@chakra-ui/react'
import { SearchBox } from '../components/SearchBox'
import { SearchResults } from '../components/SearchResults'
import { useSearch } from '../hooks/useSearch'

// A search box that searches the documents as the user types, and the documents that match, or what to do instead.
export function DocumentSearch() {
  const { result, failed, search, retry } = useSearch()
  return (
    <Stack gap="4">
      <SearchBox defaultValue={result.query} onChange={search} />
      {failed ? (
        <HStack gap="4">
          <Text>Search failed, try again</Text>
          <Button onClick={retry}>Retry</Button>
        </HStack>
      ) : !result.query ? (
        <Text>Search the documents</Text>
      ) : result.documents.length === 0 ? (
        <Text>No results for &quot;{result.query}&quot;</Text>
      ) : (
        <SearchResults documents={result.documents} />
      )}
    </Stack>
  )
}
