import { Box } from '@chakra-ui/react'
import type { ReactNode } from 'react'

// The icon of a feature, by its title: a magnifier for Search, a spark for the Assistant, a dot for any other.
export function FeatureIcon({ title, size = 5 }: { title: string; size?: number | string }) {
  return (
    <Box as="span" display="inline-flex" width={size} height={size} flexShrink="0" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="100%"
        height="100%"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {paths[title] ?? <circle cx="12" cy="12" r="4" />}
      </svg>
    </Box>
  )
}

const paths: Record<string, ReactNode> = {
  Search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  Assistant: (
    <>
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      <path d="M12 7.5 13.6 10.4 16.5 12 13.6 13.6 12 16.5 10.4 13.6 7.5 12 10.4 10.4Z" fill="currentColor" />
    </>
  ),
}
