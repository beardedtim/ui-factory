import { Button, HStack, Stack, Text } from '@chakra-ui/react'
import type { SearchState } from '../core/search'
import { SearchBox } from '../components/SearchBox'
import { SearchResults } from '../components/SearchResults'
import { useSearch } from '../hooks/useSearch'

// A search box that searches the documents as the user types, and the Search state of its Search session.
export function DocumentSearch() {
  const { state, search, retry } = useSearch()
  return (
    <Stack gap="4">
      <SearchBox defaultValue={state.query} onChange={search} />
      {/* Always there, so screen readers announce its text when a search starts. */}
      <Text role="status">{state.kind === 'searching' ? 'Searching…' : ''}</Text>
      <Shows state={state} retry={retry} />
    </Stack>
  )
}

function Shows({ state, retry }: { state: SearchState; retry: () => void }) {
  switch (state.kind) {
    case 'prompt':
      return <Text>Search the documents</Text>
    case 'searching':
      return null
    case 'results':
      return <SearchResults documents={state.documents} />
    case 'no results':
      return <Text>No results for &quot;{state.query}&quot;</Text>
    case 'failed':
      return (
        <HStack gap="4">
          <Text>Search failed, try again</Text>
          <Button onClick={retry}>Retry</Button>
        </HStack>
      )
  }
}
