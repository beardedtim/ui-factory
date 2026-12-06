import type { ServedWidget } from '../assistant/widget.logic'
import type { DocumentNeeds } from '../documents/documentAnswer.logic'
import { servedDocumentWidget } from '../documents/documentWidget.logic'
import type { SearchNeeds } from '../search/searchAnswer.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'
import { foundDocuments } from './foundDocuments.logic'
import type { Manifest } from './manifest.logic'

// The Widgets the app's own Assistant API serves a user whose Manifest lists these features, each by its declaration,
// searching and reading documents as the app gives it, with the Dev switches of the request being answered. This is
// where the Manifest decides what the assistant may do:
// - Search, always, as the assistant searches out of sight for everyone; it shows Search in the Workspace only if the
//   Manifest lists Search, which turns on the user's own Search.
// - Document, always: Documents is core. It opens only the documents the app's one rule says the assistant has found
//   in the Conversation (foundDocuments.logic.ts).
export const servedWidgets = (features: Manifest, needs: SearchNeeds & DocumentNeeds): ServedWidget[] => [
  servedSearchWidget(needs, { shows: features.includes('search') }),
  servedDocumentWidget({ ...needs, found: foundDocuments }),
]
