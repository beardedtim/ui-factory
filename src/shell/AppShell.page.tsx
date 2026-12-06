import type { ReactNode } from 'react'
import { AppHeader } from './AppHeader.view'
import { AtlasSurface } from './Atlas.view'
import { NavLinks } from './NavLinks.view'
import { useFeatureLinks } from './useFeatureLinks.session'

// What every page sits in: the header, with a nav link to each feature this user may use, above the page itself. It is
// exactly the window's height, as an app is: the page fills what the header leaves, and scrolls inside itself.
export function AppShell({ children }: { children?: ReactNode }) {
  const links = useFeatureLinks()
  return (
    <AtlasSurface display="flex" flexDirection="column" height="100dvh" overflow="hidden">
      <AppHeader title="Atlas">
        <NavLinks links={links} />
      </AppHeader>
      {children}
    </AtlasSurface>
  )
}
