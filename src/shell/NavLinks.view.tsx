import { HStack, Link } from '@chakra-ui/react'
import { FeatureIcon } from './FeatureIcon.view'

// A pill for each feature, with its icon.
export function NavLinks({ links }: { links: { title: string; href: string }[] }) {
  return (
    <HStack
      as="nav"
      gap="1"
      padding="1"
      rounded="full"
      bg="whiteAlpha.50"
      borderWidth="1px"
      borderColor="whiteAlpha.100"
    >
      {links.map(({ title, href }) => (
        <Link
          key={href}
          href={href}
          display="inline-flex"
          alignItems="center"
          gap="2"
          paddingX="3.5"
          paddingY="1.5"
          rounded="full"
          fontSize="sm"
          fontWeight="medium"
          color="fg.muted"
          textDecoration="none"
          transition="all 0.15s"
          _hover={{ color: 'fg', bg: 'whiteAlpha.100', textDecoration: 'none' }}
          _focusVisible={{
            outline: '2px solid',
            outlineColor: 'purple.400',
            outlineOffset: '2px',
          }}
        >
          <FeatureIcon title={title} size="4" />
          {title}
        </Link>
      ))}
    </HStack>
  )
}
