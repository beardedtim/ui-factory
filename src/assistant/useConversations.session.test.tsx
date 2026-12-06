// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { fakeReadDocument } from '../documents/fakeReadDocument.logic'
import { fakeSearchDocuments } from '../search/fakeSearchDocuments.logic'
import type { FoundDocument } from '../search/search.logic'
import { searchWidget } from '../search/searchWidget.logic'
import { fakeAddresses } from '../shell/fakeAddresses.logic'
import { Outside } from '../shell/outside.session'
import type { AssistantApi, ConversationRecord, ReplyPart } from './assistant.logic'
import type { AssistantScreen, HistoryLink } from './assistantScreen.logic'
import { fakeAssistantApi } from './fakeAssistantApi.logic'
import { useAssistant } from './useAssistant.session'
import { useConversations } from './useConversations.session'

// A part of a Reply that is text.
const said = (text: string): ReplyPart => ({ type: 'text', text })

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const salesReport: FoundDocument = { id: '2', title: 'Sales Report', type: 'Report', snippet: 'Sales by region.' }

const policy: ConversationRecord = {
  id: 'c1',
  title: 'search for policy',
  turns: [{ question: 'search for policy', parts: [{ type: 'text', text: 'I found 1 document for "policy".' }] }],
  workspace: { id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] },
}
const report: ConversationRecord = {
  id: 'c2',
  title: 'search for report',
  turns: [{ question: 'search for report', parts: [{ type: 'text', text: 'I found 1 document for "report".' }] }],
  workspace: { id: 'w2', version: 1, widget: 'search', query: 'report', results: [salesReport] },
}

// A Conversation as History lists it, at the Fake Addresses: one that is not on screen, and the one that is.
const entry = ({ id, title }: ConversationRecord): HistoryLink => ({ id, title, href: `/ask/${id}`, current: false })
const current = (conversation: ConversationRecord): HistoryLink => ({ ...entry(conversation), current: true })

// What the Workspace holds for each of the two Conversations: Search, with the Query and results the API kept.
const policySearch = { title: 'Search', state: { widget: 'search', query: 'policy', results: [leavePolicy] } }
const reportSearch = { title: 'Search', state: { widget: 'search', query: 'report', results: [salesReport] } }

// The one fake Assistant API, keeping these Conversations, newest first, replying "Done." to every Question.
const fakeApi = (...conversations: ConversationRecord[]) => fakeAssistantApi({ conversations }).api

// The Assistant at the address of the Conversation with this id (none: a new Conversation), and what a page gets: the
// history's Screen, the Conversation at the address, and, once it is open, the Assistant Screen of its session, which
// starts afresh for each Conversation, as a page starts it.
function renderAssistant(api: AssistantApi, conversationId?: string) {
  const onOpen = vi.fn()
  type Conversations = ReturnType<typeof useConversations>
  const seen = {} as { history: Conversations['history']; current: Conversations['current']; assistant?: AssistantScreen }
  const AssistantProbe = (start: Parameters<typeof useAssistant>[0]) => {
    seen.assistant = useAssistant(start)
    return null
  }
  const Probe = ({ id }: { id?: string }) => {
    const { history, current } = useConversations({ conversationId: id, onOpen })
    seen.history = history
    seen.current = current
    if (current.status !== 'open') seen.assistant = undefined
    return current.status === 'open' && <AssistantProbe key={current.number} from={current.from} onStart={current.onStart} />
  }
  const at = (id?: string) => (
    <Outside
      manifest={[]}
      addresses={fakeAddresses}
      searchDocuments={fakeSearchDocuments()}
      readDocument={fakeReadDocument()}
      assistantApi={api}
      widgets={[{ ...searchWidget, show: () => null }]}
    >
      <Probe id={id} />
    </Outside>
  )
  const view = render(at(conversationId))
  return { seen, onOpen, goTo: (id?: string) => act(() => view.rerender(at(id))), leave: () => view.unmount() }
}

describe('History', () => {
  it('lists the Conversations the Assistant API keeps, in its order', async () => {
    const { seen } = renderAssistant(fakeApi(report, policy))

    await vi.waitFor(() =>
      expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report), entry(policy)] }),
    )
  })

  it('History fails to load: says so, and Retry lists the Conversations once the API is back', async () => {
    const { api, recover } = fakeAssistantApi({ conversations: [policy], fails: true })
    const { seen } = renderAssistant(api)
    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'failed' }))

    recover()
    act(() => seen.history.retry())

    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(policy)] }))
  })

  it('switching conversations: opening one from History goes to its address', async () => {
    const { seen, onOpen } = renderAssistant(fakeApi(report, policy), 'c2')

    act(() => seen.history.open('c1'))

    expect(onOpen.mock.calls).toEqual([['c1', { replace: false }]])
  })

  it('new conversation: goes to the address of a new Conversation', async () => {
    const { seen, onOpen } = renderAssistant(fakeApi(policy), 'c1')

    act(() => seen.history.open(undefined))

    expect(onOpen.mock.calls).toEqual([[undefined, { replace: false }]])
  })
})

describe('renaming and deleting', () => {
  it('renaming: History shows the new title once the API confirms it', async () => {
    const api = fakeApi(report, policy)
    let confirm = () => {}
    const rename = api.renameConversation
    api.renameConversation = async (...args) => {
      await new Promise<void>((resolve) => (confirm = resolve))
      return rename(...args)
    }
    const { seen } = renderAssistant(api, 'c2')
    await vi.waitFor(() => expect(seen.history.state.kind).toBe('loaded'))

    act(() => void seen.history.rename('c1', 'Policy review'))
    expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [current(report), entry(policy)] })
    await act(async () => confirm())

    await vi.waitFor(() =>
      expect(seen.history.state).toEqual({
        kind: 'loaded',
        conversations: [current(report), { ...entry(policy), title: 'Policy review' }],
      }),
    )
    expect(seen.history.changeFailed).toBe(false)
  })

  it('an empty name: keeps the title, and asks the API nothing', async () => {
    const api = fakeApi(policy)
    const rename = vi.spyOn(api, 'renameConversation')
    const { seen } = renderAssistant(api, 'c1')
    await vi.waitFor(() => expect(seen.history.state.kind).toBe('loaded'))

    await act(async () => seen.history.rename('c1', '   '))

    expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [current(policy)] })
    expect(rename).not.toHaveBeenCalled()
  })

  it('deleting a conversation: History no longer lists it, and the user stays in the one on screen', async () => {
    const { seen, onOpen } = renderAssistant(fakeApi(report, policy), 'c2')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    await act(async () => seen.history.delete('c1'))

    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [current(report)] }))
    expect(seen.assistant?.workspace).toMatchObject(reportSearch)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('deleting the current conversation: goes to a new, empty Conversation, in place of the deleted one', async () => {
    const { seen, onOpen } = renderAssistant(fakeApi(report, policy), 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    await act(async () => seen.history.delete('c1'))

    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report)] }))
    expect(onOpen.mock.calls).toEqual([[undefined, { replace: true }]])
    expect(seen.assistant?.conversation).toEqual([])
    expect(seen.assistant?.workspace).toBeUndefined()
  })

  // An Assistant API whose deletes wait for `confirm()`.
  const slowDeletes = (api: AssistantApi) => {
    const held = { confirm: () => {} }
    const deleteConversation = api.deleteConversation
    api.deleteConversation = async (id) => {
      await new Promise<void>((resolve) => (held.confirm = resolve))
      return deleteConversation(id)
    }
    return held
  }

  it('deleting the current conversation after the user went to another one: they stay where they went', async () => {
    const api = fakeApi(report, policy)
    const deletes = slowDeletes(api)
    const { seen, onOpen, goTo } = renderAssistant(api, 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    let removed = Promise.resolve()
    act(() => void (removed = seen.history.delete('c1')))
    goTo('c2')
    await act(async () => {
      deletes.confirm()
      await removed
    })

    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [current(report)] }))
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('deleting a conversation the user went to before the API confirmed it: goes to a new, empty Conversation', async () => {
    const api = fakeApi(report, policy)
    const deletes = slowDeletes(api)
    const { seen, onOpen, goTo } = renderAssistant(api, 'c2')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    let removed = Promise.resolve()
    act(() => void (removed = seen.history.delete('c1')))
    goTo('c1')
    await act(async () => {
      deletes.confirm()
      await removed
    })

    expect(onOpen.mock.calls).toEqual([[undefined, { replace: true }]])
    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report)] }))
  })

  it('rename or delete fails: History keeps the old state and says the change failed, until the next change is saved', async () => {
    const { api, recover } = fakeAssistantApi({ conversations: [report, policy], changesFail: true })
    const { seen, onOpen } = renderAssistant(api, 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    await act(async () => seen.history.rename('c1', 'Policy review'))
    expect(seen.history.changeFailed).toBe(true)
    await act(async () => seen.history.delete('c1'))

    expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report), current(policy)] })
    expect(seen.history.changeFailed).toBe(true)
    expect(onOpen).not.toHaveBeenCalled()

    recover()
    await act(async () => seen.history.rename('c1', 'Policy review'))

    expect(seen.history.changeFailed).toBe(false)
  })
})

describe('the current Conversation', () => {
  it('starts empty at the address of a new Conversation, with nothing current in History', async () => {
    const { seen } = renderAssistant(fakeApi(policy))

    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(policy)] }))
    expect(seen.assistant?.conversation).toEqual([])
    expect(seen.assistant?.workspace).toBeUndefined()
  })

  it('a new conversation gets its own address: replaces the address with the one the API made, lists it, marked current, and the chat carries on', async () => {
    const api = fakeApi(policy)
    const getConversation = vi.spyOn(api, 'getConversation')
    const { seen, onOpen, goTo } = renderAssistant(api)
    await vi.waitFor(() => expect(seen.history.state.kind).toBe('loaded'))

    await act(async () => seen.assistant?.ask('search for audit'))
    expect(onOpen.mock.calls).toEqual([['new-1', { replace: true }]])
    goTo('new-1')

    await vi.waitFor(() =>
      expect(seen.history.state).toEqual({
        kind: 'loaded',
        conversations: [{ id: 'new-1', title: 'search for audit', href: '/ask/new-1', current: true }, entry(policy)],
      }),
    )
    expect(seen.assistant?.conversation).toEqual([{ question: 'search for audit', parts: [said('Done.')], status: 'answered' }])
    expect(getConversation).not.toHaveBeenCalled()
  })

  it('reloading a conversation: shows the Turns and the Workspace the API kept, marked current in History', async () => {
    const { seen } = renderAssistant(fakeApi(report, policy), 'c1')

    expect(seen.current.status).toBe('loading')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))
    expect(seen.assistant?.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
    ])
    expect(seen.assistant?.workspace).toMatchObject(policySearch)
    await vi.waitFor(() =>
      expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report), current(policy)] }),
    )
  })

  it('switching conversations: shows the other Conversation, with its Workspace', async () => {
    const { seen, goTo } = renderAssistant(fakeApi(report, policy), 'c2')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    goTo('c1')

    await vi.waitFor(() => expect(seen.assistant?.workspace).toMatchObject(policySearch))
    expect(seen.assistant?.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
    ])
    expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report), current(policy)] })
  })

  it('back and forward: coming back to a Conversation shows it as the API keeps it now', async () => {
    const api = fakeApi(report, policy)
    const { seen, goTo } = renderAssistant(api, 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))
    goTo('c2')
    await vi.waitFor(() => expect(seen.assistant?.workspace).toMatchObject(reportSearch))
    vi.spyOn(api, 'getConversation').mockResolvedValueOnce({ ...policy, turns: [...policy.turns, policy.turns[0]] })

    goTo('c1')

    await vi.waitFor(() => expect(seen.assistant?.conversation).toHaveLength(2))
    expect(seen.assistant?.workspace).toMatchObject(policySearch)
  })

  it('new conversation: an empty chat and an empty Workspace', async () => {
    const { seen, goTo } = renderAssistant(fakeApi(policy), 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    goTo(undefined)

    expect(seen.assistant?.conversation).toEqual([])
    expect(seen.assistant?.workspace).toBeUndefined()
    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(policy)] }))
  })

  it('new conversation while the first question is still unanswered: an empty chat, and the reply does not move the address', async () => {
    const { api, answer } = fakeAssistantApi({ conversations: [policy], slow: true })
    const { seen, onOpen } = renderAssistant(api)
    await vi.waitFor(() => expect(seen.history.state.kind).toBe('loaded'))
    act(() => seen.assistant?.ask('search for audit'))

    act(() => seen.history.open(undefined))
    await act(async () => answer())

    expect(seen.assistant?.conversation).toEqual([])
    expect(onOpen.mock.calls).toEqual([[undefined, { replace: false }]])
  })

  it('switching conversations while a reply is still arriving: the reply stays out of the other one, and History lists the Conversation it made', async () => {
    const { api, answer } = fakeAssistantApi({ conversations: [policy], slow: true })
    const { seen, onOpen, goTo } = renderAssistant(api)
    await vi.waitFor(() => expect(seen.history.state.kind).toBe('loaded'))
    act(() => seen.assistant?.ask('search for audit'))

    goTo('c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))
    await act(async () => answer())

    await vi.waitFor(() =>
      expect(seen.history.state).toEqual({
        kind: 'loaded',
        conversations: [{ id: 'new-1', title: 'search for audit', href: '/ask/new-1', current: false }, current(policy)],
      }),
    )
    expect(seen.assistant?.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
    ])
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('leaving the Assistant while the first question is still unanswered: the reply does not bring the user back', async () => {
    const { api, answer } = fakeAssistantApi({ slow: true })
    const { seen, onOpen, leave } = renderAssistant(api)
    await vi.waitFor(() => expect(seen.history.state.kind).toBe('loaded'))
    act(() => seen.assistant?.ask('search for audit'))

    leave()
    await act(async () => answer())

    expect(await api.listConversations()).toEqual([{ id: 'new-1', title: 'search for audit' }])
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('switching conversations while a reply is streaming: the reply is not stopped, so coming back shows it', async () => {
    // Like the Assistant API, it keeps the Turn only once its Reply is complete.
    const { api, answer } = fakeAssistantApi({ conversations: [policy, report], reply: 'I found 1 document.', streams: true })
    const { seen, goTo } = renderAssistant(api, 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))
    await act(async () => seen.assistant?.ask('search for leave'))

    goTo('c2')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))
    await act(async () => answer())
    goTo('c1')

    await vi.waitFor(() =>
      expect(seen.assistant?.conversation).toEqual([
        { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
        { question: 'search for leave', parts: [said('I found 1 document.')], status: 'answered' },
      ]),
    )
  })

  it('unknown conversation: says the Conversation is not found', async () => {
    const { seen } = renderAssistant(fakeApi(policy), 'nope')

    await vi.waitFor(() => expect(seen.current.status).toBe('not-found'))
    expect(seen.assistant).toBeUndefined()
  })

  it('a Conversation that fails to load: says so, and Retry opens it once the API is back', async () => {
    const { api, recover } = fakeAssistantApi({ conversations: [policy], fails: true })
    const { seen } = renderAssistant(api, 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('failed'))

    recover()
    act(() => seen.current.status === 'failed' && seen.current.retry())

    await vi.waitFor(() => expect(seen.current.status).toBe('open'))
    expect(seen.assistant?.workspace).toMatchObject(policySearch)
  })
})
