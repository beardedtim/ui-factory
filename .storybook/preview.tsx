import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import type { Preview } from '@storybook/react-vite'
import { fakeAssistant, withOutside } from './withOutside'

const preview: Preview = {
  loaders: [fakeAssistant],
  decorators: [
    withOutside,
    (Story) => (
      <ChakraProvider value={defaultSystem}>
        <Story />
      </ChakraProvider>
    ),
  ],
}

export default preview
