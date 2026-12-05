import { Container } from '@chakra-ui/react'
import { AvailableFeaturesCards } from '../widgets/AvailableFeaturesCards'

export function HomePage() {
  return (
    <Container as="main" paddingY="6">
      <AvailableFeaturesCards />
    </Container>
  )
}
