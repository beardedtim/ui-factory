import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Asked, ModelSaid } from './askModel.logic'
import { askModelContract } from './askModel.logic.contract'
import {
  answering,
  breaking,
  chunk,
  done,
  fakeOpenAiChat,
  finished,
  refusing,
  scripted,
  streaming,
  toolCall,
} from './fakeOpenAiChat.edge'
import { openAiChat, type OpenAiChatSettings } from './openAiChat.edge'

afterEach(() => {
  vi.restoreAllMocks()
})

askModelContract('the OpenAI chat Adapter', async (script) => {
  const { url } = await fakeOpenAiChat(scripted(script))
  return openAiChat({ name: 'Ollama', url, model: 'test-model' })
})

// Not a real key: the tests never use the real one, nor the network.
const key = 'test-key-not-real'

// The Adapter for a fake Ollama at this address, unless the settings say otherwise.
const adapter = (url: string, settings: Partial<OpenAiChatSettings> = {}) =>
  openAiChat({ name: 'Ollama', url, model: 'test-model', ...settings })

// What the model is asked, unless the test says otherwise.
const asked = (more: Partial<Asked> = {}): Asked => ({
  messages: [{ role: 'user', content: 'hello' }],
  signal: new AbortController().signal,
  ...more,
})

// Everything the answer says, until it ends.
async function all(answer: AsyncIterable<ModelSaid>) {
  const said: ModelSaid[] = []
  for await (const piece of answer) said.push(piece)
  return said
}

describe('the OpenAI chat Adapter asks in the OpenAI chat format', () => {
  it('asks for the streamed chat completion under its address, with the messages, tool calls and results, and tools', async () => {
    const api = await fakeOpenAiChat(streaming(chunk({ content: 'Hi.' }), finished('stop')))

    await all(
      await adapter(api.url)(
        asked({
          messages: [
            { role: 'system', content: 'You are a test assistant.' },
            { role: 'user', content: 'travel?' },
            {
              role: 'assistant',
              content: '',
              thinking: 'Look it up.',
              toolCalls: [{ id: 'call_1', name: 'search_documents', arguments: { query: 'travel' } }],
            },
            { role: 'tool', callId: 'call_1', content: '[]' },
          ],
          tools: [{ name: 'search_documents', description: 'Look documents up.', parameters: { type: 'object' } }],
        }),
      ),
    )

    expect(api.requests).toEqual([
      {
        path: '/v1/chat/completions',
        model: 'test-model',
        stream: true,
        messages: [
          { role: 'system', content: 'You are a test assistant.' },
          { role: 'user', content: 'travel?' },
          {
            role: 'assistant',
            content: '',
            tool_calls: [
              { id: 'call_1', type: 'function', function: { name: 'search_documents', arguments: '{"query":"travel"}' } },
            ],
          },
          { role: 'tool', tool_call_id: 'call_1', content: '[]' },
        ],
        tools: [
          {
            type: 'function',
            function: { name: 'search_documents', description: 'Look documents up.', parameters: { type: 'object' } },
          },
        ],
      },
    ])
  })

  it('with a key and a token cap: sends the key as a bearer token, and the cap as max_tokens', async () => {
    const api = await fakeOpenAiChat(streaming(chunk({ content: 'Hi.' }), finished('stop')))

    await all(await adapter(api.url, { key, maxTokens: 100 })(asked()))

    expect(api.requests[0]).toMatchObject({ authorization: `Bearer ${key}`, max_tokens: 100 })
  })

  it('an address ending in / still asks /chat/completions under it', async () => {
    const api = await fakeOpenAiChat(streaming(chunk({ content: 'Hi.' }), finished('stop')))

    await all(await adapter(`${api.url}/`)(asked()))

    expect(api.requests[0].path).toBe('/v1/chat/completions')
  })
})

describe('the OpenAI chat Adapter reads the streamed answer', () => {
  it("Together's reasoning_content and Ollama's reasoning are both the model's thinking", async () => {
    const api = await fakeOpenAiChat(
      streaming(chunk({ reasoning_content: 'A haiku ' }), chunk({ reasoning: 'is 5-7-5.' }), finished('stop')),
    )

    expect(await all(await adapter(api.url)(asked()))).toEqual([
      { type: 'thinking', text: 'A haiku ' },
      { type: 'thinking', text: 'is 5-7-5.' },
    ])
  })

  it('two tool calls streamed interleaved: each comes whole, with its own id', async () => {
    const api = await fakeOpenAiChat(
      streaming(
        chunk({ tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'search_documents', arguments: '{"que' } }] }),
        chunk({ tool_calls: [{ index: 1, id: 'call_b', type: 'function', function: { name: 'search_documents', arguments: '{"query"' } }] }),
        chunk({ tool_calls: [{ index: 0, function: { arguments: 'ry":"travel"}' } }] }),
        chunk({ tool_calls: [{ index: 1, function: { arguments: ':"report"}' } }] }),
        finished('tool_calls'),
      ),
    )

    expect(await all(await adapter(api.url)(asked()))).toEqual([
      { type: 'tool call', id: 'call_a', name: 'search_documents', arguments: { query: 'travel' } },
      { type: 'tool call', id: 'call_b', name: 'search_documents', arguments: { query: 'report' } },
    ])
  })

  it('a tool call streamed without an index or an id is still used, under an id of its own', async () => {
    const api = await fakeOpenAiChat(
      streaming(
        chunk({ tool_calls: [{ type: 'function', function: { name: 'search_documents', arguments: '{"query":"travel"}' } }] }),
        finished('tool_calls'),
      ),
    )

    expect(await all(await adapter(api.url)(asked()))).toEqual([
      { type: 'tool call', id: 'call_0', name: 'search_documents', arguments: { query: 'travel' } },
    ])
  })

  it('a tool call whose arguments are not JSON is called with none', async () => {
    const api = await fakeOpenAiChat(
      streaming(chunk({ tool_calls: [{ index: 0, id: 'call_1', function: { name: 'show_search', arguments: '{"qu' } }] })),
    )

    expect(await all(await adapter(api.url)(asked()))).toEqual([
      { type: 'tool call', id: 'call_1', name: 'show_search', arguments: {} },
    ])
  })

  it("the answer arrives whole, however the stream's lines are split on the way", async () => {
    const bytes = new TextEncoder().encode(chunk({ content: 'Café notes.' }))
    const middle = bytes.indexOf(0xc3) + 1
    const api = await fakeOpenAiChat((response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.write(bytes.slice(0, middle), () =>
        setTimeout(() => response.end(Buffer.concat([bytes.slice(middle), Buffer.from(done)])), 50),
      )
    })

    expect(await all(await adapter(api.url)(asked()))).toEqual([{ type: 'text', text: 'Café notes.' }])
  })

  it('a runaway answer is capped: at the token cap the answer ends with what it has, without its tool calls, and the server log says so', async () => {
    const api = await fakeOpenAiChat(
      streaming(
        chunk({ content: 'Filing is an art.' }),
        ...toolCall('call_1', 'search_documents', { query: 'filing' }),
        finished('length'),
      ),
    )
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const said = await all(await adapter(api.url, { name: 'Together', maxTokens: 50 })(asked()))

    expect(said).toEqual([{ type: 'text', text: 'Filing is an art.' }])
    expect(log).toHaveBeenCalledWith('Together hit the token cap (50 tokens) for model "test-model": the Reply ends here')
  })
})

describe('the OpenAI chat Adapter names the system that failed', () => {
  it('not reachable: names the system and its address', async () => {
    const api = await fakeOpenAiChat(streaming())
    api.stop()

    await expect(adapter(api.url)(asked())).rejects.toThrow(`Ollama is not reachable at ${api.url}`)
  })

  it("the model is not pulled: names the system, the model, and the system's status and message", async () => {
    const api = await fakeOpenAiChat(refusing(404, "model 'test-model' not found"))

    await expect(adapter(api.url)(asked())).rejects.toThrow(
      `Ollama refused model "test-model": 404 Not Found: model 'test-model' not found`,
    )
  })

  it('a refusal never names the key', async () => {
    const api = await fakeOpenAiChat(refusing(401, `Invalid API key provided: ${key}`))

    await expect(adapter(api.url, { name: 'Together', key })(asked())).rejects.toThrow(
      'Together refused model "test-model": 401 Unauthorized: Invalid API key provided: [key]',
    )
  })

  it('a refusal whose error has no message says what the system sent, not [object Object]', async () => {
    const api = await fakeOpenAiChat((response) => {
      response.writeHead(429, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { type: 'rate_limit' } }))
    })

    await expect(adapter(api.url, { name: 'Together' })(asked())).rejects.toThrow(
      'Together refused model "test-model": 429 Too Many Requests: {"type":"rate_limit"}',
    )
  })

  it('the stream breaks mid-answer: the answer breaks, naming the system', async () => {
    const api = await fakeOpenAiChat(breaking(chunk({ content: 'Pages ' })))

    await expect(all(await adapter(api.url)(asked()))).rejects.toThrow(
      'Ollama stopped before the Reply was complete (terminated)',
    )
  })

  it('an error without a message, mid-answer, says what the system sent, not [object Object]', async () => {
    const api = await fakeOpenAiChat((response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.end(chunk({ content: 'Pages ' }) + `data: ${JSON.stringify({ error: { type: 'server_error' } })}\n\n`)
    })

    await expect(all(await adapter(api.url, { name: 'Together' })(asked()))).rejects.toThrow(
      'Together stopped before the Reply was complete ({"type":"server_error"})',
    )
  })
})

describe('the OpenAI chat Adapter stops', () => {
  it('leaving the answer unread cancels the request', async () => {
    const { answer, cancelled } = answering(chunk({ content: 'Filing is ' }))
    const api = await fakeOpenAiChat(answer)
    const said = (await adapter(api.url)(asked()))[Symbol.asyncIterator]()
    await said.next()

    await said.return?.()

    expect(await cancelled).toBe(true)
  })

  it('the signal aborting before the answer begins cancels the request, and is no failure of the system', async () => {
    let closed: (cancelled: boolean) => void = () => {}
    const cancelled = new Promise<boolean>((resolve) => (closed = resolve))
    // The model is loading: the system has not answered yet.
    const api = await fakeOpenAiChat((response, request) => response.on('close', () => closed(request.destroyed)))
    const stop = new AbortController()
    const asking = expect(adapter(api.url)(asked({ signal: stop.signal }))).rejects.toThrow('This operation was aborted')
    await vi.waitFor(() => expect(api.requests).toHaveLength(1))

    stop.abort()

    expect(await cancelled).toBe(true)
    await asking
  })
})
