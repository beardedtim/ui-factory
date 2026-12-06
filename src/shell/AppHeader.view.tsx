import { Heading, HStack } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { AtlasMark } from './Atlas.view'

// The bar across the top of every page: Atlas's mark and name, then `children`, such as the nav. It stays in view as
// the page scrolls, the page showing faintly through it.
export function AppHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <HStack
      as="header"
      gap="8"
      position="sticky"
      top="0"
      zIndex="sticky"
      height="16"
      flexShrink="0"
      paddingX="6"
      bg="rgba(7, 7, 11, 0.72)"
      backdropFilter="saturate(180%) blur(16px)"
      borderBottomWidth="1px"
      borderColor="whiteAlpha.100"
    >
      <HStack gap="2.5">
        <AtlasMark size="7" />
        <Heading as="h1" fontSize="lg" fontWeight="semibold" letterSpacing="-0.02em">
          {title}
        </Heading>
      </HStack>
      {children}
    </HStack>
  )
}
