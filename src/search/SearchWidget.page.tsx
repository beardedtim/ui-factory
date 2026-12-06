import type { Widget, WorkspaceEdit } from '../assistant/assistant.logic'
import { SearchView } from './SearchView.view'
import { useSearchWidget } from './useSearchWidget.session'

// Search as a Widget in the Assistant's Workspace: the same View on the same Session as the Search page, starting from
// the `state` the Widget was sent with, every search the user's Edit. What the Search Widget's declaration
// (searchWidget.logic.ts) is handed to the Assistant with.
export function SearchWidget(widget: { state: Widget; edit: (edit: WorkspaceEdit) => Promise<Widget> }) {
  return <SearchView {...useSearchWidget(widget)} />
}
