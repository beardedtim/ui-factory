import { Container, Heading, Stack } from '@chakra-ui/react'
import { SearchView } from './SearchView.view'
import { useSearch } from './useSearch.session'

// The Search page: one Search session, starting from `query`, which tells `onQueryChange` each new Query.
export function SearchPage(options: { query?: string; onQueryChange?: (query: string) => void }) {
  const screen = useSearch(options)
  return (
    <Container as="main" paddingY="6">
      <Stack gap="4">
        <Heading as="h2">Search</Heading>
        <SearchView {...screen} />
      </Stack>
    </Container>
  )
}
