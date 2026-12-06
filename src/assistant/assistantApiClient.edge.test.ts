import { describe, expect, it, vi } from 'vitest'
import type { AssistantEvent, OpenWorkspace } from './assistant.logic'
import type { FoundDocument } from '../search/search.logic'
import { assistantApiClient } from './assistantApiClient.edge'
import { eventStream } from './serverSentEvents.logic'

const annualReport: FoundDocument = { id: '6', title: 'Annual Report 2025', type: 'Report', snippet: 'Revenue.' }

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
  it('sends the id of the Conversation the Question is in, once the API made it', async () => {
    const network = toServerSending([{ type: 'message.end' }])
    const { ask } = assistantApiClient('http://localhost:4000/assistant', network)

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
    const { ask } = assistantApiClient('http://localhost:4000/assistant', network)

    const events = await all(ask('hello', undefined))

    expect(events).toEqual(reply)
    const [url, init] = network.mock.calls[0]
    expect(url).toBe('http://localhost:4000/assistant/questions')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ question: 'hello' })
  })

  it('sends a snapshot of the open Workspace, with the id the API gave it and the version the user saw, with the Question', async () => {
    const network = toServerSending([{ type: 'message.end' }])
    const { ask } = assistantApiClient('http://localhost:4000/assistant', network)

    await all(ask('what am I looking at?', { id: 'w1', version: 2, widget: 'search', query: 'report', results: [annualReport] }))

    expect(JSON.parse(String(network.mock.calls[0][1]?.body))).toEqual({
      question: 'what am I looking at?',
      workspace: { id: 'w1', version: 2, widget: 'search', query: 'report', results: [annualReport] },
    })
  })

  it('asks the same address when the base URL ends in a slash', async () => {
    const network = toServerSending([{ type: 'message.end' }])
    const { ask } = assistantApiClient('http://localhost:4000/assistant/', network)

    await all(ask('hello', undefined))

    expect(network.mock.calls[0][0]).toBe('http://localhost:4000/assistant/questions')
  })

  it('stopping a reply cancels the request', async () => {
    const network = toServerSending([{ type: 'message.end' }])
    const { ask } = assistantApiClient('http://localhost:4000/assistant', network)
    const stopping = new AbortController()

    await all(ask('hello', undefined, undefined, stopping.signal))

    expect(network.mock.calls[0][1]?.signal).toBe(stopping.signal)
  })

  it('fails when the Assistant API fails', async () => {
    const { ask } = assistantApiClient('/api/assistant', failing)

    await expect(all(ask('hello', undefined))).rejects.toThrow('500')
  })
})

describe("the user's edit of the Workspace", () => {
  it('is a plain request to the Workspace at the base URL, not a Question', async () => {
    const answer: OpenWorkspace = { id: 'w1', version: 2, widget: 'search', query: 'report', results: [annualReport] }
    const network = toServerAnswering(answer)
    const { editWorkspace } = assistantApiClient('http://localhost:4000/assistant/', network)

    expect(await editWorkspace('w1', { widget: 'search', query: 'report' })).toEqual(answer)

    const [url, init] = network.mock.calls[0]
    expect(url).toBe('http://localhost:4000/assistant/workspaces/w1')
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({ widget: 'search', query: 'report' })
  })

  it('fails when the Assistant API fails', async () => {
    const { editWorkspace } = assistantApiClient('/api/assistant', failing)

    await expect(editWorkspace('w1', { widget: 'search', query: 'report' })).rejects.toThrow('500')
  })
})

describe('Conversations', () => {
  it('lists and opens Conversations at the base URL it is given', async () => {
    const network = toServerAnswering([{ id: 'c1', title: 'search for policy' }])
    const { listConversations, getConversation } = assistantApiClient('http://localhost:4000/assistant/', network)

    expect(await listConversations()).toEqual([{ id: 'c1', title: 'search for policy' }])
    await getConversation('c 1')

    expect(network.mock.calls.map(([url, init]) => [url, init?.method ?? 'GET'])).toEqual([
      ['http://localhost:4000/assistant/conversations', 'GET'],
      ['http://localhost:4000/assistant/conversations/c%201', 'GET'],
    ])
  })

  it('a Conversation the API sends with a null Workspace has nothing in its Workspace', async () => {
    const { getConversation } = assistantApiClient('/api/assistant', toServerAnswering({ id: 'c1', title: 'hello', turns: [], workspace: null }))

    expect(await getConversation('c1')).toEqual({ id: 'c1', title: 'hello', turns: [], workspace: undefined })
  })

  it('History fails to load: listing and opening fail when the Assistant API fails', async () => {
    const { listConversations, getConversation } = assistantApiClient('/api/assistant', failing)

    await expect(listConversations()).rejects.toThrow('500')
    await expect(getConversation('c1')).rejects.toThrow('500')
  })

  it('renames and deletes Conversations at the base URL it is given', async () => {
    const network = vi.fn<typeof fetch>(async (_url, init) =>
      init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ id: 'c 1', title: 'Policy review' }),
    )
    const { renameConversation, deleteConversation } = assistantApiClient('http://localhost:4000/assistant/', network)

    await renameConversation('c 1', 'Policy review')
    await deleteConversation('c 1')

    expect(network.mock.calls.map(([url, init]) => [url, init?.method, init?.body])).toEqual([
      ['http://localhost:4000/assistant/conversations/c%201', 'PATCH', JSON.stringify({ title: 'Policy review' })],
      ['http://localhost:4000/assistant/conversations/c%201', 'DELETE', undefined],
    ])
  })

  it('rename or delete fails: both fail when the Assistant API fails', async () => {
    const { renameConversation, deleteConversation } = assistantApiClient('/api/assistant', failing)

    await expect(renameConversation('c1', 'Policy review')).rejects.toThrow('500')
    await expect(deleteConversation('c1')).rejects.toThrow('500')
  })
})
