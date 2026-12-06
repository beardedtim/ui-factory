import { Button, HStack, Stack, Text } from '@chakra-ui/react'
import type { SearchScreen, SearchState } from './search.logic'
import { SearchBox } from './SearchBox.view'
import { SearchResults } from './SearchResults.view'

// The Search Screen: the search box with its Query, then the prompt, results, no results, or that the search failed,
// with Retry. Given `open`, each result opens its document, and the result of the `opened` document is highlighted.
export function SearchView({
  state,
  search,
  retry,
  opened,
  open,
}: SearchScreen & { opened?: string; open?: (id: string) => void }) {
  return (
    <Stack gap="4">
      <SearchBox defaultValue={state.query} onChange={search} />
      {/* Always there, so screen readers announce its text when a search starts. */}
      <Text role="status">{state.kind === 'searching' ? 'Searching…' : ''}</Text>
      <Shows state={state} retry={retry} opened={opened} open={open} />
    </Stack>
  )
}

function Shows({
  state,
  retry,
  opened,
  open,
}: {
  state: SearchState
  retry: () => void
  opened?: string
  open?: (id: string) => void
}) {
  switch (state.kind) {
    case 'prompt':
      return <Text>Search the documents</Text>
    case 'searching':
      return null
    case 'results':
      return <SearchResults documents={state.documents} opened={opened} open={open} />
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
