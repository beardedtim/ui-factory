import { Stack } from '@chakra-ui/react'
import type { Widget } from '../assistant/assistant.logic'
import { DocumentContent } from './DocumentView.view'
import { useDocumentWidget } from './useDocument.session'

// The Document Widget in the Assistant's Workspace: the document the assistant opened, drawn as on /search, with no
// close or back button, as the user can't leave it but by asking for something else. What the Document Widget's
// declaration (documentWidget.logic.ts) is handed to the Assistant with.
export function DocumentWidget(widget: { state: Widget }) {
  const document = useDocumentWidget(widget)
  return (
    <Stack as="aside" aria-label="Document">
      <DocumentContent {...document} />
    </Stack>
  )
}
