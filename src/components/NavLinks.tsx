import { HStack, Link } from '@chakra-ui/react'

export function NavLinks({ links }: { links: { title: string; href: string }[] }) {
  return (
    <HStack as="nav" gap="4">
      {links.map(({ title, href }) => (
        <Link key={href} href={href}>
          {title}
        </Link>
      ))}
    </HStack>
  )
}
