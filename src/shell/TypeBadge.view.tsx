import { Badge } from '@chakra-ui/react'

// A document's type, as a small tag.
export function TypeBadge({ type }: { type: string }) {
  return (
    <Badge
      flexShrink="0"
      alignSelf="start"
      variant="outline"
      colorPalette="purple"
      rounded="full"
      paddingX="2.5"
      fontSize="2xs"
      fontWeight="semibold"
      letterSpacing="0.06em"
      textTransform="uppercase"
    >
      {type}
    </Badge>
  )
}
