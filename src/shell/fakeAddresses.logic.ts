import type { Addresses } from './addresses.logic'

// Fake Addresses, for stories and tests: ones the app does not use, so a story shows that a link goes wherever it is
// told to.
export const fakeAddresses: Addresses = {
  home: '/start',
  features: { search: '/find', assistant: '/ask' },
  conversation: (conversationId) => (conversationId ? `/ask/${encodeURIComponent(conversationId)}` : '/ask'),
}
