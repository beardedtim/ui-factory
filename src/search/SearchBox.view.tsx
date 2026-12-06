import { Input, InputGroup } from '@chakra-ui/react'
import { FeatureIcon } from '../shell/FeatureIcon.view'

// The search box, showing the Query, and saying what the user types. Large, with a magnifier, and glowing while the
// user types in it.
export function SearchBox({ defaultValue, onChange }: { defaultValue: string; onChange: (query: string) => void }) {
  return (
    <InputGroup
      startElement={<FeatureIcon title="Search" size="5" />}
      startElementProps={{ color: 'fg.muted', paddingStart: '5' }}
    >
      <Input
        type="search"
        aria-label="Search"
        placeholder="Search policies, reports, anything…"
        defaultValue={defaultValue}
        onChange={(event) => onChange(event.target.value)}
        size="xl"
        height="14"
        paddingStart="14"
        fontSize="md"
        rounded="xl"
        bg="whiteAlpha.50"
        borderColor="whiteAlpha.200"
        transition="all 0.2s"
        _placeholder={{ color: 'fg.subtle' }}
        _hover={{ borderColor: 'whiteAlpha.300' }}
        _focusVisible={{
          borderColor: 'purple.400',
          outline: 'none',
          bg: 'whiteAlpha.100',
          boxShadow: '0 0 0 4px rgba(139, 92, 246, 0.25), 0 12px 40px -12px rgba(139, 92, 246, 0.6)',
        }}
      />
    </InputGroup>
  )
}
