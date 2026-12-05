import { Button, HStack, Stack, Text } from '@chakra-ui/react'
import type { SearchState } from '../core/search'
import { SearchBox } from './SearchBox'
import { SearchResults } from './SearchResults'

// A Search state: the search box with its Query, then the prompt, results, no results, or that the search failed,
// with Retry. Without `onSearch` the user cannot change the Query, so the box is read-only.
export function SearchView({
  state,
  onSearch,
  onRetry,
}: {
  state: SearchState
  onSearch?: (query: string) => void
  onRetry?: () => void
}) {
  return (
    <Stack gap="4">
      <SearchBox defaultValue={state.query} onChange={onSearch} />
      {/* Always there, so screen readers announce its text when a search starts. */}
      <Text role="status">{state.kind === 'searching' ? 'Searching…' : ''}</Text>
      <Shows state={state} onRetry={onRetry} />
    </Stack>
  )
}

function Shows({ state, onRetry }: { state: SearchState; onRetry?: () => void }) {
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
          {onRetry && <Button onClick={onRetry}>Retry</Button>}
        </HStack>
      )
  }
}
