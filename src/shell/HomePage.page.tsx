import { Container } from '@chakra-ui/react'
import { FeatureCards } from './FeatureCards.view'
import { useFeatureLinks } from './useFeatureLinks.session'

// The home page: a card for each feature this user may use.
export function HomePage() {
  const links = useFeatureLinks()
  return (
    <Container as="main" paddingY="6">
      <FeatureCards links={links} />
    </Container>
  )
}
