import { afterEach, describe, expect, it, vi } from 'vitest'
import { assistantEventTypes, type AssistantEvent } from './assistant.logic'
import { assistantApiAnswer } from './assistantApiAnswer.logic'
import type { Engine } from './engine.logic'
import { inMemoryStore, ownAssistantApi } from './ownAssistantApi.logic'
import { readEvents } from './serverSentEvents.logic'
import { allOff, type DevSwitches } from '../shell/devSwitches.logic'
import { fakeDocuments } from '../search/fakeDocuments.logic'
import { fakeReadDocument } from '../documents/fakeReadDocument.logic'
import { scriptEngine } from './scriptEngine.logic'
import { searchScript } from '../search/searchScript.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'

// The app's own Assistant API, answering HTTP at /api/assistant as the app's route passes requests on: the scripted
// Engine, unless a test gives another, Search as its one Widget, over the fake documents, with these Dev switches.
function app({ switches = allOff, engine }: { switches?: DevSwitches; engine?: Engine } = {}) {
  const answer = assistantApiAnswer(
    ownAssistantApi({
      engine: engine ?? scriptEngine({ switches: () => switches, scripts: [searchScript()] }),
      widgets: () => [servedSearchWidget({ find: fakeDocuments(), read: fakeReadDocument(), switches }, { shows: true })],
      store: inMemoryStore(),
    }),
    { base: '/api/assistant', switches: () => switches },
  )
  return (method: string, path: string, body?: unknown) =>
    answer(
      new Request(`http://localhost/api/assistant${path}`, {
        method,
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
    )
}

async function eventsOf(response: Response) {
  const received: AssistantEvent[] = []
  for await (const event of readEvents<AssistantEvent>(response.body!, assistantEventTypes)) received.push(event)
  return received
}

// The id of the Conversation a first Question made, and of the Workspace it opened, if it opened one.
async function started(request: ReturnType<typeof app>, question: string) {
  const events = await eventsOf(await request('POST', '/questions', { question }))
  const id = (type: AssistantEvent['type']) => events.flatMap((event) => (event.type === type && 'id' in event ? [event.id] : []))[0]
  return { conversation: id('conversation.start')!, workspace: id('workspace.update') }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('asking a Question over HTTP', () => {
  it("answers with the Reply's Events as a stream of server-sent events, the new Conversation first", async () => {
    const response = await app()('POST', '/questions', { question: 'hello' })

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/event-stream')
    expect(response.headers.get('cache-control')).toBe('no-cache')
    const events = await eventsOf(response)
    expect(events[0]).toEqual({ type: 'conversation.start', id: expect.any(String), title: 'hello' })
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('refuses a request without a question, with a 400', async () => {
    const request = app()

    expect((await request('POST', '/questions', { question: '' })).status).toBe(400)
    expect((await request('POST', '/questions', { question: 42 })).status).toBe(400)
    expect((await request('POST', '/questions')).status).toBe(400)
  })

  it('does not know a Conversation it never made: a 404', async () => {
    expect((await app()('POST', '/questions', { question: 'hello', conversation: 'nope' })).status).toBe(404)
  })

  it('an Engine that cannot begin the Reply fails the request with a 500 naming the cause, which the server log names too', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const engine: Engine = () => Promise.reject(new Error('Ollama is not reachable'))

    const response = await app({ engine })('POST', '/questions', { question: 'hello' })

    expect(response.status).toBe(500)
    expect(await response.text()).toBe('Assistant failed: Ollama is not reachable')
    expect(error).toHaveBeenCalledWith('Assistant failed: Ollama is not reachable')
  })

  it('a Reply that breaks partway breaks the stream after the Events before, and the server log names the cause', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const engine: Engine = async () =>
      (async function* () {
        yield { type: 'message.start', id: 'm1' } as const
        throw new Error('the model went away')
      })()

    const events: AssistantEvent[] = []
    const reading = (async () => {
      for await (const event of readEvents<AssistantEvent>(
        (await app({ engine })('POST', '/questions', { question: 'hello' })).body!,
        assistantEventTypes,
      ))
        events.push(event)
    })()

    await expect(reading).rejects.toThrow()
    expect(events.map(({ type }) => type)).toEqual(['conversation.start', 'message.start'])
    expect(error).toHaveBeenCalledWith('Assistant broke mid-Reply: the model went away')
  })

  it('a Question the user stopped before its Reply began is no failure: the server log says nothing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const stop = new AbortController()
    const engine: Engine = async ({ signal }) => {
      stop.abort()
      throw new Error(signal.aborted ? 'stopped' : 'not stopped')
    }
    const answer = assistantApiAnswer(
      ownAssistantApi({ engine, widgets: () => [], store: inMemoryStore() }),
      { base: '/api/assistant', switches: () => allOff },
    )

    const response = await answer(
      new Request('http://localhost/api/assistant/questions', {
        method: 'POST',
        body: JSON.stringify({ question: 'hello' }),
        signal: stop.signal,
      }),
    )

    expect(response.status).toBe(500)
    expect(error).not.toHaveBeenCalled()
  })

  it('stopping the first Question before the Conversation is announced makes no Conversation', async () => {
    vi.useFakeTimers()
    const request = app({ switches: { ...allOff, 'assistant.slow': true } })

    await (await request('POST', '/questions', { question: 'stopped early' })).body!.cancel()
    await vi.advanceTimersByTimeAsync(3000)

    expect(await (await request('GET', '/conversations')).json()).toEqual([])
  })

  it('stopping right after message.end: the Conversation keeps the complete Reply the user saw', async () => {
    const request = app()
    const { conversation } = await started(request, 'hello')
    const reader = (await request('POST', '/questions', { question: 'hi again', conversation })).body!.getReader()
    const decoder = new TextDecoder()
    let received = ''

    while (!received.includes('event: message.end')) received += decoder.decode((await reader.read()).value)
    await reader.cancel()

    expect((await (await request('GET', `/conversations/${conversation}`)).json()).turns).toHaveLength(2)
  })
})

describe('Conversations over HTTP', () => {
  it('lists them as JSON, newest first', async () => {
    const request = app()
    const first = await started(request, 'hello')
    const second = await started(request, 'hi')

    expect(await (await request('GET', '/conversations')).json()).toEqual([
      { id: second.conversation, title: 'hi' },
      { id: first.conversation, title: 'hello' },
    ])
  })

  it('gives one back as JSON, its Workspace null while the assistant opened none', async () => {
    const request = app()
    const { conversation } = await started(request, 'hello')

    const response = await request('GET', `/conversations/${conversation}`)

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ id: conversation, title: 'hello', workspace: null })
  })

  it('renames one, answering with it as History lists it', async () => {
    const request = app()
    const { conversation } = await started(request, 'hello')

    const response = await request('PATCH', `/conversations/${conversation}`, { title: 'Greetings' })

    expect(await response.json()).toEqual({ id: conversation, title: 'Greetings' })
  })

  it('refuses an empty title or none, with a 400', async () => {
    const request = app()
    const { conversation } = await started(request, 'hello')

    expect((await request('PATCH', `/conversations/${conversation}`, { title: '  ' })).status).toBe(400)
    expect((await request('PATCH', `/conversations/${conversation}`, {})).status).toBe(400)
  })

  it('deletes one, answering 204', async () => {
    const request = app()
    const { conversation } = await started(request, 'hello')

    expect((await request('DELETE', `/conversations/${conversation}`)).status).toBe(204)
    expect((await request('GET', `/conversations/${conversation}`)).status).toBe(404)
  })

  it('does not know a Conversation it never made: a 404 to open, rename or delete it', async () => {
    const request = app()

    expect((await request('GET', '/conversations/nope')).status).toBe(404)
    expect((await request('PATCH', '/conversations/nope', { title: 'Greetings' })).status).toBe(404)
    expect((await request('DELETE', '/conversations/nope')).status).toBe(404)
  })
})

describe("the user's Edits over HTTP", () => {
  it("answers with the Workspace's whole state as JSON", async () => {
    const request = app()
    const { workspace } = await started(request, 'search for policy')

    const response = await request('PUT', `/workspaces/${workspace}`, { widget: 'search', query: 'report' })

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ id: workspace, widget: 'search', query: 'report' })
  })

  it('refuses an Edit of a Widget it does not have, with a 400', async () => {
    const request = app()
    const { workspace } = await started(request, 'search for policy')

    expect((await request('PUT', `/workspaces/${workspace}`, { widget: 'chart', query: 'x' })).status).toBe(400)
  })

  it('does not know a Workspace it never made: a 404', async () => {
    expect((await app()('PUT', '/workspaces/nope', { widget: 'search', query: 'report' })).status).toBe(404)
  })

  it("an Edit the Widget cannot make is a 500: the user's search fails while search.fails is on", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const switches = { ...allOff, 'search.fails': false }
    const request = app({ switches })
    const { workspace } = await started(request, 'search for policy')
    switches['search.fails'] = true

    expect((await request('PUT', `/workspaces/${workspace}`, { widget: 'search', query: 'report' })).status).toBe(500)
  })

  it('refuses an Edit the Workspace changed under while it was made, with a 409', async () => {
    const request = app({ switches: { ...allOff, 'search.slow': true } })
    const { workspace } = await started(request, 'search for policy')
    vi.useFakeTimers()

    const slow = request('PUT', `/workspaces/${workspace}`, { widget: 'search', query: 'report' })
    await request('PUT', `/workspaces/${workspace}`, { widget: 'search', query: '' })
    await vi.advanceTimersByTimeAsync(2000)

    expect((await slow).status).toBe(409)
  })
})

describe('the Assistant API over HTTP', () => {
  it('fails every request with a 500 while assistant.fails is on, without asking the Engine, and a Question then makes no Conversation', async () => {
    const switches = { ...allOff }
    const script = scriptEngine({ switches: () => switches, scripts: [searchScript()] })
    let asked = 0
    const request = app({ switches, engine: (reply) => ((asked += 1), script(reply)) })
    const { conversation, workspace } = await started(request, 'search for policy')
    switches['assistant.fails'] = true

    const responses = [
      await request('POST', '/questions', { question: 'hello' }),
      await request('GET', '/conversations'),
      await request('GET', `/conversations/${conversation}`),
      await request('PATCH', `/conversations/${conversation}`, { title: 'Greetings' }),
      await request('DELETE', `/conversations/${conversation}`),
      await request('PUT', `/workspaces/${workspace}`, { widget: 'search', query: 'report' }),
    ]

    expect(responses.map(({ status }) => status)).toEqual([500, 500, 500, 500, 500, 500])
    expect(asked).toBe(1)
    expect(await responses[0]!.text()).toBe('Assistant failed: the Dev switch assistant.fails is on')
    switches['assistant.fails'] = false
    expect(await (await request('GET', '/conversations')).json()).toEqual([{ id: conversation, title: 'search for policy' }])
  })

  it('answers nothing else under its base URL: a 404', async () => {
    const request = app()

    expect((await request('GET', '/questions')).status).toBe(404)
    expect((await request('GET', '/nothing')).status).toBe(404)
  })
})
