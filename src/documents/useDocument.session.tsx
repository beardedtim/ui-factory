import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, use, useState, type ReactNode } from 'react'
import type { Widget } from '../assistant/assistant.logic'
import { documentState, openDocumentId, type DocumentScreen } from './document.logic'
import type { DocumentWidgetState } from './documentWidget.logic'
import type { ReadDocument } from './readDocument.logic'

const ReadDocumentContext = createContext<ReadDocument | undefined>(undefined)

// What every Documents session below it reads documents with: the app's in the app, a Fake in stories and tests.
export function DocumentsOutside({ readDocument, children }: { readDocument: ReadDocument; children: ReactNode }) {
  return <ReadDocumentContext value={readDocument}>{children}</ReadDocumentContext>
}

// The cached document with an id. A host preloads it with the same options (e.g. a route's loader), so the session
// starts from it. A failure shows at once and stays, also after hydration, until Try again.
export const documentQueryOptions = (read: ReadDocument, id: string) =>
  queryOptions({
    queryKey: ['document', id],
    queryFn: () => read(id),
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
  })

// One Documents session: the document open in it, starting from `documentId`, and the live Document Screen. It never
// touches the URL; a page that wants to mirror the open document passes `onDocumentChange`.
export function useDocument({
  documentId,
  onDocumentChange,
}: { documentId?: string; onDocumentChange?: (id: string | undefined) => void } = {}): DocumentScreen {
  const [id, setId] = useState(documentId)
  const change = (next: string | undefined) => {
    setId(next)
    onDocumentChange?.(next)
  }
  return { ...useDocumentById(id), open: change, close: () => change(undefined) }
}

// The document with this id, read as every Documents session reads it, for a session that holds which document is open
// elsewhere, as Search as a Widget does in the Assistant API: its Document state, and Try again.
export function useDocumentById(id: string | undefined): Pick<DocumentScreen, 'state' | 'opened' | 'retry'> {
  const readDocument = use(ReadDocumentContext)
  if (!readDocument) throw new Error('useDocument needs a DocumentsOutside above it')
  const options = documentQueryOptions(readDocument, id ?? '')
  const { data, isError } = useQuery({ ...options, enabled: id !== undefined })
  const queryClient = useQueryClient()
  const state = documentState(id, { result: data, failed: isError })
  return {
    state,
    opened: openDocumentId(state),
    // Forgets the failure, so it is loading until the document arrives.
    retry: () => void queryClient.resetQueries({ queryKey: options.queryKey }),
  }
}

// The Documents session of the Document Widget in the Assistant's Workspace: the document the `state` the Widget was
// sent with refers to, read as every Documents session reads it, and Try again. Which document is open is the
// Assistant API's to say; the user has no way to close it or open another here.
export function useDocumentWidget({ state }: { state: Widget }): Pick<DocumentScreen, 'state' | 'retry'> {
  return useDocumentById((state as Partial<DocumentWidgetState>).document?.id)
}
