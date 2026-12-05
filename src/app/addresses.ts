import type { Addresses } from '../core/addresses'
import type { FileRoutesByTo } from './routeTree.gen'

// Where each page is: the one place that says so. The routes in ./routes answer at these addresses, so moving a page
// means changing its address here and renaming its route file; the types and addresses.test.ts catch one without the
// other.
const home = '/' satisfies keyof FileRoutesByTo
const search = '/search' satisfies keyof FileRoutesByTo
// The Assistant's route is '/assistant/{-$id}': a new Conversation, or the one with that id.
const assistant = '/assistant'

export const addresses: Addresses = {
  home,
  features: { search, assistant },
  conversation: (conversationId) => (conversationId ? `${assistant}/${encodeURIComponent(conversationId)}` : assistant),
}
