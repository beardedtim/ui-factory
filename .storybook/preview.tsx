import { ChakraProvider } from '@chakra-ui/react'
import type { Preview } from '@storybook/react-vite'
import { atlasSystem } from '../src/shell/atlasSystem.edge'
import { fakeAssistant, withOutside } from './withOutside'

// Stories are drawn dark, as the app is.
document.documentElement.classList.add('dark')

const preview: Preview = {
  loaders: [fakeAssistant],
  decorators: [
    withOutside,
    (Story) => (
      <ChakraProvider value={atlasSystem}>
        <Story />
      </ChakraProvider>
    ),
  ],
}

export default preview
