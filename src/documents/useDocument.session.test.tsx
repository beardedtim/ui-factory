// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Document } from './document.logic'
import { fakeReadDocument } from './fakeReadDocument.logic'
import type { ReadDocument } from './readDocument.logic'
import { documentQueryOptions, DocumentsOutside, useDocument, useDocumentWidget } from './useDocument.session'

const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: { format: 'markdown', text: '# What happened' },
}
const leavePolicy: Document = {
  id: '1',
  title: 'Annual Leave Policy',
  type: 'Policy',
  summary: 'Everyone gets 25 days.',
  body: { format: 'markdown', text: 'Annual leave is **25 days**.' },
}

type Session = {
  read: ReadDocument
  documentId?: string
  onDocumentChange?: (id: string | undefined) => void
}

function renderSession({ read, ...options }: Session, queryClient = new QueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <DocumentsOutside readDocument={read}>{children}</DocumentsOutside>
    </QueryClientProvider>
  )
  return renderHook(() => useDocument(options), { wrapper }).result
}

describe('useDocument', () => {
  it('has no document open to begin with, and reads none', () => {
    const read = vi.fn(fakeReadDocument({ documents: [outage] }))

    const session = renderSession({ read })

    expect(session.current.state).toEqual({ kind: 'closed' })
    expect(read).not.toHaveBeenCalled()
  })

  it('shows the document it is opened on, and tells the host its id', async () => {
    const onDocumentChange = vi.fn()
    const session = renderSession({ read: fakeReadDocument({ documents: [outage] }), onDocumentChange })

    act(() => session.current.open('9'))

    expect(session.current.state).toEqual({ kind: 'loading', id: '9' })
    await vi.waitFor(() => expect(session.current.state).toEqual({ kind: 'shown', id: '9', document: outage }))
    expect(onDocumentChange).toHaveBeenCalledWith('9')
  })

  it('gives the id of the open document while it loads, and none once closed', () => {
    const session = renderSession({ read: fakeReadDocument({ slow: '9' }) })

    act(() => session.current.open('9'))
    expect(session.current.opened).toBe('9')

    act(() => session.current.close())
    expect(session.current.opened).toBeUndefined()
  })

  it('shows the document it starts from', async () => {
    const session = renderSession({ read: fakeReadDocument({ documents: [outage] }), documentId: '9' })

    await vi.waitFor(() => expect(session.current.state).toEqual({ kind: 'shown', id: '9', document: outage }))
  })

  it('starts from a document the host preloaded, as a server-rendered page does, without loading', async () => {
    const queryClient = new QueryClient()
    await queryClient.prefetchQuery(documentQueryOptions(fakeReadDocument({ documents: [outage] }), '9'))

    const session = renderSession({ read: fakeReadDocument({ slow: '9' }), documentId: '9' }, queryClient)

    expect(session.current.state).toEqual({ kind: 'shown', id: '9', document: outage })
  })

  it('shows another document in place of the open one', async () => {
    const onDocumentChange = vi.fn()
    const read = fakeReadDocument({ documents: [outage, leavePolicy] })
    const session = renderSession({ read, documentId: '9', onDocumentChange })
    await vi.waitFor(() => expect(session.current.state.kind).toBe('shown'))

    act(() => session.current.open('1'))

    expect(session.current.state).toEqual({ kind: 'loading', id: '1' })
    await vi.waitFor(() => expect(session.current.state).toEqual({ kind: 'shown', id: '1', document: leavePolicy }))
    expect(onDocumentChange).toHaveBeenLastCalledWith('1')
  })

  it('closes the open document, and tells the host none is open', async () => {
    const onDocumentChange = vi.fn()
    const session = renderSession({ read: fakeReadDocument({ documents: [outage] }), documentId: '9', onDocumentChange })
    await vi.waitFor(() => expect(session.current.state.kind).toBe('shown'))

    act(() => session.current.close())

    expect(session.current.state).toEqual({ kind: 'closed' })
    expect(onDocumentChange).toHaveBeenLastCalledWith(undefined)
  })

  it("says a document doesn't exist when no document has its id", async () => {
    const session = renderSession({ read: fakeReadDocument({ documents: [outage] }), documentId: '99' })

    await vi.waitFor(() => expect(session.current.state).toEqual({ kind: 'missing', id: '99' }))
  })

  it("says a document couldn't be loaded, and Try again loads it once loading works again", async () => {
    const read = vi.fn(fakeReadDocument({ documents: [outage] }))
    read.mockRejectedValueOnce(new Error('Reading the document failed'))
    const session = renderSession({ read })

    act(() => session.current.open('9'))
    await vi.waitFor(() => expect(session.current.state).toEqual({ kind: 'failed', id: '9' }))

    act(() => session.current.retry())

    await vi.waitFor(() => expect(session.current.state).toEqual({ kind: 'shown', id: '9', document: outage }))
  })
})

describe('useDocumentWidget', () => {
  it('shows the document the Document Widget was sent with, by its reference', async () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient()}>
        <DocumentsOutside readDocument={fakeReadDocument({ documents: [outage] })}>{children}</DocumentsOutside>
      </QueryClientProvider>
    )
    const state = { widget: 'document', document: { id: '9', title: outage.title, type: outage.type, summary: outage.summary } }

    const session = renderHook(() => useDocumentWidget({ state }), { wrapper }).result

    await vi.waitFor(() => expect(session.current.state).toEqual({ kind: 'shown', id: '9', document: outage }))
  })
})
