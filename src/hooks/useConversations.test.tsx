// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AssistantApi, ConversationEntry, ConversationRecord, ReplyPart } from '../core/assistant'
import type { Document } from '../search/search.logic'
import { fakeAssistantApi } from '../fakes/assistantApi'
import { useAssistant } from './useAssistant'
import { AssistantConversations, CurrentConversation, useCurrentConversation, useHistory } from './useConversations'

// A part of a Reply that is text.
const said = (text: string): ReplyPart => ({ type: 'text', text })

const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const salesReport: Document = { id: '2', title: 'Sales Report', type: 'Report', snippet: 'Sales by region.' }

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

const entry = ({ id, title }: ConversationRecord): ConversationEntry => ({ id, title })

// The one fake Assistant API, keeping these Conversations, newest first, replying "Done." to every Question.
const fakeApi = (...conversations: ConversationRecord[]) => fakeAssistantApi({ conversations }).api

// The Assistant at the address of the Conversation with this id (none: a new Conversation), and what its widgets see.
function renderAssistant(api: AssistantApi, conversationId?: string) {
  const onOpen = vi.fn()
  const seen = {} as {
    history: ReturnType<typeof useHistory>
    current: ReturnType<typeof useCurrentConversation>
    assistant?: ReturnType<typeof useAssistant>
  }
  const AssistantProbe = () => {
    seen.assistant = useAssistant()
    return null
  }
  const Probe = () => {
    seen.history = useHistory()
    seen.current = useCurrentConversation()
    if (seen.current.status !== 'open') seen.assistant = undefined
    return (
      seen.current.status === 'open' && (
        <CurrentConversation>
          <AssistantProbe />
        </CurrentConversation>
      )
    )
  }
  const at = (id?: string) => (
    <AssistantConversations api={api} conversationId={id} onOpen={onOpen}>
      <Probe />
    </AssistantConversations>
  )
  const view = render(at(conversationId))
  return { seen, onOpen, goTo: (id?: string) => act(() => view.rerender(at(id))) }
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
    expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report), entry(policy)] })
    await act(async () => confirm())

    await vi.waitFor(() =>
      expect(seen.history.state).toEqual({
        kind: 'loaded',
        conversations: [entry(report), { id: 'c1', title: 'Policy review' }],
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

    expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(policy)] })
    expect(rename).not.toHaveBeenCalled()
  })

  it('deleting a conversation: History no longer lists it, and the user stays in the one on screen', async () => {
    const { seen, onOpen } = renderAssistant(fakeApi(report, policy), 'c2')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    await act(async () => seen.history.remove('c1'))

    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report)] }))
    expect(seen.history.current).toBe('c2')
    expect(seen.assistant?.workspace).toEqual(report.workspace)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('deleting the current conversation: goes to a new, empty Conversation, in place of the deleted one', async () => {
    const { seen, onOpen } = renderAssistant(fakeApi(report, policy), 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    await act(async () => seen.history.remove('c1'))

    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report)] }))
    expect(onOpen.mock.calls).toEqual([[undefined, { replace: true }]])
    expect(seen.history.current).toBeUndefined()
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
    act(() => void (removed = seen.history.remove('c1')))
    goTo('c2')
    await act(async () => {
      deletes.confirm()
      await removed
    })

    await vi.waitFor(() => expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report)] }))
    expect(onOpen).not.toHaveBeenCalled()
    expect(seen.history.current).toBe('c2')
  })

  it('deleting a conversation the user went to before the API confirmed it: goes to a new, empty Conversation', async () => {
    const api = fakeApi(report, policy)
    const deletes = slowDeletes(api)
    const { seen, onOpen, goTo } = renderAssistant(api, 'c2')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    let removed = Promise.resolve()
    act(() => void (removed = seen.history.remove('c1')))
    goTo('c1')
    await act(async () => {
      deletes.confirm()
      await removed
    })

    expect(onOpen.mock.calls).toEqual([[undefined, { replace: true }]])
    expect(seen.history.current).toBeUndefined()
  })

  it('rename or delete fails: History keeps the old state and says the change failed, until the next change is saved', async () => {
    const { api, recover } = fakeAssistantApi({ conversations: [report, policy], changesFail: true })
    const { seen, onOpen } = renderAssistant(api, 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    await act(async () => seen.history.rename('c1', 'Policy review'))
    expect(seen.history.changeFailed).toBe(true)
    await act(async () => seen.history.remove('c1'))

    expect(seen.history.state).toEqual({ kind: 'loaded', conversations: [entry(report), entry(policy)] })
    expect(seen.history.changeFailed).toBe(true)
    expect(seen.history.current).toBe('c1')
    expect(onOpen).not.toHaveBeenCalled()

    recover()
    await act(async () => seen.history.rename('c1', 'Policy review'))

    expect(seen.history.changeFailed).toBe(false)
  })
})

describe('the current Conversation', () => {
  it('starts empty at the address of a new Conversation, with nothing current in History', async () => {
    const { seen } = renderAssistant(fakeApi(policy))

    await vi.waitFor(() => expect(seen.history.state.kind).toBe('loaded'))
    expect(seen.history.current).toBeUndefined()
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
        conversations: [{ id: 'new-1', title: 'search for audit' }, entry(policy)],
      }),
    )
    expect(seen.history.current).toBe('new-1')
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
    expect(seen.assistant?.workspace).toEqual(policy.workspace)
    expect(seen.history.current).toBe('c1')
  })

  it('switching conversations: shows the other Conversation, with its Workspace', async () => {
    const { seen, goTo } = renderAssistant(fakeApi(report, policy), 'c2')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    goTo('c1')

    await vi.waitFor(() => expect(seen.assistant?.workspace).toEqual(policy.workspace))
    expect(seen.assistant?.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
    ])
    expect(seen.history.current).toBe('c1')
  })

  it('back and forward: coming back to a Conversation shows it as the API keeps it now', async () => {
    const api = fakeApi(report, policy)
    const { seen, goTo } = renderAssistant(api, 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))
    goTo('c2')
    await vi.waitFor(() => expect(seen.assistant?.workspace).toEqual(report.workspace))
    vi.spyOn(api, 'getConversation').mockResolvedValueOnce({ ...policy, turns: [...policy.turns, policy.turns[0]] })

    goTo('c1')

    await vi.waitFor(() => expect(seen.assistant?.conversation).toHaveLength(2))
    expect(seen.assistant?.workspace).toEqual(policy.workspace)
  })

  it('new conversation: an empty chat and an empty Workspace', async () => {
    const { seen, goTo } = renderAssistant(fakeApi(policy), 'c1')
    await vi.waitFor(() => expect(seen.current.status).toBe('open'))

    goTo(undefined)

    expect(seen.assistant?.conversation).toEqual([])
    expect(seen.assistant?.workspace).toBeUndefined()
    expect(seen.history.current).toBeUndefined()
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
        conversations: [{ id: 'new-1', title: 'search for audit' }, entry(policy)],
      }),
    )
    expect(seen.assistant?.conversation).toEqual([
      { question: 'search for policy', parts: [said('I found 1 document for "policy".')], status: 'answered' },
    ])
    expect(seen.history.current).toBe('c1')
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
    act(() => seen.current.retry())

    await vi.waitFor(() => expect(seen.current.status).toBe('open'))
    expect(seen.assistant?.workspace).toEqual(policy.workspace)
  })
})
