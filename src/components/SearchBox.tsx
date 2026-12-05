import { Input } from '@chakra-ui/react'

// The search box, showing the Query. Without `onChange` the user cannot change it, so it is read-only.
export function SearchBox({ defaultValue, onChange }: { defaultValue: string; onChange?: (query: string) => void }) {
  return (
    <Input
      type="search"
      aria-label="Search"
      placeholder="Search"
      defaultValue={defaultValue}
      readOnly={!onChange}
      onChange={(event) => onChange?.(event.target.value)}
    />
  )
}
