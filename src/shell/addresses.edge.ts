import type { Addresses } from './addresses.logic'
import type { FileRoutesByTo } from './routeTree.gen.edge'

// Where each page is: the one place that says so. The routes (routes.edge.ts) answer at these addresses, so moving a
// page means changing its address here and its route there; the types and addresses.edge.test.ts catch one without
// the other.
const home = '/' satisfies keyof FileRoutesByTo
const search = '/search' satisfies keyof FileRoutesByTo
// The Assistant's route is '/assistant/{-$id}': a new Conversation, or the one with that id.
const assistant = '/assistant'

export const addresses: Addresses = {
  home,
  features: { search, assistant },
  conversation: (conversationId) => (conversationId ? `${assistant}/${encodeURIComponent(conversationId)}` : assistant),
}
