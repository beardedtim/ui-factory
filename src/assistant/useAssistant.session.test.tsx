// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { Fragment } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FoundDocument, SearchScreen } from '../search/search.logic'
import { searchWidget } from '../search/searchWidget.logic'
import { useSearchWidget } from '../search/useSearchWidget.session'
import type { Ask, AssistantEvent, ConversationRecord, EditWorkspace, ReplyPart } from './assistant.logic'
import type { AssistantScreen } from './assistantScreen.logic'
import { fakeAssistantApi } from './fakeAssistantApi.logic'
import { AssistantOutside, useAssistant, useShownWidget, type ShownWidget, type WidgetProps } from './useAssistant.session'

// A part of a Reply that is text.
const said = (text: string): ReplyPart => ({ type: 'text', text })

const reply = 'I can search the documents for you. Try "search for policy".'

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

// The one fake Assistant API, with these switches, answering every Question with the default Reply: its `ask`,
// recording the Questions, and its switches.
function fake(switches: Parameters<typeof fakeAssistantApi>[0] = {}) {
  const { api, ...pull } = fakeAssistantApi({ reply, ...switches })
  return { ask: vi.fn(api.ask), ...pull }
}

async function* replyEvents(): AsyncIterable<AssistantEvent> {
  yield { type: 'message.start', id: 'm1' }
  yield { type: 'text.delta', text: reply }
  yield { type: 'message.end' }
}

// An Assistant API that refuses every edit of the Workspace.
const noEdits: EditWorkspace = async () => {
  throw new Error('No edits')
}

// An Assistant session that talks to an Assistant API with this `ask` and `editWorkspace`, started with these options,
// and handed Search as its one Widget, by Search's declaration, unless `declared` says otherwise. As on the Assistant
// page, the Widget in the Workspace is drawn as its declaration came, afresh each time it is sent: here by Search's own
// Session, whose Search Screen is `search`.
function renderSession(
  ask: Ask,
  editWorkspace: EditWorkspace = noEdits,
  options?: Parameters<typeof useAssistant>[0],
  declared: (show: ShownWidget['show']) => ShownWidget[] = (show) => [{ ...searchWidget, show }],
) {
  const seen: { current?: AssistantScreen; search?: SearchScreen } = {}
  const SearchSession = (widget: WidgetProps) => {
    seen.search = useSearchWidget(widget)
    return null
  }
  const Session = () => {
    const assistant = useAssistant(options)
    seen.current = assistant
    const { workspace } = assistant
    const show = useShownWidget(workspace?.state.widget)
    return workspace && show ? <Fragment key={workspace.sent}>{show(workspace)}</Fragment> : null
  }
  render(
    <AssistantOutside assistantApi={{ ...fakeAssistantApi().api, ask, editWorkspace }} widgets={declared((widget) => <SearchSession {...widget} />)}>
      <Session />
    </AssistantOutside>,
  )
  return {
    get current() {
      if (!seen.current) throw new Error('The session has not started')
      return seen.current
    },
    get search() {
      if (!seen.search) throw new Error('Nothing in the Workspace yet')
      return seen.search
    },
  }
}

// What Search shows for "policy" once the assistant opened it.
const policyResults = { kind: 'results', query: 'policy', documents: [leavePolicy] }

describe('useAssistant', () => {
  it('starts with no Turns', () => {
    expect(renderSession(fake().ask).current.conversation).toEqual([])
  })

  it('asking a question shows it, thinking, then the Reply', async () => {
    const { ask, answer } = fake({ slow: true })
    const session = renderSession(ask)

    act(() => session.current.ask('hello'))
    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [], status: 'waiting' }])

    await act(async () => answer())
    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [said(reply)], status: 'answered' }])
    expect(ask.mock.calls).toEqual([['hello', undefined, undefined, expect.any(AbortSignal)]])
  })

  it('sends nothing for an empty question, or one of only spaces', async () => {
    const ask = fake().ask
    const session = renderSession(ask)

    await act(async () => session.current.ask('   '))

    expect(session.current.conversation).toEqual([])
    expect(ask).not.toHaveBeenCalled()
  })

  it('sends nothing while the assistant is thinking', async () => {
    const { ask } = fake({ slow: true })
    const session = renderSession(ask)
    act(() => session.current.ask('hello'))

    await act(async () => session.current.ask('hi again'))

    expect(session.current.conversation).toHaveLength(1)
    expect(ask.mock.calls).toEqual([['hello', undefined, undefined, expect.any(AbortSignal)]])
  })

  it('several questions keep both Questions and Replies in order', async () => {
    const session = renderSession(fake().ask)

    await act(async () => session.current.ask('hello'))
    await act(async () => session.current.ask('hi again'))

    expect(session.current.conversation).toEqual([
      { question: 'hello', parts: [said(reply)], status: 'answered' },
      { question: 'hi again', parts: [said(reply)], status: 'answered' },
    ])
  })

  it('the assistant fails, keeping the Question, and Retry asks it again without a second copy', async () => {
    const { ask, recover } = fake({ fails: true })
    const session = renderSession(ask)

    await act(async () => session.current.ask('hello'))
    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [], status: 'failed' }])

    recover()
    await act(async () => session.current.retry())
    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [said(reply)], status: 'answered' }])
    expect(ask.mock.calls).toEqual([
      ['hello', undefined, undefined, expect.any(AbortSignal)],
      ['hello', undefined, undefined, expect.any(AbortSignal)],
    ])
  })

  it('a Reply whose stream stays open after it is complete does not fail the next Question', async () => {
    let closeFirst = () => {}
    const next = fake({ slow: true })
    const ask = vi.fn<Ask>(async function* (question, workspace) {
      if (question === 'hi again') return yield* next.ask(question, workspace)
      yield* replyEvents()
      await new Promise<void>((resolve) => (closeFirst = resolve))
    })
    const session = renderSession(ask)
    await act(async () => session.current.ask('hello'))
    act(() => session.current.ask('hi again'))

    await act(async () => closeFirst())
    expect(session.current.conversation.at(-1)).toEqual({ question: 'hi again', parts: [], status: 'waiting' })

    await act(async () => next.answer())
    expect(session.current.conversation.at(-1)).toEqual({ question: 'hi again', parts: [said(reply)], status: 'answered' })
  })

  it('starts with nothing in the Workspace', () => {
    expect(renderSession(fake().ask).current.workspace).toBeUndefined()
  })

  it('the assistant opens Search in the Workspace, with its Query and results, and replies', async () => {
    const session = renderSession(async function* () {
      yield { type: 'message.start', id: 'm1' }
      yield { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] }
      yield { type: 'text.delta', text: 'I found 1 document for "policy".' }
      yield { type: 'message.end' }
    })

    await act(async () => session.current.ask('search for policy'))

    expect(session.current.workspace).toMatchObject({ opened: 1 })
    expect(session.search.state).toEqual(policyResults)
    expect(session.current.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
    ])
  })

  it("the Workspace names its Widget: its heading is the title Search's declaration gives", async () => {
    const session = renderSession(async function* () {
      yield { type: 'message.start', id: 'm1' }
      yield { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] }
      yield { type: 'message.end' }
    })

    await act(async () => session.current.ask('search for policy'))

    expect(session.current.workspace?.title).toBe('Search')
  })

  it('the Workspace changes mid-reply: shows the results the assistant opened while the Reply is still arriving', async () => {
    let finish = () => {}
    const session = renderSession(async function* () {
      yield { type: 'message.start', id: 'm1' }
      yield { type: 'text.delta', text: 'I found 1' }
      yield { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] }
      await new Promise<void>((resolve) => (finish = resolve))
      yield { type: 'text.delta', text: ' document for "policy".' }
      yield { type: 'message.end' }
    })

    await act(async () => session.current.ask('search for policy'))

    expect(session.search.state).toEqual(policyResults)
    expect(session.current.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1')], status: 'replying' },
    ])

    await act(async () => finish())

    expect(session.current.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
    ])
  })

  it('an event for an unknown widget leaves the Workspace unchanged, and the Reply still shows', async () => {
    const session = renderSession(async function* (question) {
      yield { type: 'message.start', id: question }
      if (question === 'search for policy')
        yield { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] }
      else yield { type: 'workspace.update', widget: 'chart', series: [1, 2] } as unknown as AssistantEvent
      yield { type: 'text.delta', text: 'Done.' }
      yield { type: 'message.end' }
    })
    await act(async () => session.current.ask('search for policy'))

    await act(async () => session.current.ask('show a chart'))

    expect(session.current.workspace).toMatchObject({ opened: 1 })
    expect(session.search.state).toEqual(policyResults)
    expect(session.current.conversation.at(-1)).toEqual({ question: 'show a chart', parts: [said('Done.')], status: 'answered' })
  })

  it("a Widget the app doesn't have: handed no declaration for Search, its Events leave the Workspace as it was, and the Reply still shows", async () => {
    const session = renderSession(
      async function* () {
        yield { type: 'message.start', id: 'm1' }
        yield { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] }
        yield { type: 'workspace.proposal', id: 'w1', widget: 'search', query: 'report', results: [] }
        yield { type: 'text.delta', text: 'Done.' }
        yield { type: 'message.end' }
      },
      noEdits,
      undefined,
      () => [],
    )

    await act(async () => session.current.ask('search for policy'))

    expect(session.current.workspace).toBeUndefined()
    expect(session.current.proposal).toBeUndefined()
    expect(session.current.conversation).toEqual([{ question: 'search for policy', parts: [said('Done.')], status: 'answered' }])
  })

  it("a Widget the app doesn't have: a Conversation kept with one opens with nothing in the Workspace, and its Questions carry none", async () => {
    const kept: ConversationRecord = {
      id: 'c1',
      title: 'search for policy',
      turns: [],
      workspace: { id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] },
    }
    const { ask } = fake({ conversations: [kept] })
    const session = renderSession(ask, noEdits, { from: kept }, () => [])

    await act(async () => session.current.ask('what am I looking at?'))

    expect(session.current.workspace).toBeUndefined()
    expect(ask.mock.calls).toEqual([['what am I looking at?', undefined, 'c1', expect.any(AbortSignal)]])
  })

  it('a new conversation gets its own address: the first question goes in no Conversation, and the session tells of the one the API made', async () => {
    const ask = vi.fn<Ask>(async function* (_question, _workspace, conversationId) {
      if (!conversationId) yield { type: 'conversation.start', id: 'c1', title: 'hello' }
      yield* replyEvents()
    })
    const onStart = vi.fn()
    const session = renderSession(ask, noEdits, { onStart })

    await act(async () => session.current.ask('hello'))
    await act(async () => session.current.ask('hi again'))

    expect(onStart.mock.calls).toEqual([[{ id: 'c1', title: 'hello' }]])
    expect(ask.mock.calls).toEqual([
      ['hello', undefined, undefined, expect.any(AbortSignal)],
      ['hi again', undefined, 'c1', expect.any(AbortSignal)],
    ])
    expect(session.current.conversation).toEqual([
      { question: 'hello', parts: [said(reply)], status: 'answered' },
      { question: 'hi again', parts: [said(reply)], status: 'answered' },
    ])
  })

  it('reloading a conversation: starts from the Turns and the Workspace the API kept, and asks in that Conversation', async () => {
    const policy = { id: 'w1', version: 1, widget: 'search' as const, query: 'policy', results: [leavePolicy] }
    const kept: ConversationRecord = {
      id: 'c1',
      title: 'search for policy',
      turns: [{ question: 'search for policy', parts: [{ type: 'text', text: 'I found 1 document for "policy".' }] }],
      workspace: policy,
    }
    const { ask } = fake({ conversations: [kept] })
    const session = renderSession(ask, noEdits, { from: kept })

    expect(session.current.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
    ])
    expect(session.current.workspace).toMatchObject({ opened: 1 })
    expect(session.search.state).toEqual(policyResults)

    await act(async () => session.current.ask('what am I looking at?'))

    expect(ask.mock.calls).toEqual([['what am I looking at?', policy, 'c1', expect.any(AbortSignal)]])
    expect(session.current.conversation.at(-1)).toEqual({ question: 'what am I looking at?', parts: [said(reply)], status: 'answered' })
  })

  it('text streams in: shows the Reply as each piece arrives, until it is complete', async () => {
    const { ask, answer } = fake({ streams: true })
    const session = renderSession(ask)

    await act(async () => session.current.ask('hello'))
    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [said('I ')], status: 'replying' }])

    await act(async () => answer())
    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [said(reply)], status: 'answered' }])
  })

  it('stopping a reply: keeps the Reply where it was, marked stopped, and cancels the request', async () => {
    const { ask, answer } = fake({ streams: true })
    const session = renderSession(ask)
    await act(async () => session.current.ask('hello'))

    act(() => session.current.stop())
    await act(async () => answer())

    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [said('I ')], status: 'stopped' }])
    expect(ask.mock.calls[0][3]?.aborted).toBe(true)
  })

  it('stopping before the Reply begins: the Turn is stopped, and the request cancelled', async () => {
    const { ask } = fake({ slow: true })
    const session = renderSession(ask)
    act(() => session.current.ask('hello'))

    act(() => session.current.stop())

    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [], status: 'stopped' }])
    expect(ask.mock.calls[0][3]?.aborted).toBe(true)
  })

  it('after stopping, a new question can be asked', async () => {
    const { ask, answer } = fake({ streams: true })
    const session = renderSession(ask)
    await act(async () => session.current.ask('hello'))
    act(() => session.current.stop())

    await act(async () => session.current.ask('hi again'))
    await act(async () => answer())

    expect(session.current.conversation).toEqual([
      { question: 'hello', parts: [said('I ')], status: 'stopped' },
      { question: 'hi again', parts: [said(reply)], status: 'answered' },
    ])
  })

  it('the stream drops: keeps the partial Reply, marked interrupted, and Retry asks the same Question again and shows the full Reply', async () => {
    const { ask, recover } = fake({ drops: true })
    const session = renderSession(ask)

    await act(async () => session.current.ask('hello'))
    expect(session.current.conversation).toEqual([
      { question: 'hello', parts: [said('I ')], status: 'interrupted' },
    ])

    recover()
    await act(async () => session.current.retry())
    expect(session.current.conversation).toEqual([{ question: 'hello', parts: [said(reply)], status: 'answered' }])
    expect(ask.mock.calls.map(([question]) => question)).toEqual(['hello', 'hello'])
  })
})

describe('the Search widget in the Workspace', () => {
  const salesReport: FoundDocument = { id: '2', title: 'Sales Report', type: 'Report', snippet: 'Sales by region.' }

  const auditPlan: FoundDocument = { id: '3', title: 'Audit Plan', type: 'Plan', snippet: 'What we check this year.' }

  // The documents each Query finds in these tests.
  const found = (query: string): FoundDocument[] =>
    ({ policy: [leavePolicy], report: [salesReport], audit: [auditPlan] })[query] ?? []

  // The Workspace's version, which each change bumps, as the Assistant API counts it, in the order it gets them.
  let version = 0
  beforeEach(() => (version = 0))

  // An assistant that opens Search for "search for X" with what X finds, and replies "Done." to every Question.
  const opensSearch = () =>
    vi.fn<Ask>(async function* (question) {
      yield { type: 'message.start', id: question }
      const query = /^search for (.+)$/.exec(question)?.[1]
      if (query)
        yield { type: 'workspace.update', id: 'w1', version: ++version, widget: 'search', query, results: found(query) }
      yield { type: 'text.delta', text: 'Done.' }
      yield { type: 'message.end' }
    })

  // An Assistant API that answers each edit with the Search widget for the new Query.
  const editing = () =>
    vi.fn<EditWorkspace>(async (id, { query }) => ({
      id,
      version: ++version,
      widget: 'search',
      query,
      results: found(String(query)),
    }))

  // An Assistant API whose answer to the next edit arrives only when `answer()` is called; it reaches the API at once.
  function slowEdit(editWorkspace: ReturnType<typeof editing>) {
    let answer = () => {}
    editWorkspace.mockImplementationOnce(async (id, { query }) => {
      const reached = ++version
      await new Promise<void>((resolve) => (answer = resolve))
      return { id, version: reached, widget: 'search', query, results: found(String(query)) }
    })
    return { answer: () => answer() }
  }

  // The Assistant Screen, and the Search Screen its Workspace carries once the assistant opens Search.
  function renderWorkspace(ask: Ask, editWorkspace: EditWorkspace) {
    const session = renderSession(ask, editWorkspace)
    return {
      get assistant() {
        return session.current
      },
      get search() {
        return session.search
      },
    }
  }

  it('shows the Query and results the assistant sent, without searching again', async () => {
    const editWorkspace = editing()
    const seen = renderWorkspace(opensSearch(), editWorkspace)

    await act(async () => seen.assistant.ask('search for policy'))

    expect(seen.search.state).toEqual({ kind: 'results', query: 'policy', documents: [leavePolicy] })
    expect(editWorkspace).not.toHaveBeenCalled()
  })

  it('typing in the Workspace search: searches through the Assistant API, in the Workspace it named, after a pause, and sends no question', async () => {
    const ask = opensSearch()
    const editWorkspace = editing()
    const seen = renderWorkspace(ask, editWorkspace)
    await act(async () => seen.assistant.ask('search for policy'))

    act(() => seen.search.search('report'))

    await vi.waitFor(() =>
      expect(seen.search.state).toEqual({ kind: 'results', query: 'report', documents: [salesReport] }),
    )
    expect(editWorkspace.mock.calls).toEqual([['w1', { widget: 'search', query: 'report' }]])
    expect(ask).toHaveBeenCalledTimes(1)
    expect(seen.assistant.conversation).toHaveLength(1)
  })

  it('the assistant is told on the next question: it carries the Search widget as the API answered the edit', async () => {
    const ask = opensSearch()
    const seen = renderWorkspace(ask, editing())
    await act(async () => seen.assistant.ask('search for policy'))
    act(() => seen.search.search('report'))
    await vi.waitFor(() => expect(seen.search.state.kind === 'results' && seen.search.state.query).toBe('report'))

    await act(async () => seen.assistant.ask('what am I looking at?'))

    expect(ask.mock.calls.at(-1)).toEqual([
      'what am I looking at?',
      { id: 'w1', version: 2, widget: 'search', query: 'report', results: [salesReport] },
      undefined,
      expect.any(AbortSignal),
    ])
  })

  it('nothing open: the question carries no Workspace', async () => {
    const ask = opensSearch()
    const seen = renderWorkspace(ask, editing())

    await act(async () => seen.assistant.ask('what am I looking at?'))

    expect(ask.mock.calls).toEqual([['what am I looking at?', undefined, undefined, expect.any(AbortSignal)]])
  })

  it('clearing the box: shows the prompt, and tells the Assistant API, so the next question carries no Query', async () => {
    const ask = opensSearch()
    const editWorkspace = editing()
    const seen = renderWorkspace(ask, editWorkspace)
    await act(async () => seen.assistant.ask('search for policy'))

    act(() => seen.search.search(''))
    await vi.waitFor(() => expect(editWorkspace).toHaveBeenCalled())
    await act(async () => seen.assistant.ask('what am I looking at?'))

    expect(seen.search.state).toEqual({ kind: 'prompt', query: '' })
    expect(editWorkspace.mock.calls).toEqual([['w1', { widget: 'search', query: '' }]])
    expect(ask.mock.calls.at(-1)).toEqual([
      'what am I looking at?',
      { id: 'w1', version: 2, widget: 'search', query: '', results: [] },
      undefined,
      expect.any(AbortSignal),
    ])
  })

  it("the user's search fails: says so, and Retry searches through the Assistant API again", async () => {
    const editWorkspace = editing()
    editWorkspace.mockRejectedValueOnce(new Error('The Assistant API failed: 500'))
    const seen = renderWorkspace(opensSearch(), editWorkspace)
    await act(async () => seen.assistant.ask('search for policy'))
    act(() => seen.search.search('report'))
    await vi.waitFor(() => expect(seen.search.state).toEqual({ kind: 'failed', query: 'report' }))

    act(() => seen.search.retry())

    await vi.waitFor(() =>
      expect(seen.search.state).toEqual({ kind: 'results', query: 'report', documents: [salesReport] }),
    )
    expect(editWorkspace).toHaveBeenCalledTimes(2)
  })

  it("the Workspace survives the user's edit: the assistant's next search shows its own Query and results", async () => {
    const seen = renderWorkspace(opensSearch(), editing())
    await act(async () => seen.assistant.ask('search for policy'))
    act(() => seen.search.search('report'))
    await vi.waitFor(() => expect(seen.search.state.kind === 'results' && seen.search.state.query).toBe('report'))

    await act(async () => seen.assistant.ask('search for policy'))

    expect(seen.search.state).toEqual({ kind: 'results', query: 'policy', documents: [leavePolicy] })
  })

  it('the next question carries the Query the user settled on, even when an earlier edit is answered last', async () => {
    const ask = opensSearch()
    const editWorkspace = editing()
    const first = slowEdit(editWorkspace)
    const seen = renderWorkspace(ask, editWorkspace)
    await act(async () => seen.assistant.ask('search for policy'))
    act(() => seen.search.search('rep'))
    await vi.waitFor(() => expect(editWorkspace).toHaveBeenCalledTimes(1))
    act(() => seen.search.search('report'))
    await vi.waitFor(() => expect(seen.search.state.kind === 'results' && seen.search.state.query).toBe('report'))

    await act(async () => first.answer())
    await act(async () => seen.assistant.ask('what am I looking at?'))

    expect(ask.mock.calls.at(-1)?.[1]).toEqual({
      id: 'w1',
      version: 3,
      widget: 'search',
      query: 'report',
      results: [salesReport],
    })
  })

  it("the Workspace survives the user's edit: an edit answered after the assistant's next search does not replace it", async () => {
    const ask = opensSearch()
    const editWorkspace = editing()
    const edit = slowEdit(editWorkspace)
    const seen = renderWorkspace(ask, editWorkspace)
    await act(async () => seen.assistant.ask('search for policy'))
    act(() => seen.search.search('report'))
    await vi.waitFor(() => expect(editWorkspace).toHaveBeenCalledTimes(1))
    await act(async () => seen.assistant.ask('search for policy'))

    await act(async () => edit.answer())
    await act(async () => seen.assistant.ask('what am I looking at?'))

    expect(seen.search.state).toEqual({ kind: 'results', query: 'policy', documents: [leavePolicy] })
    expect(ask.mock.calls.at(-1)?.[1]).toEqual({
      id: 'w1',
      version: 3,
      widget: 'search',
      query: 'policy',
      results: [leavePolicy],
    })
  })

  it("the assistant's search arrives while the user is still typing: the unsent edit is dropped, so the widget and the API both keep the assistant's search", async () => {
    const ask = opensSearch()
    const editWorkspace = editing()
    const seen = renderWorkspace(ask, editWorkspace)
    await act(async () => seen.assistant.ask('search for policy'))
    act(() => seen.search.search('audit'))

    await act(async () => seen.assistant.ask('search for report'))
    // Longer than the typing pause, so the edit would have gone by now.
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)))
    await act(async () => seen.assistant.ask('what am I looking at?'))

    expect(editWorkspace).not.toHaveBeenCalled()
    expect(seen.search.state).toEqual({ kind: 'results', query: 'report', documents: [salesReport] })
    expect(ask.mock.calls.at(-1)?.[1]).toEqual({
      id: 'w1',
      version: 2,
      widget: 'search',
      query: 'report',
      results: [salesReport],
    })
  })

  it('looking something up leaves the Workspace alone: a Reply with a step keeps the search shown, and holds no Proposal', async () => {
    // Opens Search for "search for X"; looks "policy" up in a step for "research policy", without touching the Workspace.
    const ask = vi.fn<Ask>(async function* (question) {
      yield { type: 'message.start', id: question }
      if (question === 'search for report')
        yield { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'report', results: [salesReport] }
      if (question === 'research policy') {
        yield { type: 'step.start', id: 's1', title: 'Searching for "policy"' }
        yield { type: 'step.end', id: 's1', title: 'Searched for "policy" · 1 document', detail: ['Leave Policy'] }
      }
      yield { type: 'text.delta', text: 'Done.' }
      yield { type: 'message.end' }
    })
    const seen = renderWorkspace(ask, editing())
    await act(async () => seen.assistant.ask('search for report'))

    await act(async () => seen.assistant.ask('research policy'))

    expect(seen.assistant.conversation.at(-1)?.parts).toContainEqual(
      expect.objectContaining({ type: 'step', title: 'Searched for "policy" · 1 document' }),
    )
    expect(seen.search.state).toEqual({ kind: 'results', query: 'report', documents: [salesReport] })
    expect(seen.assistant.proposal).toBeUndefined()
  })

  describe("the assistant's Proposal", () => {
    // An assistant that opens Search for "search for policy", and, as if the user had changed the Workspace while it
    // replied, proposes Search for any other "search for X"; it replies "Done." to every Question.
    const proposesSearch = () =>
      vi.fn<Ask>(async function* (question) {
        yield { type: 'message.start', id: question }
        const query = /^search for (.+)$/.exec(question)?.[1]
        if (query === 'policy')
          yield { type: 'workspace.update', id: 'w1', version: ++version, widget: 'search', query, results: found(query) }
        else if (query) yield { type: 'workspace.proposal', id: 'w1', widget: 'search', query, results: found(query) }
        yield { type: 'text.delta', text: 'Done.' }
        yield { type: 'message.end' }
      })

    // Search shows "policy", the user changed it to "audit", and the assistant proposes "report".
    async function proposingReport(ask: Ask, editWorkspace: EditWorkspace) {
      const seen = renderWorkspace(ask, editWorkspace)
      await act(async () => seen.assistant.ask('search for policy'))
      act(() => seen.search.search('audit'))
      await vi.waitFor(() => expect(seen.search.state.kind === 'results' && seen.search.state.query).toBe('audit'))
      await act(async () => seen.assistant.ask('search for report'))
      return seen
    }

    it("the user edits during the reply: keeps the user's search, and holds the assistant's Proposal", async () => {
      const seen = await proposingReport(proposesSearch(), editing())

      expect(seen.search.state).toEqual({ kind: 'results', query: 'audit', documents: [auditPlan] })
      expect(seen.assistant.proposal).toBe('The assistant wants to change this search to "report"')
    })

    it('no edit during the reply: there is no Proposal', async () => {
      const seen = renderWorkspace(proposesSearch(), editing())

      await act(async () => seen.assistant.ask('search for policy'))

      expect(seen.assistant.proposal).toBeUndefined()
    })

    it("apply: sends the Proposal as the user's own Edit, shows its Query and results, and the next question carries it", async () => {
      const ask = proposesSearch()
      const editWorkspace = editing()
      const seen = await proposingReport(ask, editWorkspace)

      await act(async () => seen.assistant.apply())
      await act(async () => seen.assistant.ask('what am I looking at?'))

      expect(editWorkspace.mock.calls.at(-1)).toEqual(['w1', { widget: 'search', query: 'report' }])
      expect(seen.search.state).toEqual({ kind: 'results', query: 'report', documents: [salesReport] })
      expect(seen.assistant.proposal).toBeUndefined()
      expect(ask.mock.calls.at(-1)?.[1]).toEqual({
        id: 'w1',
        version: 3,
        widget: 'search',
        query: 'report',
        results: [salesReport],
      })
    })

    it('apply fails: the Proposal stays, and the user keeps their search', async () => {
      const editWorkspace = editing()
      const seen = await proposingReport(proposesSearch(), editWorkspace)
      editWorkspace.mockRejectedValueOnce(new Error('The Assistant API failed: 500'))

      await act(async () => seen.assistant.apply())

      expect(seen.assistant.proposal).toBe('The assistant wants to change this search to "report"')
      expect(seen.search.state).toEqual({ kind: 'results', query: 'audit', documents: [auditPlan] })
    })

    it("dismiss: keeps the user's search, without telling the Assistant API, and the next question carries it", async () => {
      const ask = proposesSearch()
      const editWorkspace = editing()
      const seen = await proposingReport(ask, editWorkspace)

      act(() => seen.assistant.dismiss())
      await act(async () => seen.assistant.ask('what am I looking at?'))

      expect(seen.assistant.proposal).toBeUndefined()
      expect(editWorkspace).toHaveBeenCalledTimes(1)
      expect(seen.search.state).toEqual({ kind: 'results', query: 'audit', documents: [auditPlan] })
      expect(ask.mock.calls.at(-1)?.[1]).toEqual({ id: 'w1', version: 2, widget: 'search', query: 'audit', results: [auditPlan] })
    })

    it('a newer proposal replaces the one before', async () => {
      const seen = await proposingReport(proposesSearch(), editing())

      await act(async () => seen.assistant.ask('search for budget'))

      expect(seen.assistant.proposal).toBe('The assistant wants to change this search to "budget"')
    })

    it('a new question clears the Proposal as soon as it is sent', async () => {
      const { ask, answer } = fake({ slow: true })
      const proposes = proposesSearch()
      const seen = await proposingReport(
        vi.fn<Ask>((question, workspace) => (question === 'hello' ? ask : proposes)(question, workspace)),
        editing(),
      )

      act(() => seen.assistant.ask('hello'))

      expect(seen.assistant.proposal).toBeUndefined()
      await act(async () => answer())
    })
  })
})
