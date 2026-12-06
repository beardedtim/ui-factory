import { Box, type BoxProps } from '@chakra-ui/react'

// Atlas's one accent: violet into cyan, for what the user does and what is theirs.
export const accentGradient = {
  bgGradient: 'to-r',
  gradientFrom: 'purple.500',
  gradientTo: 'cyan.400',
} as const

// The same accent, for text.
export const accentText = {
  bgGradient: 'to-r',
  gradientFrom: 'purple.400',
  gradientTo: 'cyan.300',
  bgClip: 'text',
} as const

// A panel on the dark canvas: a faint glass sheet with a hairline edge.
export const glass = {
  bg: 'whiteAlpha.50',
  borderWidth: '1px',
  borderColor: 'whiteAlpha.100',
  backdropFilter: 'blur(12px)',
} as const

// What a whole screen of Atlas is drawn on: the dark canvas with a faint violet glow at its top.
export function AtlasSurface(box: BoxProps) {
  return (
    <Box
      bg="#07070b"
      backgroundImage="radial-gradient(ellipse 80% 50% at 50% -10%, rgba(139, 92, 246, 0.22), transparent), radial-gradient(ellipse 50% 40% at 100% 0%, rgba(34, 211, 238, 0.08), transparent)"
      {...box}
    />
  )
}

// Atlas's mark: a faceted diamond in the accent.
export function AtlasMark({ size = 7 }: { size?: number | string }) {
  return (
    <Box as="span" display="inline-flex" width={size} height={size} flexShrink="0" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="100%" height="100%">
        <defs>
          <linearGradient id="atlas-mark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#a855f7" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <path d="M16 2 30 16 16 30 2 16Z" fill="url(#atlas-mark)" />
        <path d="M16 2 23 16 16 30 9 16Z" fill="#fff" opacity="0.25" />
      </svg>
    </Box>
  )
}
