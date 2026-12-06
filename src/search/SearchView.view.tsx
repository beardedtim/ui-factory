import { Button, HStack, Spinner, Stack, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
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
  const searching = state.kind === 'searching'
  return (
    <Stack gap="4">
      <SearchBox defaultValue={state.query} onChange={search} />
      <HStack gap="2" minHeight="5" color="fg.muted" fontSize="sm">
        {searching && <Spinner size="xs" color="purple.300" aria-hidden="true" />}
        {/* Always there, so screen readers announce its text when a search starts. */}
        <Text role="status">{searching ? 'Searching…' : ''}</Text>
        {state.kind === 'results' && (
          <Text aria-hidden="true">
            {state.documents.length} {state.documents.length === 1 ? 'document' : 'documents'}
          </Text>
        )}
      </HStack>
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
      return <Quiet>Search the documents</Quiet>
    case 'searching':
      return null
    case 'results':
      return <SearchResults documents={state.documents} opened={opened} open={open} />
    case 'no results':
      return <Quiet>No results for &quot;{state.query}&quot;</Quiet>
    case 'failed':
      return (
        <HStack
          gap="4"
          justify="space-between"
          paddingX="5"
          paddingY="4"
          rounded="xl"
          borderWidth="1px"
          borderColor="red.500/40"
          bg="red.500/10"
        >
          <Text color="red.200">Search failed, try again</Text>
          <Button size="sm" variant="outline" colorPalette="red" rounded="full" onClick={retry}>
            Retry
          </Button>
        </HStack>
      )
  }
}

// A quiet line where results would be.
function Quiet({ children }: { children: ReactNode }) {
  return (
    <Text
      color="fg.subtle"
      textAlign="center"
      paddingY="10"
      borderWidth="1px"
      borderStyle="dashed"
      borderColor="whiteAlpha.100"
      rounded="xl"
    >
      {children}
    </Text>
  )
}
