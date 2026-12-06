import { Button, Stack } from '@chakra-ui/react'
import type { Widget, WorkspaceEdit } from '../assistant/assistant.logic'
import { DocumentContent } from '../documents/DocumentView.view'
import { SearchView } from './SearchView.view'
import { useSearchWidget, useSearchWidgetDocument } from './useSearchWidget.session'

// Search as a Widget in the Assistant's Workspace: the same Views on the same Sessions as the Search page, starting
// from the `state` the Widget was sent with, every search and every document opened the user's Edit. A result opens
// its document in place of the results, with "Back to results". What the Search Widget's declaration
// (searchWidget.logic.ts) is handed to the Assistant with.
export function SearchWidget(widget: { state: Widget; edit: (edit: WorkspaceEdit) => Promise<Widget> }) {
  const search = useSearchWidget(widget)
  const document = useSearchWidgetDocument(widget)
  if (document.opened === undefined) return <SearchView {...search} open={document.open} />
  return (
    <Stack as="aside" aria-label="Document" gap="4">
      <Button variant="ghost" size="sm" alignSelf="start" onClick={document.close}>
        <span aria-hidden="true">←</span>
        Back to results
      </Button>
      <DocumentContent {...document} />
    </Stack>
  )
}
