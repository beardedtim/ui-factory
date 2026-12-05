import { Input } from '@chakra-ui/react'

// The search box, showing the Query, and saying what the user types.
export function SearchBox({ defaultValue, onChange }: { defaultValue: string; onChange: (query: string) => void }) {
  return (
    <Input
      type="search"
      aria-label="Search"
      placeholder="Search"
      defaultValue={defaultValue}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}
