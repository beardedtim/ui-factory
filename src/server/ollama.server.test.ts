import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assistantEventTypes, type AssistantEvent, type OpenWorkspace } from '../core/assistant'
import type { Document } from '../core/search'
import { inMemoryStore, ownAssistantApi, type Engine } from './assistantApi.server'
import { documents } from './documents'
import { readEvents } from '../shared/serverSentEvents'
import { allOff, type DevSwitches } from './devSwitches.server'
import { assistantEngine } from './assistantEngine.server'
import { ollamaEngine, ollamaSettings } from './ollama.server'

// The app's own Assistant API, as the app puts it together, over the fixture documents, with these Dev switches and
// this Engine, with a fresh store for each test.
let store = inMemoryStore()
beforeEach(() => {
  store = inMemoryStore()
})
const api = (switches: DevSwitches, engine?: Engine) =>
  ownAssistantApi({ engine, documents, switches: () => switches, store })
const assistantApiQuestion = (request: Request, switches: DevSwitches, engine?: Engine) =>
  api(switches, engine).ask(request)
const assistantApiConversation = (id: string, switches: DevSwitches) => api(switches).getConversation(id)
const assistantApiConversations = (switches: DevSwitches) => api(switches).listConversations()
const assistantApiWorkspaceEdit = (request: Request, id: string, switches: DevSwitches) =>
  api(switches).editWorkspace(request, id)

// The Events in a response body from the Assistant API, as the client reads them.
const assistantEvents = (body: ReadableStream<Uint8Array>) => readEvents<AssistantEvent>(body, assistantEventTypes)

type ChatRequest = {
  model: string
  messages: { role: string; content: string; tool_calls?: unknown[]; tool_name?: string; thinking?: string }[]
  stream?: boolean
  tools?: { function: { name: string } }[]
}

// The fake Ollamas still running, stopped after each test.
const running: Server[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const server of running.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

type Answer = (response: ServerResponse, request: IncomingMessage, body: ChatRequest) => void

// A stand-in for Ollama's HTTP API, on a free port: it answers the first `POST /api/chat` with the first answer, the
// second with the second, and so on, the last answering every request after it, and keeps the body of every request it
// was sent.
async function fakeOllama(...answers: Answer[]) {
  const requests: ChatRequest[] = []
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      requests.push(JSON.parse(body))
      answers[Math.min(requests.length, answers.length) - 1](response, request, JSON.parse(body))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  running.push(server)
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests }
}

// One line of Ollama's streamed chat: more of the model's answer, or of its thinking.
const chunk = (message: { content?: string; thinking?: string }) =>
  JSON.stringify({ model: 'test-model', message: { role: 'assistant', content: '', ...message }, done: false }) + '\n'
// A line of Ollama's streamed chat in which the model calls a tool.
const toolCall = (name: string, args: Record<string, unknown>) =>
  JSON.stringify({
    model: 'test-model',
    message: { role: 'assistant', content: '', tool_calls: [{ id: `call_${name}`, function: { index: 0, name, arguments: args } }] },
    done: false,
  }) + '\n'
const done = JSON.stringify({ model: 'test-model', message: { role: 'assistant', content: '' }, done: true }) + '\n'

// Ollama streaming these lines, then the end of the answer.
const streaming =
  (...lines: string[]) =>
  (response: ServerResponse) => {
    response.writeHead(200, { 'content-type': 'application/x-ndjson' })
    for (const line of lines) response.write(line)
    response.end(done)
  }

// Ollama beginning to answer with these lines, then keeping the request open, as a model writing a long answer does.
// Resolves `closed` with whether the request was cancelled, once it is.
function answering(...lines: string[]) {
  let closed: (cancelled: boolean) => void = () => {}
  const cancelled = new Promise<boolean>((resolve) => (closed = resolve))
  const answer = (response: ServerResponse, request: IncomingMessage) => {
    response.writeHead(200, { 'content-type': 'application/x-ndjson' })
    response.flushHeaders()
    for (const line of lines) response.write(line)
    response.on('close', () => closed(request.destroyed))
  }
  return { answer, cancelled }
}

const question = (
  text: string,
  { conversation, workspace, signal }: { conversation?: string; workspace?: OpenWorkspace; signal?: AbortSignal } = {},
) =>
  new Request('http://localhost/api/assistant/questions', {
    method: 'POST',
    body: JSON.stringify({ question: text, conversation, workspace }),
    signal,
  })

// The Workspace as the last workspace.update of these Events left it.
const shownBy = (events: AssistantEvent[]) =>
  events.flatMap(({ type, ...workspace }) => (type === 'workspace.update' ? [workspace as OpenWorkspace] : [])).at(-1)!

async function eventsOf(response: Response) {
  const received: AssistantEvent[] = []
  for await (const event of assistantEvents(response.body!)) received.push(event)
  return received
}

// The id of the Conversation these Events started.
const startedBy = ([start]: AssistantEvent[]) => (start?.type === 'conversation.start' ? start.id : '')

const turnsOf = async (id: string) => (await assistantApiConversation(id, allOff).json()).turns

const engine = (url: string) => ollamaEngine({ url, model: 'test-model', systemPrompt: 'You are a test assistant.' })

describe('the Assistant API with the Ollama engine', () => {
  it("a real Reply: the model's answer streams in as the Reply's text", async () => {
    const ollama = await fakeOllama(
      streaming(chunk({ content: 'Pages ' }), chunk({ content: 'rest in ' }), chunk({ content: 'folders.' })),
    )

    const events = await eventsOf(
      await assistantApiQuestion(question('write a haiku about documents'), allOff, engine(ollama.url)),
    )

    expect(events).toEqual([
      { type: 'conversation.start', id: expect.any(String), title: 'write a haiku about documents' },
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'Pages ' },
      { type: 'text.delta', text: 'rest in ' },
      { type: 'text.delta', text: 'folders.' },
      { type: 'message.end' },
    ])
    expect(ollama.requests).toEqual([
      {
        model: 'test-model',
        stream: true,
        tools: expect.any(Array),
        messages: [
          { role: 'system', content: 'You are a test assistant.' },
          { role: 'user', content: 'write a haiku about documents' },
        ],
      },
    ])
  })

  it("the model's thinking shows: its thinking streams as Thinking, before the answer", async () => {
    const ollama = await fakeOllama(
      streaming(chunk({ thinking: 'A haiku is ' }), chunk({ thinking: '5-7-5.' }), chunk({ content: 'Pages rest.' })),
    )

    const events = await eventsOf(await assistantApiQuestion(question('write a haiku'), allOff, engine(ollama.url)))

    expect(events.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'thinking.delta', text: 'A haiku is ' },
      { type: 'thinking.delta', text: '5-7-5.' },
      { type: 'text.delta', text: 'Pages rest.' },
      { type: 'message.end' },
    ])
  })

  it("the model remembers the Conversation: it is given each earlier Question and its Reply's text, not its thinking", async () => {
    const ollama = await fakeOllama(streaming(chunk({ thinking: 'A name.' }), chunk({ content: 'Hello, Sam!' })))
    const id = startedBy(await eventsOf(await assistantApiQuestion(question('my name is Sam'), allOff, engine(ollama.url))))

    await eventsOf(await assistantApiQuestion(question('what is my name?', { conversation: id }), allOff, engine(ollama.url)))

    expect(ollama.requests[1].messages).toEqual([
      { role: 'system', content: 'You are a test assistant.' },
      { role: 'user', content: 'my name is Sam' },
      { role: 'assistant', content: 'Hello, Sam!' },
      { role: 'user', content: 'what is my name?' },
    ])
  })

  it('a reopened Conversation is the same: each Turn keeps its thinking and text', async () => {
    const ollama = await fakeOllama(
      streaming(
        chunk({ thinking: 'Short ' }),
        chunk({ thinking: 'one.' }),
        chunk({ content: 'Pages ' }),
        chunk({ content: 'rest.' }),
      ),
    )

    const id = startedBy(await eventsOf(await assistantApiQuestion(question('write a haiku'), allOff, engine(ollama.url))))

    expect(await turnsOf(id)).toEqual([
      {
        question: 'write a haiku',
        parts: [
          { type: 'thinking', text: 'Short one.' },
          { type: 'text', text: 'Pages rest.' },
        ],
      },
    ])
  })

  it("Ollama is not running: the Question fails, naming Ollama's address, in the server log too, and makes no Conversation", async () => {
    const stopped = await fakeOllama(streaming())
    running.splice(0).forEach((server) => server.close())
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const before = await assistantApiConversations(allOff).json()

    const response = await assistantApiQuestion(question('hello'), allOff, engine(stopped.url))

    expect(response.status).toBe(500)
    expect(await response.text()).toBe(`Assistant failed: Ollama is not reachable at ${stopped.url}`)
    expect(log).toHaveBeenCalledWith(`Assistant failed: Ollama is not reachable at ${stopped.url}`)
    expect(await assistantApiConversations(allOff).json()).toEqual(before)
  })

  it('the model is not pulled: the Question fails, naming the model, in the server log too', async () => {
    const ollama = await fakeOllama((response) => {
      response.writeHead(404, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: "model 'test-model' not found" }))
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await assistantApiQuestion(question('hello'), allOff, engine(ollama.url))

    const cause = `Assistant failed: Ollama refused model "test-model": model 'test-model' not found`
    expect(response.status).toBe(500)
    expect(await response.text()).toBe(cause)
    expect(log).toHaveBeenCalledWith(cause)
  })

  it('Ollama breaks mid-Reply: the stream breaks after the partial Reply, which is not kept, and the server log says so', async () => {
    const ollama = await fakeOllama((response) => {
      response.writeHead(200, { 'content-type': 'application/x-ndjson' })
      response.write(chunk({ content: 'Pages ' }), () => setTimeout(() => response.destroy(), 50))
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const received: AssistantEvent[] = []

    const body = (await assistantApiQuestion(question('hello'), allOff, engine(ollama.url))).body!
    const reading = (async () => {
      for await (const event of assistantEvents(body)) received.push(event)
    })()

    await expect(reading).rejects.toThrow()
    expect(received.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'Pages ' },
    ])
    expect(await turnsOf(startedBy(received))).toEqual([])
    expect(log).toHaveBeenCalledWith(
      'Assistant broke mid-Reply: Ollama stopped before the Reply was complete (terminated)',
    )
  })

  it('Stop stops the model: cancelling the Reply cancels the request to Ollama', async () => {
    const { answer, cancelled } = answering(chunk({ content: 'Filing is ' }))
    const ollama = await fakeOllama(answer)
    const body = (await assistantApiQuestion(question('write 500 words about filing'), allOff, engine(ollama.url))).body!
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let received = ''

    while (!received.includes('event: text.delta')) received += decoder.decode((await reader.read()).value)
    await reader.cancel()

    expect(await cancelled).toBe(true)
  })

  it('Stop stops the model before it says anything: the request going away cancels the request to Ollama', async () => {
    const { answer, cancelled } = answering()
    const ollama = await fakeOllama(answer)
    const stop = new AbortController()
    const asked = question('write 500 words about filing', { signal: stop.signal })
    const reader = (await assistantApiQuestion(asked, allOff, engine(ollama.url))).body!.getReader()
    await reader.read()
    reader.read().catch(() => {})

    stop.abort()

    expect(await cancelled).toBe(true)
  })

  it('Stop stops the model before it begins: the request going away cancels the request to Ollama, and is no failure', async () => {
    let closed: (cancelled: boolean) => void = () => {}
    const cancelled = new Promise<boolean>((resolve) => (closed = resolve))
    // Ollama loading the model: it has not answered yet.
    const ollama = await fakeOllama((response, request) => response.on('close', () => closed(request.destroyed)))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const stop = new AbortController()
    const asking = assistantApiQuestion(question('hello', { signal: stop.signal }), allOff, engine(ollama.url))
    await vi.waitFor(() => expect(ollama.requests).toHaveLength(1))

    stop.abort()

    expect(await cancelled).toBe(true)
    await asking
    expect(log).not.toHaveBeenCalled()
  })

  it("the model's answer arrives whole, however Ollama's lines are split on the way", async () => {
    const line = chunk({ content: 'Café notes.' })
    const bytes = new TextEncoder().encode(line)
    const middle = bytes.indexOf(0xc3) + 1
    const ollama = await fakeOllama((response) => {
      response.writeHead(200, { 'content-type': 'application/x-ndjson' })
      response.write(bytes.slice(0, middle), () =>
        setTimeout(() => response.end(Buffer.concat([bytes.slice(middle), Buffer.from(done)])), 50),
      )
    })

    const events = await eventsOf(await assistantApiQuestion(question('hello'), allOff, engine(ollama.url)))

    expect(events.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'Café notes.' },
      { type: 'message.end' },
    ])
  })

  it('the switch that fails every request still works, without asking Ollama', async () => {
    const ollama = await fakeOllama(streaming(chunk({ content: 'Hi.' })))
    const fails = { ...allOff, 'assistant.fails': true }

    const response = await assistantApiQuestion(question('hello'), fails, engine(ollama.url))

    expect(response.status).toBe(500)
    expect(ollama.requests).toEqual([])
  })
})

describe('the real model looks things up and shows searches', () => {
  it('looking up to answer: a lookup shows as a step, its documents go to the model only, and the Workspace does not change', async () => {
    const ollama = await fakeOllama(
      streaming(toolCall('search_documents', { query: 'travel policy' })),
      streaming(chunk({ content: 'Book trains and hotels.' })),
    )

    const events = await eventsOf(
      await assistantApiQuestion(question('what does our travel policy say?'), allOff, engine(ollama.url)),
    )

    expect(events.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'step.start', id: expect.any(String), title: 'Searching for "travel policy"' },
      {
        type: 'step.end',
        id: expect.any(String),
        title: 'Searched for "travel policy" · 1 document',
        detail: ['Travel Guidelines'],
      },
      { type: 'text.delta', text: 'Book trains and hotels.' },
      { type: 'message.end' },
    ])
    expect(ollama.requests[0].tools?.map(({ function: { name } }) => name)).toEqual(['search_documents', 'show_search'])
    expect(ollama.requests[1].messages.slice(2)).toEqual([
      {
        role: 'assistant',
        content: '',
        tool_calls: [{ id: 'call_search_documents', function: { index: 0, name: 'search_documents', arguments: { query: 'travel policy' } } }],
      },
      {
        role: 'tool',
        tool_name: 'search_documents',
        content: JSON.stringify([
          { title: 'Travel Guidelines', type: 'Guide', snippet: 'Booking trains and hotels in line with the travel policy.' },
        ]),
      },
    ])
    expect((await assistantApiConversation(startedBy(events), allOff).json()).workspace).toBeNull()
  })

  it("several lookups in one Reply: each shows as its own step, in order, with the model's text and thinking between them", async () => {
    const ollama = await fakeOllama(
      streaming(chunk({ thinking: 'Leave first.' }), toolCall('search_documents', { query: 'leave' })),
      streaming(
        chunk({ content: 'Found leave.' }),
        chunk({ thinking: 'Now pensions.' }),
        toolCall('search_documents', { query: 'pension' }),
      ),
      streaming(chunk({ content: 'Both found.' })),
    )

    const events = await eventsOf(
      await assistantApiQuestion(question('compare leave and pensions'), allOff, engine(ollama.url)),
    )

    expect(events.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'thinking.delta', text: 'Leave first.' },
      { type: 'step.start', id: expect.any(String), title: 'Searching for "leave"' },
      { type: 'step.end', id: expect.any(String), title: 'Searched for "leave" · 1 document', detail: ['Annual Leave Policy'] },
      { type: 'text.delta', text: 'Found leave.' },
      { type: 'thinking.delta', text: 'Now pensions.' },
      { type: 'step.start', id: expect.any(String), title: 'Searching for "pension"' },
      {
        type: 'step.end',
        id: expect.any(String),
        title: 'Searched for "pension" · 1 document',
        detail: ['Pension Scheme Update'],
      },
      { type: 'text.delta', text: 'Both found.' },
      { type: 'message.end' },
    ])
    expect(ollama.requests.map(({ messages }) => messages.at(-1)?.role)).toEqual(['user', 'tool', 'tool'])
  })

  it("showing a search: the Workspace opens Search with the model's Query and its results, and the Reply talks about it", async () => {
    const ollama = await fakeOllama(
      streaming(chunk({ content: 'Here they are.' }), toolCall('show_search', { query: 'report' })),
      streaming(chunk({ content: 'Five reports.' })),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine(ollama.url)))

    expect(events.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'Here they are.' },
      {
        type: 'workspace.update',
        id: expect.any(String),
        version: 1,
        widget: 'search',
        query: 'report',
        results: expect.any(Array),
      },
      { type: 'text.delta', text: '\n\nFive reports.' },
      { type: 'message.end' },
    ])
    const { workspace, turns } = await assistantApiConversation(startedBy(events), allOff).json()
    expect(workspace.results.map(({ title }: Document) => title)).toEqual([
      'Annual Report 2025',
      'Quarterly Sales Report',
      'Incident Report: Website Outage',
      'Security Awareness Training',
      'Accessibility Statement',
    ])
    expect(turns[0].parts).toEqual([{ type: 'text', text: 'Here they are.\n\nFive reports.' }])
    expect(ollama.requests[1].messages.at(-1)).toEqual({
      role: 'tool',
      tool_name: 'show_search',
      content: expect.stringContaining('The Workspace now shows Search for "report"'),
    })
  })

  it('showing a search: when the model thinks again after it, its text follows the Thinking with no blank line before it', async () => {
    const ollama = await fakeOllama(
      streaming(chunk({ content: 'Here they are.' }), toolCall('show_search', { query: 'report' })),
      streaming(chunk({ thinking: 'Name a few.' }), chunk({ content: 'Five reports.' })),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine(ollama.url)))

    expect(await turnsOf(startedBy(events))).toEqual([
      {
        question: 'show me the reports',
        parts: [
          { type: 'text', text: 'Here they are.' },
          { type: 'thinking', text: 'Name a few.' },
          { type: 'text', text: 'Five reports.' },
        ],
      },
    ])
  })

  it("showing a search after the user edited it: the user's search stays, and the model's is offered as a Proposal", async () => {
    let workspaceId = ''
    // Ollama is asked to answer the second Question: the user types "audit" in the Workspace before the model shows its
    // search.
    const edited = (response: ServerResponse) =>
      void assistantApiWorkspaceEdit(
        new Request('http://localhost', { method: 'PUT', body: JSON.stringify({ widget: 'search', query: 'audit' }) }),
        workspaceId,
        allOff,
      ).then(() => streaming(toolCall('show_search', { query: 'policy' }))(response))
    const ollama = await fakeOllama(
      streaming(toolCall('show_search', { query: 'report' })),
      streaming(chunk({ content: 'Reports.' })),
      edited,
      streaming(chunk({ content: 'Policies.' })),
    )
    const first = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine(ollama.url)))
    const reports = shownBy(first)
    workspaceId = reports.id

    const events = await eventsOf(
      await assistantApiQuestion(
        question('show me the policies', { conversation: startedBy(first), workspace: reports }),
        allOff,
        engine(ollama.url),
      ),
    )

    expect(events).toContainEqual({
      type: 'workspace.proposal',
      id: reports.id,
      widget: 'search',
      query: 'policy',
      results: expect.any(Array),
    })
    expect(events.map(({ type }) => type)).not.toContain('workspace.update')
    expect((await assistantApiConversation(startedBy(first), allOff).json()).workspace).toMatchObject({
      version: 2,
      query: 'audit',
    })
    expect(ollama.requests[3].messages.at(-1)?.content).toContain('is offered to them as a suggestion they can apply or dismiss')
  })

  it('only one search shown per Reply: the Workspace keeps the first, and the model is told and goes on answering', async () => {
    const ollama = await fakeOllama(
      streaming(toolCall('show_search', { query: 'report' })),
      streaming(toolCall('show_search', { query: 'policy' })),
      streaming(chunk({ content: 'Here are the reports.' })),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me everything'), allOff, engine(ollama.url)))

    expect(events.filter(({ type }) => type.startsWith('workspace.'))).toEqual([
      expect.objectContaining({ type: 'workspace.update', query: 'report' }),
    ])
    expect(events.at(-2)).toEqual({ type: 'text.delta', text: 'Here are the reports.' })
    expect(ollama.requests[2].messages.at(-1)).toEqual({
      role: 'tool',
      tool_name: 'show_search',
      content: expect.stringContaining('you already showed Search for "report"'),
    })
  })

  it('what am I looking at: the model is told what the Workspace shows, its Query and its documents', async () => {
    const ollama = await fakeOllama(
      streaming(toolCall('show_search', { query: 'risk' })),
      streaming(chunk({ content: 'The risk register.' })),
      streaming(chunk({ content: 'You are looking at the risk register.' })),
    )
    const first = await eventsOf(await assistantApiQuestion(question('show me risks'), allOff, engine(ollama.url)))

    await eventsOf(
      await assistantApiQuestion(
        question('what am I looking at?', { conversation: startedBy(first), workspace: shownBy(first) }),
        allOff,
        engine(ollama.url),
      ),
    )

    expect(ollama.requests[2].messages[0].content).toBe(
      'You are a test assistant.\n\nThe Workspace beside the chat shows Search for "risk", which finds: ' +
        '[{"title":"Risk Register","type":"Report","snippet":"The top risks to the business and who owns each one."}]',
    )
  })

  it('follow-ups know earlier lookups: earlier Turns are replayed with their tool calls and full results, without thinking', async () => {
    const ollama = await fakeOllama(
      streaming(chunk({ thinking: 'Look it up.' }), toolCall('search_documents', { query: 'travel policy' })),
      streaming(chunk({ thinking: 'One guide.' }), chunk({ content: 'Book trains.' })),
      streaming(chunk({ content: 'Travel Guidelines.' })),
    )
    const first = await eventsOf(
      await assistantApiQuestion(question('what does our travel policy say?'), allOff, engine(ollama.url)),
    )

    await eventsOf(
      await assistantApiQuestion(
        question('which of those is newest?', { conversation: startedBy(first) }),
        allOff,
        engine(ollama.url),
      ),
    )

    expect(ollama.requests[2].messages.slice(1)).toEqual([
      { role: 'user', content: 'what does our travel policy say?' },
      {
        role: 'assistant',
        content: '',
        tool_calls: [{ id: 'call_search_documents', function: { index: 0, name: 'search_documents', arguments: { query: 'travel policy' } } }],
      },
      {
        role: 'tool',
        tool_name: 'search_documents',
        content: JSON.stringify([
          { title: 'Travel Guidelines', type: 'Guide', snippet: 'Booking trains and hotels in line with the travel policy.' },
        ]),
      },
      { role: 'assistant', content: 'Book trains.' },
      { role: 'user', content: 'which of those is newest?' },
    ])
  })

  it('too many lookups: after 8 steps no more appear, and the model is told to answer with what it has, without tools', async () => {
    const lookingUpUntilStopped: Answer = (response, _request, body) =>
      body.tools
        ? streaming(toolCall('search_documents', { query: 'policy' }))(response)
        : streaming(chunk({ content: 'Here is what I have.' }))(response)
    const ollama = await fakeOllama(lookingUpUntilStopped)

    const events = await eventsOf(await assistantApiQuestion(question('look up everything'), allOff, engine(ollama.url)))

    expect(events.filter(({ type }) => type === 'step.end')).toHaveLength(8)
    expect(events.at(-2)).toEqual({ type: 'text.delta', text: 'Here is what I have.' })
    expect(ollama.requests).toHaveLength(9)
    expect(ollama.requests[8].messages.at(-1)?.content).toContain('answer now with what you have')
  })

  it('too many lookups: a search shown is no step, so a Reply that shows one still makes 8 lookups', async () => {
    const lookingUpUntilStopped: Answer = (response, _request, body) =>
      body.tools
        ? streaming(toolCall('search_documents', { query: 'policy' }))(response)
        : streaming(chunk({ content: 'Here is what I have.' }))(response)
    const ollama = await fakeOllama(streaming(toolCall('show_search', { query: 'report' })), lookingUpUntilStopped)

    const events = await eventsOf(await assistantApiQuestion(question('show and tell'), allOff, engine(ollama.url)))

    expect(events.filter(({ type }) => type === 'workspace.update')).toHaveLength(1)
    expect(events.filter(({ type }) => type === 'step.end')).toHaveLength(8)
    expect(events.at(-2)).toEqual({ type: 'text.delta', text: 'Here is what I have.' })
  })

  it('too many lookups: a model that calls tools once it has none is answered no more, and the Reply ends', async () => {
    const ollama = await fakeOllama(streaming(chunk({ content: 'More. ' }), toolCall('search_documents', { query: 'policy' })))

    const events = await eventsOf(await assistantApiQuestion(question('look up everything'), allOff, engine(ollama.url)))

    expect(events.filter(({ type }) => type === 'step.end')).toHaveLength(8)
    expect(events.at(-1)).toEqual({ type: 'message.end' })
    expect(ollama.requests).toHaveLength(9)
  })

  it('Ollama breaks after a lookup: the stream breaks after the step, the partial Reply is not kept, and the server log says so', async () => {
    const ollama = await fakeOllama(streaming(toolCall('search_documents', { query: 'travel' })), (response) => {
      response.writeHead(500, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: 'out of memory' }))
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const received: AssistantEvent[] = []

    const body = (await assistantApiQuestion(question('travel?'), allOff, engine(ollama.url))).body!
    const reading = (async () => {
      for await (const event of assistantEvents(body)) received.push(event)
    })()

    await expect(reading).rejects.toThrow()
    expect(received.slice(1).map(({ type }) => type)).toEqual(['message.start', 'step.start', 'step.end'])
    expect(await turnsOf(startedBy(received))).toEqual([])
    expect(log).toHaveBeenCalledWith('Assistant broke mid-Reply: Ollama refused model "test-model": out of memory')
  })

  it('Stop stops the model after a lookup: cancelling the Reply cancels the request to Ollama that follows it', async () => {
    const { answer, cancelled } = answering(chunk({ content: 'Travel is ' }))
    const ollama = await fakeOllama(streaming(toolCall('search_documents', { query: 'travel' })), answer)
    const body = (await assistantApiQuestion(question('travel?'), allOff, engine(ollama.url))).body!
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let received = ''

    while (!received.includes('event: text.delta')) received += decoder.decode((await reader.read()).value)
    await reader.cancel()

    expect(await cancelled).toBe(true)
    expect(ollama.requests).toHaveLength(2)
  })

  it('a lookup fails: the step shows as failed, the model is told, and still answers', async () => {
    const searchFails = { ...allOff, 'search.fails': true }
    const ollama = await fakeOllama(
      streaming(toolCall('search_documents', { query: 'travel policy' })),
      streaming(chunk({ content: 'I could not look that up.' })),
    )

    const events = await eventsOf(
      await assistantApiQuestion(question('what does our travel policy say?'), searchFails, engine(ollama.url)),
    )

    expect(events.slice(2)).toEqual([
      { type: 'step.start', id: expect.any(String), title: 'Searching for "travel policy"' },
      { type: 'step.end', id: expect.any(String), title: 'Search for "travel policy" failed', failed: true },
      { type: 'text.delta', text: 'I could not look that up.' },
      { type: 'message.end' },
    ])
    expect(ollama.requests[1].messages.at(-1)?.content).toContain('The search failed')
  })

  it('a shown search fails: nothing is shown, and the model is told and still answers', async () => {
    const searchFails = { ...allOff, 'search.fails': true }
    const ollama = await fakeOllama(
      streaming(toolCall('show_search', { query: 'report' })),
      streaming(chunk({ content: 'Searching failed.' })),
    )

    const events = await eventsOf(
      await assistantApiQuestion(question('show me the reports'), searchFails, engine(ollama.url)),
    )

    expect(events.slice(2)).toEqual([{ type: 'text.delta', text: 'Searching failed.' }, { type: 'message.end' }])
    expect(ollama.requests[1].messages.at(-1)?.content).toContain('The search failed, so nothing was shown')
  })

  it('the timeline is kept: a reopened Conversation shows each Reply as it was, and the Workspace the shown search, but never the model messages', async () => {
    const ollama = await fakeOllama(
      streaming(chunk({ thinking: 'Look.' }), toolCall('search_documents', { query: 'report' })),
      streaming(chunk({ content: 'Showing them.' }), toolCall('show_search', { query: 'report' })),
      streaming(chunk({ content: 'Done.' })),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine(ollama.url)))

    expect(events.map(({ type }) => type)).toEqual([
      'conversation.start',
      'message.start',
      'thinking.delta',
      'step.start',
      'step.end',
      'text.delta',
      'workspace.update',
      'text.delta',
      'message.end',
    ])
    const reopened = await assistantApiConversation(startedBy(events), allOff).json()
    expect(reopened.turns).toEqual([
      {
        question: 'show me the reports',
        parts: [
          { type: 'thinking', text: 'Look.' },
          {
            type: 'step',
            title: 'Searched for "report" · 5 documents',
            detail: [
              'Annual Report 2025',
              'Quarterly Sales Report',
              'Incident Report: Website Outage',
              'Security Awareness Training',
              'Accessibility Statement',
            ],
          },
          { type: 'text', text: 'Showing them.\n\nDone.' },
        ],
      },
    ])
    expect(reopened.workspace).toMatchObject({ widget: 'search', query: 'report' })
  })

  it("the model's own messages never reach the UI: not in the stream, nor in the reopened Conversation", async () => {
    const ollama = await fakeOllama(
      streaming(toolCall('search_documents', { query: 'travel policy' })),
      streaming(chunk({ content: 'Book trains.' })),
    )
    // Only the model is given a lookup's documents, such as this snippet: the user sees the Step and the titles.
    const given = 'Booking trains and hotels in line with the travel policy.'

    const stream = await (
      await assistantApiQuestion(question('what does our travel policy say?'), allOff, engine(ollama.url))
    ).text()

    expect(stream).toContain('Searched for \\"travel policy\\" · 1 document')
    expect(stream).not.toContain(given)
    const id = /"id":"([^"]+)","title":"what does our travel policy say\?"/.exec(stream)![1]
    expect(JSON.stringify(await assistantApiConversation(id, allOff).json())).not.toContain(given)
  })
})

describe('assistantEngine', () => {
  it('the script is still the default: no Engine without the ASSISTANT_ENGINE setting', () => {
    expect(assistantEngine({})).toBeUndefined()
  })

  it('ASSISTANT_ENGINE=ollama asks the model OLLAMA_MODEL names, at OLLAMA_URL, with the system prompt file', async () => {
    const ollama = await fakeOllama(streaming(chunk({ content: 'Hi.' })))
    const env = { ASSISTANT_ENGINE: 'ollama', OLLAMA_URL: ollama.url, OLLAMA_MODEL: 'some-model' }

    await eventsOf(await assistantApiQuestion(question('hello'), allOff, assistantEngine(env)))

    const systemPrompt = await readFile(new URL('./assistantSystemPrompt.md', import.meta.url), 'utf8')
    expect(ollama.requests[0].model).toBe('some-model')
    expect(ollama.requests[0].messages[0]).toEqual({ role: 'system', content: systemPrompt.trim() })
  })

  it('the winner is the default: with ASSISTANT_ENGINE=ollama and no OLLAMA_MODEL, the assistant asks ministral-3:14b (ADR 0004)', async () => {
    const ollama = await fakeOllama(streaming(chunk({ content: 'Hi.' })))
    const env = { ASSISTANT_ENGINE: 'ollama', OLLAMA_URL: ollama.url }

    await eventsOf(await assistantApiQuestion(question('hello'), allOff, assistantEngine(env)))

    expect(ollama.requests[0].model).toBe('ministral-3:14b')
  })

  it('Ollama is at http://localhost:11434, running ministral-3:14b, unless the settings say otherwise', () => {
    expect(ollamaSettings({})).toEqual({ url: 'http://localhost:11434', model: 'ministral-3:14b' })
  })
})
