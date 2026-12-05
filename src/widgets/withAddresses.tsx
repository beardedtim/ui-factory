import type { Decorator } from '@storybook/react-vite'
import type { Addresses } from '../core/addresses'
import { AddressesProvider } from '../hooks/useAddresses'

// Addresses the app does not use, so a story shows that a widget links wherever it is told to.
const storyAddresses: Addresses = {
  home: '/start',
  features: { search: '/find', assistant: '/ask' },
  conversation: (conversationId) => (conversationId ? `/ask/${encodeURIComponent(conversationId)}` : '/ask'),
}

// Storybook decorator: renders a widget story as if the app had handed it these Addresses.
export const withAddresses: Decorator = (Story) => (
  <AddressesProvider addresses={storyAddresses}>
    <Story />
  </AddressesProvider>
)
