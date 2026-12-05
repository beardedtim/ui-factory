import { describe, expect, it, vi } from 'vitest'
import type { AssistantEvent, OpenWorkspace } from '../core/assistant'
import type { Document } from '../core/search'
import {
  assistantApiQuestion,
  assistantApiConversation,
  assistantApiConversationDelete,
  assistantApiConversationRename,
  assistantApiConversations,
  assistantApiWorkspaceEdit,
} from './assistant.server'
import { assistantApi } from './assistantApi'
import { eventStream } from './assistantEvents'

const noFlags = { fails: 'no-such-flag', slow: 'no-such-flag', drops: 'no-such-flag', searchFails: 'no-such-flag' }
const noEditFlags = { fails: 'no-such-flag', searchFails: 'no-such-flag', searchSlow: 'no-such-flag' }

const annualReport: Document = { id: '6', title: 'Annual Report 2025', type: 'Report', snippet: 'Revenue.' }

// A network where the mock assistant answers every request, as the app's routes do.
const toMock: typeof fetch = async (url, init) => {
  const request = new Request(new URL(String(url), 'http://app'), init)
  const { pathname } = new URL(request.url)
  const workspaceId = /\/workspaces\/([^/]+)$/.exec(pathname)?.[1]
  const conversationId = /\/conversations\/([^/]+)$/.exec(pathname)?.[1]
  if (workspaceId) return assistantApiWorkspaceEdit(request, workspaceId, noEditFlags)
  if (conversationId && request.method === 'PATCH') return assistantApiConversationRename(request, conversationId, noFlags)
  if (conversationId && request.method === 'DELETE') return assistantApiConversationDelete(conversationId, noFlags)
  if (conversationId) return assistantApiConversation(conversationId, noFlags)
  if (pathname.endsWith('/conversations')) return assistantApiConversations(noFlags)
  return assistantApiQuestion(request, noFlags)
}

// A network where a server answers every request with these Events.
const toServerSending = (events: AssistantEvent[]) =>
  vi.fn<typeof fetch>(
    async () => new Response(eventStream(events), { headers: { 'content-type': 'text/event-stream' } }),
  )

// A network where a server answers every request with this JSON.
const toServerAnswering = (body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body))

const failing: typeof fetch = async () => new Response('Assistant failed', { status: 500 })

async function all(events: AsyncIterable<AssistantEvent>) {
  const received: AssistantEvent[] = []
  for await (const event of events) received.push(event)
  return received
}

describe('asking the Assistant API', () => {
  it('gets the Reply from the mock assistant over the Assistant API', async () => {
    const { ask } = assistantApi('/api/assistant', toMock)

    const events = await all(ask('hello', undefined))

    expect(events).toEqual([
      { type: 'conversation.start', id: expect.any(String), title: 'hello' },
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'I can search ' },
      { type: 'text.delta', text: 'the documents for ' },
      { type: 'text.delta', text: 'you. Try "search ' },
      { type: 'text.delta', text: 'for policy".' },
      { type: 'message.end' },
    ])
  })

  it('sends the id of the Conversation the Question is in, once the API made it', async () => {
    const network = toServerSending([{ type: 'message.end' }])
    const { ask } = assistantApi('http://localhost:4000/assistant', network)

    await all(ask('hi again', undefined, 'c1'))

    expect(JSON.parse(String(network.mock.calls[0][1]?.body))).toEqual({ question: 'hi again', conversation: 'c1' })
  })

  it('asks the server at the base URL it is given, sending the Question and no Workspace while none is open', async () => {
    const reply: AssistantEvent[] = [
      { type: 'message.start', id: 'other-1' },
      { type: 'text.delta', text: 'Hello from elsewhere.' },
      { type: 'message.end' },
    ]
    const network = toServerSending(reply)
    const { ask } = assistantApi('http://localhost:4000/assistant', network)

    const events = await all(ask('hello', undefined))

    expect(events).toEqual(reply)
    const [url, init] = network.mock.calls[0]
    expect(url).toBe('http://localhost:4000/assistant/questions')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ question: 'hello' })
  })

  it('sends a snapshot of the open Workspace, with the id the API gave it and the version the user saw, with the Question', async () => {
    const network = toServerSending([{ type: 'message.end' }])
    const { ask } = assistantApi('http://localhost:4000/assistant', network)

    await all(ask('what am I looking at?', { id: 'w1', version: 2, widget: 'search', query: 'report', results: [annualReport] }))

    expect(JSON.parse(String(network.mock.calls[0][1]?.body))).toEqual({
      question: 'what am I looking at?',
      workspace: { id: 'w1', version: 2, widget: 'search', query: 'report', results: [annualReport] },
    })
  })

  it('asks the same address when the base URL ends in a slash', async () => {
    const network = toServerSending([{ type: 'message.end' }])
    const { ask } = assistantApi('http://localhost:4000/assistant/', network)

    await all(ask('hello', undefined))

    expect(network.mock.calls[0][0]).toBe('http://localhost:4000/assistant/questions')
  })

  it('stopping a reply cancels the request', async () => {
    const network = toServerSending([{ type: 'message.end' }])
    const { ask } = assistantApi('http://localhost:4000/assistant', network)
    const stopping = new AbortController()

    await all(ask('hello', undefined, undefined, stopping.signal))

    expect(network.mock.calls[0][1]?.signal).toBe(stopping.signal)
  })

  it('fails when the Assistant API fails', async () => {
    const { ask } = assistantApi('/api/assistant', failing)

    await expect(all(ask('hello', undefined))).rejects.toThrow('500')
  })
})

describe("the user's edit of the Workspace", () => {
  it('goes to the mock assistant, which answers with the Workspace it opened, searched for the new Query', async () => {
    const { ask, editWorkspace } = assistantApi('/api/assistant', toMock)
    const opened = (await all(ask('search for policy', undefined))).find((event) => event.type === 'workspace.update')

    const workspace = await editWorkspace(opened?.id ?? '', { widget: 'search', query: 'report' })

    expect(workspace).toEqual({ id: opened?.id, version: 2, widget: 'search', query: 'report', results: expect.any(Array) })
    expect(workspace.results.map(({ title }) => title)).toContain('Annual Report 2025')
  })

  it('is a plain request to the Workspace at the base URL, not a Question', async () => {
    const answer: OpenWorkspace = { id: 'w1', version: 2, widget: 'search', query: 'report', results: [annualReport] }
    const network = toServerAnswering(answer)
    const { editWorkspace } = assistantApi('http://localhost:4000/assistant/', network)

    expect(await editWorkspace('w1', { widget: 'search', query: 'report' })).toEqual(answer)

    const [url, init] = network.mock.calls[0]
    expect(url).toBe('http://localhost:4000/assistant/workspaces/w1')
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({ widget: 'search', query: 'report' })
  })

  it('fails when the Assistant API fails', async () => {
    const { editWorkspace } = assistantApi('/api/assistant', failing)

    await expect(editWorkspace('w1', { widget: 'search', query: 'report' })).rejects.toThrow('500')
  })
})

describe('Conversations', () => {
  it('a new conversation gets its own address: the mock lists the Conversation the first Question made, with its title', async () => {
    const { ask, listConversations } = assistantApi('/api/assistant', toMock)
    const [start] = await all(ask('search for policy', undefined))

    expect((await listConversations())[0]).toEqual({ id: start.type === 'conversation.start' && start.id, title: 'search for policy' })
  })

  it('reloading a conversation: the mock gives back its Turns and its Workspace', async () => {
    const { ask, getConversation } = assistantApi('/api/assistant', toMock)
    const [start] = await all(ask('search for policy', undefined))
    const id = start.type === 'conversation.start' ? start.id : ''

    expect(await getConversation(id)).toEqual({
      id,
      title: 'search for policy',
      turns: [{ question: 'search for policy', parts: [{ type: 'text', text: 'I found 5 documents for "policy".' }] }],
      workspace: expect.objectContaining({ version: 1, widget: 'search', query: 'policy' }),
    })
  })

  it('a Conversation where the assistant opened no Widget has nothing in its Workspace', async () => {
    const { ask, getConversation } = assistantApi('/api/assistant', toMock)
    const [start] = await all(ask('hello', undefined))

    expect((await getConversation(start.type === 'conversation.start' ? start.id : ''))?.workspace).toBeUndefined()
  })

  it('lists and opens Conversations at the base URL it is given', async () => {
    const network = toServerAnswering([{ id: 'c1', title: 'search for policy' }])
    const { listConversations, getConversation } = assistantApi('http://localhost:4000/assistant/', network)

    expect(await listConversations()).toEqual([{ id: 'c1', title: 'search for policy' }])
    await getConversation('c 1')

    expect(network.mock.calls.map(([url, init]) => [url, init?.method ?? 'GET'])).toEqual([
      ['http://localhost:4000/assistant/conversations', 'GET'],
      ['http://localhost:4000/assistant/conversations/c%201', 'GET'],
    ])
  })

  it('unknown conversation: gives back nothing for a Conversation the API does not know', async () => {
    const { getConversation } = assistantApi('/api/assistant', toMock)

    expect(await getConversation('nope')).toBeUndefined()
  })

  it('History fails to load: listing and opening fail when the Assistant API fails', async () => {
    const { listConversations, getConversation } = assistantApi('/api/assistant', failing)

    await expect(listConversations()).rejects.toThrow('500')
    await expect(getConversation('c1')).rejects.toThrow('500')
  })

  it('renaming: the mock answers with the new title, and lists the Conversation with it', async () => {
    const { ask, listConversations, renameConversation } = assistantApi('/api/assistant', toMock)
    const [start] = await all(ask('search for policy', undefined))
    const id = start.type === 'conversation.start' ? start.id : ''

    expect(await renameConversation(id, 'Policy review')).toEqual({ id, title: 'Policy review' })
    expect((await listConversations())[0]).toEqual({ id, title: 'Policy review' })
  })

  it('deleting a conversation: the mock no longer knows it', async () => {
    const { ask, getConversation, deleteConversation } = assistantApi('/api/assistant', toMock)
    const [start] = await all(ask('search for policy', undefined))
    const id = start.type === 'conversation.start' ? start.id : ''

    await deleteConversation(id)

    expect(await getConversation(id)).toBeUndefined()
  })

  it('renames and deletes Conversations at the base URL it is given', async () => {
    const network = vi.fn<typeof fetch>(async (_url, init) =>
      init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ id: 'c 1', title: 'Policy review' }),
    )
    const { renameConversation, deleteConversation } = assistantApi('http://localhost:4000/assistant/', network)

    await renameConversation('c 1', 'Policy review')
    await deleteConversation('c 1')

    expect(network.mock.calls.map(([url, init]) => [url, init?.method, init?.body])).toEqual([
      ['http://localhost:4000/assistant/conversations/c%201', 'PATCH', JSON.stringify({ title: 'Policy review' })],
      ['http://localhost:4000/assistant/conversations/c%201', 'DELETE', undefined],
    ])
  })

  it('rename or delete fails: both fail when the Assistant API fails', async () => {
    const { renameConversation, deleteConversation } = assistantApi('/api/assistant', failing)

    await expect(renameConversation('c1', 'Policy review')).rejects.toThrow('500')
    await expect(deleteConversation('c1')).rejects.toThrow('500')
  })
})
