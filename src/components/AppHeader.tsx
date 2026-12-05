import { Heading, HStack } from '@chakra-ui/react'
import type { ReactNode } from 'react'

export function AppHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <HStack as="header" gap="8" borderBottomWidth="1px" paddingX="6" paddingY="4">
      <Heading as="h1" size="lg">
        {title}
      </Heading>
      {children}
    </HStack>
  )
}
