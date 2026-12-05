import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assistantEventTypes, type AssistantEvent, type OpenWorkspace } from '../core/assistant'
import { inMemoryStore, ownAssistantApi, type Engine } from './assistantApi.server'
import { documents } from './documents'
import { assistantEngine } from './assistantEngine.server'
import { readEvents } from '../shared/serverSentEvents'
import { allOff, type DevSwitches } from './devSwitches.server'
import { togetherEngine, togetherSettings } from './together.server'

// The app's own Assistant API, as the app puts it together, over the fixture documents, with these Dev switches and
// this Engine, with a fresh store for each test.
let store = inMemoryStore()
beforeEach(() => {
  store = inMemoryStore()
})
const api = (switches: DevSwitches, engine?: Engine) =>
  ownAssistantApi({ engine, documents, switches: () => switches, store })
const assistantApiConversation = (id: string, switches: DevSwitches) => api(switches).getConversation(id)
const assistantApiQuestion = (request: Request, switches: DevSwitches, engine?: Engine) =>
  api(switches, engine).ask(request)

// The Events in a response body from the Assistant API, as the client reads them.
const assistantEvents = (body: ReadableStream<Uint8Array>) => readEvents<AssistantEvent>(body, assistantEventTypes)

// Not a real key: the tests never use the real one, nor the network.
const key = 'test-key-not-real'

type ChatRequest = {
  model: string
  max_tokens: number
  stream: boolean
  messages: { role: string; content: string; tool_calls?: unknown[]; tool_call_id?: string }[]
  tools?: { function: { name: string } }[]
}

// The fake Togethers still running, stopped after each test.
const running: Server[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const server of running.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

type Answer = (response: ServerResponse, request: IncomingMessage) => void

// A stand-in for Together's OpenAI-compatible API, on a free port: it answers the first `POST /chat/completions` with
// the first answer, the second with the second, and so on, the last answering every request after it, and keeps the
// path, authorization and body of every request it was sent.
async function fakeTogether(...answers: Answer[]) {
  const requests: (ChatRequest & { path: string; authorization?: string })[] = []
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      requests.push({ ...JSON.parse(body), path: request.url, authorization: request.headers.authorization })
      answers[Math.min(requests.length, answers.length) - 1](response, request)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  running.push(server)
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, requests }
}

// One event of Together's streamed chat completion: more of the model's answer, its reasoning, or a piece of a tool
// call, and why it finished, if it did.
const chunk = (delta: Record<string, unknown>, finish_reason: string | null = null) =>
  `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'test-model', choices: [{ index: 0, delta, finish_reason }] })}\n\n`
// A tool call, in two pieces, as Together streams it.
const toolCall = (id: string, name: string, args: Record<string, unknown>, index = 0) => {
  const json = JSON.stringify(args)
  return [
    chunk({ tool_calls: [{ index, id, type: 'function', function: { name, arguments: json.slice(0, 5) } }] }),
    chunk({ tool_calls: [{ index, function: { arguments: json.slice(5) } }] }),
  ]
}
const finished = (reason: string) => chunk({}, reason)
const done = 'data: [DONE]\n\n'

// Together streaming these events, then the end of the answer.
const streaming =
  (...events: string[]) =>
  (response: ServerResponse) => {
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const event of events) response.write(event)
    response.end(done)
  }

// Together refusing with this status and error message.
const refusing = (status: number, message: string) => (response: ServerResponse) => {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify({ id: 'x', error: { message, type: 'invalid_request_error' } }))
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

async function eventsOf(response: Response) {
  const received: AssistantEvent[] = []
  for await (const event of assistantEvents(response.body!)) received.push(event)
  return received
}

const startedBy = ([start]: AssistantEvent[]) => (start?.type === 'conversation.start' ? start.id : '')

const engine = (url: string, settings: { key?: string; maxTokens?: number } = {}) =>
  togetherEngine({ url, model: 'test-model', key, maxTokens: 100, systemPrompt: 'You are a test assistant.', ...settings })

describe('the Assistant API with the Together engine', () => {
  it("a real Reply: the model's reasoning streams as Thinking, then its answer as the Reply's text", async () => {
    const together = await fakeTogether(
      streaming(
        chunk({ role: 'assistant', reasoning_content: 'A haiku is ' }),
        chunk({ reasoning: '5-7-5.' }),
        chunk({ content: 'Pages ' }),
        chunk({ content: 'rest.' }),
        finished('stop'),
      ),
    )

    const events = await eventsOf(
      await assistantApiQuestion(question('write a haiku about documents'), allOff, engine(together.url)),
    )

    expect(events).toEqual([
      { type: 'conversation.start', id: expect.any(String), title: 'write a haiku about documents' },
      { type: 'message.start', id: expect.any(String) },
      { type: 'thinking.delta', text: 'A haiku is ' },
      { type: 'thinking.delta', text: '5-7-5.' },
      { type: 'text.delta', text: 'Pages ' },
      { type: 'text.delta', text: 'rest.' },
      { type: 'message.end' },
    ])
    expect(together.requests).toEqual([
      {
        path: '/v1/chat/completions',
        authorization: `Bearer ${key}`,
        model: 'test-model',
        max_tokens: 100,
        stream: true,
        tools: [
          expect.objectContaining({ type: 'function', function: expect.objectContaining({ name: 'search_documents' }) }),
          expect.objectContaining({ type: 'function', function: expect.objectContaining({ name: 'show_search' }) }),
        ],
        messages: [
          { role: 'system', content: 'You are a test assistant.' },
          { role: 'user', content: 'write a haiku about documents' },
        ],
      },
    ])
  })

  it('it looks documents up as Ollama does: a Step, and the model is asked again with its tool call and the result', async () => {
    const together = await fakeTogether(
      streaming(...toolCall('call_1', 'search_documents', { query: 'travel' }), finished('tool_calls')),
      streaming(chunk({ content: 'See the Travel Guidelines.' }), finished('stop')),
    )

    const events = await eventsOf(
      await assistantApiQuestion(question('what does our travel policy say?'), allOff, engine(together.url)),
    )

    expect(events.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'step.start', id: expect.any(String), title: 'Searching for "travel"' },
      {
        type: 'step.end',
        id: expect.any(String),
        title: 'Searched for "travel" · 1 document',
        detail: ['Travel Guidelines'],
      },
      { type: 'text.delta', text: 'See the Travel Guidelines.' },
      { type: 'message.end' },
    ])
    expect(together.requests[1].messages.slice(2)).toEqual([
      {
        role: 'assistant',
        content: '',
        tool_calls: [
          { id: 'call_1', type: 'function', function: { name: 'search_documents', arguments: '{"query":"travel"}' } },
        ],
      },
      { role: 'tool', tool_call_id: 'call_1', content: expect.stringContaining('Travel Guidelines') },
    ])
  })

  it('it shows a search as Ollama does: the Workspace opens Search for the Query', async () => {
    const together = await fakeTogether(
      streaming(...toolCall('call_1', 'show_search', { query: 'report' }), finished('tool_calls')),
      streaming(chunk({ content: 'Here are the reports.' }), finished('stop')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine(together.url)))

    expect(events).toContainEqual(expect.objectContaining({ type: 'workspace.update', widget: 'search', query: 'report' }))
  })

  it('it remembers the Conversation as Ollama does: a follow-up is given the earlier tool calls and results', async () => {
    const together = await fakeTogether(
      streaming(...toolCall('call_1', 'search_documents', { query: 'report' }), finished('tool_calls')),
      streaming(chunk({ content: 'Two reports.' }), finished('stop')),
    )
    const id = startedBy(
      await eventsOf(await assistantApiQuestion(question('what reports are there?'), allOff, engine(together.url))),
    )

    await eventsOf(
      await assistantApiQuestion(question('which of those is newest?', { conversation: id }), allOff, engine(together.url)),
    )

    expect(together.requests[2].messages.slice(1)).toEqual([
      { role: 'user', content: 'what reports are there?' },
      {
        role: 'assistant',
        content: '',
        tool_calls: [
          { id: 'call_1', type: 'function', function: { name: 'search_documents', arguments: '{"query":"report"}' } },
        ],
      },
      { role: 'tool', tool_call_id: 'call_1', content: expect.stringContaining('Annual Report') },
      { role: 'assistant', content: 'Two reports.' },
      { role: 'user', content: 'which of those is newest?' },
    ])
  })

  it('the key is missing: the Question fails without calling Together, and the server log says the key is not set', async () => {
    const together = await fakeTogether(streaming(chunk({ content: 'Hi.' })))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await assistantApiQuestion(question('hello'), allOff, engine(together.url, { key: undefined }))

    expect(response.status).toBe(500)
    expect(await response.text()).toBe('Assistant failed: TOGETHER_API_KEY is not set')
    expect(log).toHaveBeenCalledWith('Assistant failed: TOGETHER_API_KEY is not set')
    expect(together.requests).toEqual([])
  })

  it("Together refuses: the Question fails, and the server log names Together's status and message, but never the key", async () => {
    const together = await fakeTogether(refusing(401, `Invalid API key provided: ${key}`))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await assistantApiQuestion(question('hello'), allOff, engine(together.url))

    const cause = 'Assistant failed: Together refused model "test-model": 401 Unauthorized: Invalid API key provided: [key]'
    expect(response.status).toBe(500)
    expect(await response.text()).toBe(cause)
    expect(log).toHaveBeenCalledWith(cause)
  })

  it('Together is not reachable: the Question fails, naming its address', async () => {
    const stopped = await fakeTogether(streaming())
    running.splice(0).forEach((server) => server.close())
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await assistantApiQuestion(question('hello'), allOff, engine(stopped.url))

    expect(await response.text()).toBe(`Assistant failed: Together is not reachable at ${stopped.url}`)
  })

  it('Together breaks mid-Reply: the stream breaks after the partial Reply, and the server log says so', async () => {
    const together = await fakeTogether((response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.write(chunk({ content: 'Pages ' }), () => setTimeout(() => response.destroy(), 50))
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const received: AssistantEvent[] = []

    const body = (await assistantApiQuestion(question('hello'), allOff, engine(together.url))).body!
    const reading = (async () => {
      for await (const event of assistantEvents(body)) received.push(event)
    })()

    await expect(reading).rejects.toThrow()
    expect(received.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'Pages ' },
    ])
    expect(log).toHaveBeenCalledWith(
      'Assistant broke mid-Reply: Together stopped before the Reply was complete (terminated)',
    )
  })

  it('Stop stops the model: cancelling the Reply cancels the request to Together', async () => {
    let closed: (cancelled: boolean) => void = () => {}
    const cancelled = new Promise<boolean>((resolve) => (closed = resolve))
    const together = await fakeTogether((response, request) => {
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.write(chunk({ content: 'Filing is ' }))
      response.on('close', () => closed(request.destroyed))
    })
    const body = (await assistantApiQuestion(question('write 500 words about filing'), allOff, engine(together.url))).body!
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let received = ''

    while (!received.includes('event: text.delta')) received += decoder.decode((await reader.read()).value)
    await reader.cancel()

    expect(await cancelled).toBe(true)
  })

  it('a runaway answer is capped: at the token cap the Reply ends with what it has, and the server log says so', async () => {
    const together = await fakeTogether(
      streaming(
        chunk({ content: 'Filing is an art.' }),
        ...toolCall('call_1', 'search_documents', { query: 'filing' }),
        finished('length'),
      ),
    )
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const events = await eventsOf(
      await assistantApiQuestion(question('write 500 words about filing'), allOff, engine(together.url, { maxTokens: 50 })),
    )

    expect(events.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'Filing is an art.' },
      { type: 'message.end' },
    ])
    expect(together.requests).toHaveLength(1)
    expect(log).toHaveBeenCalledWith('Together hit the token cap (50 tokens) for model "test-model": the Reply ends here')
  })

  it('the switch that fails every request still works, without calling Together', async () => {
    const together = await fakeTogether(streaming(chunk({ content: 'Hi.' })))
    const fails = { ...allOff, 'assistant.fails': true }

    const response = await assistantApiQuestion(question('hello'), fails, engine(together.url))

    expect(response.status).toBe(500)
    expect(await response.text()).toBe('Assistant failed: assistant.fails is on in config/dev.yaml')
    expect(together.requests).toEqual([])
  })

  it('the key never reaches the UI: not in the stream, nor in the reopened Conversation', async () => {
    const together = await fakeTogether(
      streaming(...toolCall('call_1', 'search_documents', { query: 'travel' }), finished('tool_calls')),
      streaming(chunk({ content: 'Done.' }), finished('stop')),
    )

    const stream = await (await assistantApiQuestion(question('travel?'), allOff, engine(together.url))).text()

    const id = /"id":"([^"]+)","title":"travel\?"/.exec(stream)![1]
    expect(stream).not.toContain(key)
    expect(JSON.stringify(await assistantApiConversation(id, allOff).json())).not.toContain(key)
  })
})

describe('the Together engine speaks OpenAI tool calls', () => {
  // The calls and tool results the model was given back in this request, after the system prompt and the Question.
  const toolMessages = (request: ChatRequest) => request.messages.filter(({ role }) => role !== 'system' && role !== 'user')

  it('two tool calls in one answer, streamed interleaved: both are used whole, and each result names its own call', async () => {
    const together = await fakeTogether(
      streaming(
        chunk({ tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'search_documents', arguments: '{"que' } }] }),
        chunk({ tool_calls: [{ index: 1, id: 'call_b', type: 'function', function: { name: 'search_documents', arguments: '{"query"' } }] }),
        chunk({ tool_calls: [{ index: 0, function: { arguments: 'ry":"travel"}' } }] }),
        chunk({ tool_calls: [{ index: 1, function: { arguments: ':"report"}' } }] }),
        finished('tool_calls'),
      ),
      streaming(chunk({ content: 'Done.' }), finished('stop')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('travel and reports?'), allOff, engine(together.url)))

    expect(events.filter(({ type }) => type === 'step.end').map((step) => 'title' in step && step.title)).toEqual([
      'Searched for "travel" · 1 document',
      expect.stringMatching(/^Searched for "report" · \d+ documents$/),
    ])
    expect(toolMessages(together.requests[1])).toEqual([
      {
        role: 'assistant',
        content: '',
        tool_calls: [
          { id: 'call_a', type: 'function', function: { name: 'search_documents', arguments: '{"query":"travel"}' } },
          { id: 'call_b', type: 'function', function: { name: 'search_documents', arguments: '{"query":"report"}' } },
        ],
      },
      { role: 'tool', tool_call_id: 'call_a', content: expect.stringContaining('Travel Guidelines') },
      { role: 'tool', tool_call_id: 'call_b', content: expect.stringContaining('Annual Report 2025') },
    ])
  })

  it('a tool call streamed without an index or an id is still used, and its result names the id it was given', async () => {
    const together = await fakeTogether(
      streaming(
        chunk({ tool_calls: [{ type: 'function', function: { name: 'search_documents', arguments: '{"query":"travel"}' } }] }),
        finished('tool_calls'),
      ),
      streaming(chunk({ content: 'Done.' }), finished('stop')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('travel?'), allOff, engine(together.url)))

    expect(events).toContainEqual(expect.objectContaining({ type: 'step.end', title: 'Searched for "travel" · 1 document' }))
    const [call, result] = toolMessages(together.requests[1])
    expect(call.tool_calls).toEqual([
      { id: expect.any(String), type: 'function', function: { name: 'search_documents', arguments: '{"query":"travel"}' } },
    ])
    expect(result).toEqual({ role: 'tool', tool_call_id: (call.tool_calls![0] as { id: string }).id, content: expect.any(String) })
  })

  it('a follow-up to a Turn kept without call ids: each earlier call and its result are given back with the same id', async () => {
    const together = await fakeTogether(
      streaming(
        chunk({ tool_calls: [{ index: 0, function: { name: 'search_documents', arguments: '{"query":"report"}' } }] }),
        finished('tool_calls'),
      ),
      streaming(chunk({ content: 'Reports.' }), finished('stop')),
    )
    const id = startedBy(await eventsOf(await assistantApiQuestion(question('reports?'), allOff, engine(together.url))))

    await eventsOf(await assistantApiQuestion(question('newest?', { conversation: id }), allOff, engine(together.url)))

    const [call, result, answer] = toolMessages(together.requests[2])
    const callId = (call.tool_calls![0] as { id: string }).id
    expect(callId).toEqual(expect.any(String))
    expect(result).toEqual({ role: 'tool', tool_call_id: callId, content: expect.stringContaining('Annual Report 2025') })
    expect(answer).toEqual({ role: 'assistant', content: 'Reports.' })
  })
})

describe('the Together engine on odd input', () => {
  it("an error without a message, mid-Reply, is logged as Together sent it, not as [object Object]", async () => {
    const together = await fakeTogether((response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.end(chunk({ content: 'Pages ' }) + `data: ${JSON.stringify({ error: { type: 'server_error' } })}\n\n`)
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await eventsOf(await assistantApiQuestion(question('hello'), allOff, engine(together.url))).catch(() => {})

    expect(log).toHaveBeenCalledWith(
      'Assistant broke mid-Reply: Together stopped before the Reply was complete ({"type":"server_error"})',
    )
  })

  it('a refusal whose error has no message is logged as Together sent it, not as [object Object]', async () => {
    const together = await fakeTogether((response) => {
      response.writeHead(429, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { type: 'rate_limit' } }))
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await assistantApiQuestion(question('hello'), allOff, engine(together.url))

    expect(await response.text()).toBe(
      'Assistant failed: Together refused model "test-model": 429 Too Many Requests: {"type":"rate_limit"}',
    )
  })

  it('a TOGETHER_URL ending in / still asks /chat/completions under it', async () => {
    const together = await fakeTogether(streaming(chunk({ content: 'Hi.' }), finished('stop')))

    await eventsOf(await assistantApiQuestion(question('hello'), allOff, engine(`${together.url}/`)))

    expect(together.requests[0].path).toBe('/v1/chat/completions')
  })

  it('TOGETHER_MAX_TOKENS that is not a positive whole number falls back to 16384', () => {
    expect(['0', '-5', '1.5', 'lots', ''].map((max) => togetherSettings({ TOGETHER_MAX_TOKENS: max }).maxTokens)).toEqual(
      [16384, 16384, 16384, 16384, 16384],
    )
  })
})

describe('assistantEngine with Together', () => {
  it('ASSISTANT_ENGINE=together asks the model TOGETHER_MODEL names, at TOGETHER_URL, with the key, the cap and the system prompt file', async () => {
    const together = await fakeTogether(streaming(chunk({ content: 'Hi.' }), finished('stop')))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const env = {
      ASSISTANT_ENGINE: 'together',
      TOGETHER_URL: together.url,
      TOGETHER_MODEL: 'some-model',
      TOGETHER_API_KEY: key,
      TOGETHER_MAX_TOKENS: '2048',
    }

    await eventsOf(await assistantApiQuestion(question('hello'), allOff, assistantEngine(env)))

    const systemPrompt = await readFile(new URL('./assistantSystemPrompt.md', import.meta.url), 'utf8')
    expect(together.requests[0]).toMatchObject({ model: 'some-model', max_tokens: 2048, authorization: `Bearer ${key}` })
    expect(together.requests[0].messages[0]).toEqual({ role: 'system', content: systemPrompt.trim() })
  })

  it('the server log names the Together engine and its model, and warns that Replies cost money', () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})

    assistantEngine({ ASSISTANT_ENGINE: 'together', TOGETHER_API_KEY: key })

    expect(log).toHaveBeenCalledWith(
      'Assistant engine: Together AI, model "zai-org/GLM-5.3-Flash". Every Reply costs money.',
    )
    expect(JSON.stringify(log.mock.calls)).not.toContain(key)
  })

  it('Together runs zai-org/GLM-5.3-Flash at api.together.xyz, capped at 16384 tokens a call, unless the settings say otherwise', () => {
    expect(togetherSettings({})).toEqual({
      url: 'https://api.together.xyz/v1',
      model: 'zai-org/GLM-5.3-Flash',
      key: undefined,
      maxTokens: 16384,
    })
  })
})
