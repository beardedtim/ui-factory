import { SearchView } from '../components/SearchView'
import { useSearch } from '../hooks/useSearch'

// A search box that searches the documents as the user types, and the Search state of its Search session.
export function DocumentSearch() {
  const { state, search, retry } = useSearch()
  return <SearchView state={state} onSearch={search} onRetry={retry} />
}
