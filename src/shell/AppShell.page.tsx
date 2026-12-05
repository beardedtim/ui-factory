import { Flex } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { AppHeader } from './AppHeader.view'
import { NavLinks } from './NavLinks.view'
import { useFeatureLinks } from './useFeatureLinks.session'

// What every page sits in: the header, with a nav link to each feature this user may use, above the page itself.
export function AppShell({ children }: { children?: ReactNode }) {
  const links = useFeatureLinks()
  return (
    // At least the window's height, so a page can fill what the header leaves.
    <Flex direction="column" minHeight="100dvh">
      <AppHeader title="UI Factory">
        <NavLinks links={links} />
      </AppHeader>
      {children}
    </Flex>
  )
}
