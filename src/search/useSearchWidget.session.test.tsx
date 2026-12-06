// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, waitFor } from '@testing-library/react'
import { Fragment, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { AssistantApi, Widget, WorkspaceEdit } from '../assistant/assistant.logic'
import { fakeAssistantApi } from '../assistant/fakeAssistantApi.logic'
import { AssistantOutside, useAssistant, useShownWidget, type WidgetProps } from '../assistant/useAssistant.session'
import { referenceTo, type Document, type DocumentScreen } from '../documents/document.logic'
import { fakeReadDocument } from '../documents/fakeReadDocument.logic'
import { DocumentsOutside } from '../documents/useDocument.session'
import { searchWidget } from './searchWidget.logic'
import { useSearchWidgetDocument } from './useSearchWidget.session'

const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: { format: 'markdown', text: '# What happened' },
}

// Search for "report" as the Assistant API sent it, with the outage report among its results; and the same search
// with the outage report open, as the API answers opening it.
const report: Widget = {
  widget: 'search',
  query: 'report',
  results: [{ id: '9', title: outage.title, type: 'Report', snippet: 'Down for two hours.' }],
}
const readingTheOutage: Widget = { ...report, document: referenceTo(outage) }

// The Assistant API's answers to the user's Edits, each sent only when the test says: `answer` answers the earliest
// Edit not yet answered with this state, once it is sent, and `fail` fails it.
function lateEdits() {
  type Waiting = { resolve: (widget: Widget) => void; reject: (error: Error) => void }
  const waiting: Waiting[] = []
  const edit = () => new Promise<Widget>((resolve, reject) => waiting.push({ resolve, reject }))
  const sent = () => vi.waitFor(() => waiting.shift() ?? Promise.reject(new Error('No Edit was sent')))
  return {
    edit,
    answer: (widget: Widget) => act(async () => (await sent()).resolve(widget)),
    fail: () => act(async () => (await sent()).reject(new Error('The Assistant API failed'))),
  }
}

// Lets whatever does not wait on the Assistant API happen, such as reading a document.
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

// The reader of the documents in these tests, and a fresh cache for each.
function Outside({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <DocumentsOutside readDocument={fakeReadDocument({ documents: [outage] })}>{children}</DocumentsOutside>
    </QueryClientProvider>
  )
}

// The Documents session of Search as a Widget sent `state`, its Edits answered by `edit`.
const renderSession = (state: Widget, edit: (edit: WorkspaceEdit) => Promise<Widget>) =>
  renderHook(() => useSearchWidgetDocument({ state, edit }), { wrapper: Outside }).result

describe('useSearchWidgetDocument', () => {
  it('opening a result: the document is loading until the Assistant API answers, then shows', async () => {
    const api = lateEdits()
    const session = renderSession(report, api.edit)

    act(() => session.current.open('9'))
    await settled()

    expect(session.current.state).toEqual({ kind: 'loading', id: '9' })
    await api.answer(readingTheOutage)
    await waitFor(() => expect(session.current.state).toEqual({ kind: 'shown', id: '9', document: outage }))
  })

  it("opening fails: the document couldn't be loaded, and Try again opens it once the Assistant API answers", async () => {
    const api = lateEdits()
    const session = renderSession(report, api.edit)

    act(() => session.current.open('9'))
    await api.fail()

    await waitFor(() => expect(session.current.state).toEqual({ kind: 'failed', id: '9' }))
    act(() => session.current.retry())
    await waitFor(() => expect(session.current.state).toEqual({ kind: 'loading', id: '9' }))
    await api.answer(readingTheOutage)
    await waitFor(() => expect(session.current.state).toEqual({ kind: 'shown', id: '9', document: outage }))
  })

  it('back to results: the document stays until the Assistant API answers, then the results show', async () => {
    const api = lateEdits()
    const session = renderSession(readingTheOutage, api.edit)
    await waitFor(() => expect(session.current.state.kind).toBe('shown'))

    act(() => session.current.close())
    await settled()

    expect(session.current.state.kind).toBe('shown')
    await api.answer(report)
    await waitFor(() => expect(session.current.state).toEqual({ kind: 'closed' }))
  })

  it('starts from the document open in the state the Widget was sent with, as when reopening a Conversation', async () => {
    const edit = vi.fn(lateEdits().edit)
    const session = renderSession(readingTheOutage, edit)

    await waitFor(() => expect(session.current.state).toEqual({ kind: 'shown', id: '9', document: outage }))
    expect(edit).not.toHaveBeenCalled()
  })
})

// An Assistant session talking to `assistantApi`, with Search as its one Widget, drawn afresh each time it is sent, as
// on the Assistant page: its `ask`, and the Document Screen of the Search Widget once the assistant opened it.
function renderAssistant(assistantApi: AssistantApi) {
  const seen: { ask?: (question: string) => void; document?: DocumentScreen } = {}
  const see = (screens: typeof seen) => Object.assign(seen, screens)
  const Reading = (widget: WidgetProps) => {
    see({ document: useSearchWidgetDocument(widget) })
    return null
  }
  const Assistant = () => {
    const { workspace, ask } = useAssistant()
    see({ ask })
    const show = useShownWidget(workspace?.state.widget)
    return workspace && show ? <Fragment key={workspace.sent}>{show(workspace)}</Fragment> : null
  }
  render(
    <Outside>
      <AssistantOutside assistantApi={assistantApi} widgets={[{ ...searchWidget, show: (widget) => <Reading {...widget} /> }]}>
        <Assistant />
      </AssistantOutside>
    </Outside>,
  )
  return {
    ask: (question: string) => act(async () => seen.ask!(question)),
    get document() {
      return seen.document!
    },
  }
}

describe('Search as a Widget in the Assistant', () => {
  it("the next Question's Context snapshot carries the document the user opened", async () => {
    const { api } = fakeAssistantApi({
      workspace: () => [{ type: 'workspace.update', id: 'w1', version: 1, ...report }],
      edited: ({ document }, { widget, query, results }) => ({ widget, query, results, document: { id: document } }),
    })
    const ask = vi.fn(api.ask)
    const assistant = renderAssistant({ ...api, ask })
    await assistant.ask('search for report')
    act(() => assistant.document.open('9'))
    await waitFor(() => expect(assistant.document.state.kind).toBe('shown'))

    await assistant.ask('what is this about?')

    expect(ask.mock.calls.at(-1)?.[1]).toMatchObject({ id: 'w1', version: 2, query: 'report', document: { id: '9' } })
  })
})
