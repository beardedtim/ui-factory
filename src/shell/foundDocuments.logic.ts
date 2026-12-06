import { documentSeenOpen, type FoundIn } from '../documents/documentWidget.logic'
import { documentsSeenInSearch } from '../search/searchWidget.logic'

// The one rule of which documents the assistant has found in a Conversation, and so may open: every document it has
// seen there, whoever searched or opened it. A search's results count, the user's as much as the assistant's, whether
// the Workspace showed them, the assistant looked them up out of sight, or it proposed the search; and so does a
// document open in Search or as its own Widget. The app hands it to Documents in the server's wiring; changing what
// counts as found is changing this.
export const foundDocuments: FoundIn = (seen) =>
  seen.flatMap((state) => [...documentsSeenInSearch(state), ...documentSeenOpen(state)])
