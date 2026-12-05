import { Input } from '@chakra-ui/react'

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
