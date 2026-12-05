import { Link, type LinkProps } from '@chakra-ui/react'
import type { MouseEvent } from 'react'

// A link to another place in the app: a plain click calls `onFollow` instead of loading the page again; a click that
// asks for a new tab or window (a modifier key, or not the main button) is left to the browser.
export function InAppLink({ onFollow, ...link }: LinkProps & { href: string; onFollow: () => void }) {
  const follow = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    onFollow()
  }
  return <Link {...link} onClick={follow} />
}
