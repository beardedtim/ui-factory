import { afterEach, describe, expect, it, vi } from 'vitest'
import { assistantEventTypes, type AssistantEvent } from './assistant.logic'
import { fixtureDocuments } from '../search/fixtureDocuments.edge'
import { chunk, fakeOpenAiChat, finished, streaming, toolCall } from './fakeOpenAiChat.edge'
import { inMemoryStore, ownAssistantApi } from './ownAssistantApi.logic'
import type { Engine } from './engine.logic'
import { allOff } from '../shell/devSwitches.logic'
import systemPrompt from './assistantSystemPrompt.logic.md?raw'
import { scriptEngine } from './scriptEngine.logic'
import { searchScript } from '../search/searchScript.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'
import searchGuidance from '../search/searchWidgetGuidance.logic.md?raw'
import { readEvents } from './serverSentEvents.logic'
import { assistantEngine, ollamaSettings, togetherSettings } from './assistantEngine.edge'

afterEach(() => {
  vi.restoreAllMocks()
})

// Not a real key: the tests never use the real one, nor the network.
const key = 'test-key-not-real'

// The app's own Assistant API, with this Engine, Search as its one Widget, every Dev switch off and a store of its own.
// Without an Engine named, the scripted Engine, as the app's wiring picks it.
const app = (engine?: Engine) =>
  ownAssistantApi({
    engine: engine ?? scriptEngine({ switches: () => allOff, scripts: [searchScript] }),
    widgets: () => [servedSearchWidget({ find: fixtureDocuments(), switches: allOff })],
    switches: () => allOff,
    store: inMemoryStore(),
  })

// What the model is given as its system prompt: the Assistant's own, then how to use Search's tools.
const systemPromptWithSearch = `${systemPrompt.trim()}\n\n${searchGuidance.trim()}`

const question = (text: string) =>
  new Request('http://localhost/api/assistant/questions', { method: 'POST', body: JSON.stringify({ question: text }) })

async function eventsOf(response: Response) {
  const received: AssistantEvent[] = []
  for await (const event of readEvents<AssistantEvent>(response.body!, assistantEventTypes)) received.push(event)
  return received
}

describe('the script is the default', () => {
  it('no Engine without the ASSISTANT_ENGINE setting', () => {
    expect(assistantEngine({})).toBeUndefined()
  })
})

describe('ASSISTANT_ENGINE=ollama', () => {
  it('asks the model OLLAMA_MODEL names, through the OpenAI chat format under OLLAMA_URL, with the system prompt file', async () => {
    const ollama = await fakeOpenAiChat(streaming(chunk({ content: 'Hi.' }), finished('stop')))
    const env = { ASSISTANT_ENGINE: 'ollama', OLLAMA_URL: ollama.url.replace(/\/v1$/, ''), OLLAMA_MODEL: 'some-model' }

    await eventsOf(await app(assistantEngine(env)).ask(question('hello')))

    expect(ollama.requests[0]).toMatchObject({ path: '/v1/chat/completions', model: 'some-model' })
    expect(ollama.requests[0].authorization).toBeUndefined()
    expect(ollama.requests[0].messages[0]).toEqual({ role: 'system', content: systemPromptWithSearch })
  })

  it('the winner is the default: with no OLLAMA_MODEL, the assistant asks ministral-3:14b (ADR 0004)', async () => {
    const ollama = await fakeOpenAiChat(streaming(chunk({ content: 'Hi.' }), finished('stop')))

    await eventsOf(await app(assistantEngine({ ASSISTANT_ENGINE: 'ollama', OLLAMA_URL: ollama.url.replace(/\/v1$/, '') })).ask(question('hello')))

    expect(ollama.requests[0].model).toBe('ministral-3:14b')
  })

  it('Ollama not running: the Question fails, naming Ollama and its address', async () => {
    const stopped = await fakeOpenAiChat(streaming())
    stopped.stop()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const env = { ASSISTANT_ENGINE: 'ollama', OLLAMA_URL: stopped.url.replace(/\/v1$/, '') }

    const response = await app(assistantEngine(env)).ask(question('hello'))

    expect(await response.text()).toBe(`Assistant failed: Ollama is not reachable at ${stopped.url}`)
  })

  it('Ollama is at http://localhost:11434, running ministral-3:14b, unless the settings say otherwise', () => {
    expect(ollamaSettings({})).toEqual({ url: 'http://localhost:11434', model: 'ministral-3:14b' })
  })
})

describe('ASSISTANT_ENGINE=together', () => {
  it('asks the model TOGETHER_MODEL names, at TOGETHER_URL, with the key, the cap and the system prompt file', async () => {
    const together = await fakeOpenAiChat(streaming(chunk({ content: 'Hi.' }), finished('stop')))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const env = {
      ASSISTANT_ENGINE: 'together',
      TOGETHER_URL: together.url,
      TOGETHER_MODEL: 'some-model',
      TOGETHER_API_KEY: key,
      TOGETHER_MAX_TOKENS: '2048',
    }

    await eventsOf(await app(assistantEngine(env)).ask(question('hello')))

    expect(together.requests[0]).toMatchObject({ model: 'some-model', max_tokens: 2048, authorization: `Bearer ${key}` })
    expect(together.requests[0].messages[0]).toEqual({ role: 'system', content: systemPromptWithSearch })
  })

  it('the server log names the Together engine and its model, and warns that Replies cost money, never naming the key', () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})

    assistantEngine({ ASSISTANT_ENGINE: 'together', TOGETHER_API_KEY: key })

    expect(log).toHaveBeenCalledWith('Assistant engine: Together AI, model "zai-org/GLM-5.3-Flash". Every Reply costs money.')
    expect(JSON.stringify(log.mock.calls)).not.toContain(key)
  })

  it('the key is missing: the Question fails without calling Together, and the server log says the key is not set', async () => {
    const together = await fakeOpenAiChat(streaming(chunk({ content: 'Hi.' })))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await app(assistantEngine({ ASSISTANT_ENGINE: 'together', TOGETHER_URL: together.url })).ask(
      question('hello'),
    )

    expect(response.status).toBe(500)
    expect(await response.text()).toBe('Assistant failed: TOGETHER_API_KEY is not set')
    expect(log).toHaveBeenCalledWith('Assistant failed: TOGETHER_API_KEY is not set')
    expect(together.requests).toEqual([])
  })

  it('the key never reaches the UI: not in the stream, nor in the reopened Conversation', async () => {
    const together = await fakeOpenAiChat(
      streaming(...toolCall('call_1', 'search_documents', { query: 'travel' }), finished('tool_calls')),
      streaming(chunk({ content: 'Done.' }), finished('stop')),
    )
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const api = app(assistantEngine({ ASSISTANT_ENGINE: 'together', TOGETHER_URL: together.url, TOGETHER_API_KEY: key }))

    const stream = await (await api.ask(question('travel?'))).text()

    const id = /"id":"([^"]+)","title":"travel\?"/.exec(stream)![1]
    expect(stream).not.toContain(key)
    expect(JSON.stringify(await (await api.getConversation(id)).json())).not.toContain(key)
  })

  it('Together runs zai-org/GLM-5.3-Flash at api.together.xyz, capped at 16384 tokens a call, unless the settings say otherwise', () => {
    expect(togetherSettings({})).toEqual({
      url: 'https://api.together.xyz/v1',
      model: 'zai-org/GLM-5.3-Flash',
      key: undefined,
      maxTokens: 16384,
    })
  })

  it('TOGETHER_MAX_TOKENS that is not a positive whole number falls back to 16384', () => {
    expect(['0', '-5', '1.5', 'lots', ''].map((max) => togetherSettings({ TOGETHER_MAX_TOKENS: max }).maxTokens)).toEqual(
      [16384, 16384, 16384, 16384, 16384],
    )
  })
})
