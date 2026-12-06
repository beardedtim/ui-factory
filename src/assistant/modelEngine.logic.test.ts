import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assistantEventTypes, type AssistantEvent, type OpenWorkspace } from './assistant.logic'
import type { Document } from '../search/search.logic'
import { readEvents } from './serverSentEvents.logic'
import type { Asked, ModelSaid } from './askModel.logic'
import type { ModelScript } from './askModel.logic.contract'
import { inMemoryStore, ownAssistantApi } from './ownAssistantApi.logic'
import { allOff, type DevSwitches } from '../shell/devSwitches.logic'
import { fakeDocuments } from '../search/fakeDocuments.logic'
import { fakeModel, type FakeAnswer } from './fakeModel.logic'
import type { Engine } from './engine.logic'
import { engineContract } from './engine.logic.contract'
import { modelEngine } from './modelEngine.logic'
import type { ServedWidget } from './widget.logic'
import { scriptEngine } from './scriptEngine.logic'
import { searchScript } from '../search/searchScript.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'

// The documents the tests search: the sample, a copy of the fixture's.
const find = fakeDocuments()

// The app's own Assistant API, as the app puts it together, with Search as its one Widget, over the fake documents,
// with these Dev switches and this Engine, with a fresh store for each test. Search's guidance for the model is left
// out, so each test's system prompt is the test's own, but in the tests that say otherwise.
let store = inMemoryStore()
beforeEach(() => {
  store = inMemoryStore()
})
afterEach(() => {
  vi.restoreAllMocks()
})
const search = (switches: DevSwitches) => servedSearchWidget({ find, switches })
const api = (
  switches: DevSwitches,
  engine: Engine = scriptEngine({ switches: () => switches, scripts: [searchScript] }),
  widgets: ServedWidget[] = [{ ...search(switches), guidance: undefined }],
) => ownAssistantApi({ engine, widgets: () => widgets, switches: () => switches, store })
const assistantApiQuestion = (request: Request, switches: DevSwitches, engine?: Engine) =>
  api(switches, engine).ask(request)
const assistantApiConversation = (id: string, switches: DevSwitches) => api(switches).getConversation(id)
const assistantApiConversations = (switches: DevSwitches) => api(switches).listConversations()
const assistantApiWorkspaceEdit = (request: Request, id: string, switches: DevSwitches) =>
  api(switches).editWorkspace(request, id)

// The Events in a response body from the Assistant API, as the client reads them.
const assistantEvents = (body: ReadableStream<Uint8Array>) => readEvents<AssistantEvent>(body, assistantEventTypes)

// A fake model answering with these answers, one per request, and the model Engine that asks it.
function model(...answers: FakeAnswer[]) {
  const fake = fakeModel(...answers)
  return { ...fake, engine: modelEngine(fake.ask, 'You are a test assistant.') }
}

// What the model says: text, thinking, or a call to a tool with this query.
const text = (said: string): ModelSaid => ({ type: 'text', text: said })
const thinking = (said: string): ModelSaid => ({ type: 'thinking', text: said })
const call = (id: string, name: string, query: string): ModelSaid => ({
  type: 'tool call',
  id,
  name,
  arguments: { query },
})
const says = (...said: ModelSaid[]): ModelScript => ({ says: said })

const question = (
  said: string,
  { conversation, workspace, signal }: { conversation?: string; workspace?: OpenWorkspace; signal?: AbortSignal } = {},
) =>
  new Request('http://localhost/api/assistant/questions', {
    method: 'POST',
    body: JSON.stringify({ question: said, conversation, workspace }),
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

// The names of the tools the model was offered.
const offered = ({ tools }: Asked) => tools?.map(({ name }) => name)

// A model that answers, or calls search_documents or show_search with the Query and then answers.
engineContract('the model Engine, with a fake model', (task) => ({
  engine: modelEngine(
    task.does === 'answers'
      ? fakeModel(says(text('Hello.'))).ask
      : fakeModel(
          says(call('call_1', task.does === 'looks up' ? 'search_documents' : 'show_search', task.query)),
          says(text('Done.')),
        ).ask,
  ),
  question: 'Help me.',
}))

const travelGuidelines = JSON.stringify([
  { title: 'Travel Guidelines', type: 'Guide', snippet: 'Booking trains and hotels in line with the travel policy.' },
])

describe('the Assistant API with a model Engine', () => {
  it("a real Reply: the model's answer streams in as the Reply's text", async () => {
    const { engine, asked } = model(says(text('Pages '), text('rest in '), text('folders.')))

    const events = await eventsOf(await assistantApiQuestion(question('write a haiku about documents'), allOff, engine))

    expect(events).toEqual([
      { type: 'conversation.start', id: expect.any(String), title: 'write a haiku about documents' },
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'Pages ' },
      { type: 'text.delta', text: 'rest in ' },
      { type: 'text.delta', text: 'folders.' },
      { type: 'message.end' },
    ])
    expect(asked.map(({ messages }) => messages)).toEqual([
      [
        { role: 'system', content: 'You are a test assistant.' },
        { role: 'user', content: 'write a haiku about documents' },
      ],
    ])
  })

  it("the model's thinking shows: its thinking streams as Thinking, before the answer", async () => {
    const { engine } = model(says(thinking('A haiku is '), thinking('5-7-5.'), text('Pages rest.')))

    const events = await eventsOf(await assistantApiQuestion(question('write a haiku'), allOff, engine))

    expect(events.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'thinking.delta', text: 'A haiku is ' },
      { type: 'thinking.delta', text: '5-7-5.' },
      { type: 'text.delta', text: 'Pages rest.' },
      { type: 'message.end' },
    ])
  })

  it("the model remembers the Conversation: it is given each earlier Question and its Reply's text, not its thinking", async () => {
    const { engine, asked } = model(says(thinking('A name.'), text('Hello, Sam!')))
    const id = startedBy(await eventsOf(await assistantApiQuestion(question('my name is Sam'), allOff, engine)))

    await eventsOf(await assistantApiQuestion(question('what is my name?', { conversation: id }), allOff, engine))

    expect(asked[1].messages).toEqual([
      { role: 'system', content: 'You are a test assistant.' },
      { role: 'user', content: 'my name is Sam' },
      { role: 'assistant', content: 'Hello, Sam!' },
      { role: 'user', content: 'what is my name?' },
    ])
  })

  it('a reopened Conversation is the same: each Turn keeps its thinking and text', async () => {
    const { engine } = model(says(thinking('Short '), thinking('one.'), text('Pages '), text('rest.')))

    const id = startedBy(await eventsOf(await assistantApiQuestion(question('write a haiku'), allOff, engine)))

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

  it('the model cannot answer: the Question fails with the cause, in the server log too, and makes no Conversation', async () => {
    const { engine } = model({ refuses: 'Ollama is not reachable at http://localhost:11434/v1' })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const before = await assistantApiConversations(allOff).json()

    const response = await assistantApiQuestion(question('hello'), allOff, engine)

    const cause = 'Assistant failed: Ollama is not reachable at http://localhost:11434/v1'
    expect(response.status).toBe(500)
    expect(await response.text()).toBe(cause)
    expect(log).toHaveBeenCalledWith(cause)
    expect(await assistantApiConversations(allOff).json()).toEqual(before)
  })

  it('the model breaks mid-Reply: the stream breaks after the partial Reply, which is not kept, and the server log says so', async () => {
    const { engine } = model({ says: [text('Pages ')], then: 'breaks' })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const received: AssistantEvent[] = []

    const body = (await assistantApiQuestion(question('hello'), allOff, engine)).body!
    const reading = (async () => {
      for await (const event of assistantEvents(body)) received.push(event)
    })()

    await expect(reading).rejects.toThrow()
    expect(received.slice(1)).toEqual([
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'Pages ' },
    ])
    expect(await turnsOf(startedBy(received))).toEqual([])
    expect(log).toHaveBeenCalledWith('Assistant broke mid-Reply: The fake model stopped before it was done')
  })

  it('Stop stops the model: cancelling the Reply stops the model', async () => {
    const { engine, stopped } = model({ says: [text('Filing is ')], then: 'waits' })
    const body = (await assistantApiQuestion(question('write 500 words about filing'), allOff, engine)).body!
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let received = ''

    while (!received.includes('event: text.delta')) received += decoder.decode((await reader.read()).value)
    await reader.cancel()

    await vi.waitFor(() => expect(stopped).toEqual([true]))
  })

  it('Stop stops the model before it says anything: the request going away stops the model', async () => {
    const { engine, stopped } = model({ says: [], then: 'waits' })
    const stop = new AbortController()
    const reader = (await assistantApiQuestion(question('write 500 words', { signal: stop.signal }), allOff, engine)).body!.getReader()
    await reader.read()
    reader.read().catch(() => {})

    stop.abort()

    await vi.waitFor(() => expect(stopped).toEqual([true]))
  })

  it('Stop stops the model before it begins: the request going away stops the model, and is no failure', async () => {
    // The model is loading: it has not answered yet, and fails once it is stopped.
    const loading = ({ signal }: Asked) =>
      new Promise<ModelScript>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    const { engine, asked, stopped } = model(loading)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const stop = new AbortController()
    const asking = assistantApiQuestion(question('hello', { signal: stop.signal }), allOff, engine)
    await vi.waitFor(() => expect(asked).toHaveLength(1))

    stop.abort()

    await asking
    expect(stopped).toEqual([true])
    expect(log).not.toHaveBeenCalled()
  })

  it('the switch that fails every request still works, without asking the model', async () => {
    const { engine, asked } = model(says(text('Hi.')))
    const fails = { ...allOff, 'assistant.fails': true }

    const response = await assistantApiQuestion(question('hello'), fails, engine)

    expect(response.status).toBe(500)
    expect(asked).toEqual([])
  })
})

describe('the model looks things up and shows searches', () => {
  it('looking up to answer: a lookup shows as a step, its documents go to the model only, and the Workspace does not change', async () => {
    const { engine, asked } = model(
      says(call('call_1', 'search_documents', 'travel policy')),
      says(text('Book trains and hotels.')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('what does our travel policy say?'), allOff, engine))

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
    expect(offered(asked[0])).toEqual(['search_documents', 'show_search'])
    expect(asked[1].messages.slice(2)).toEqual([
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'call_1', name: 'search_documents', arguments: { query: 'travel policy' } }],
      },
      { role: 'tool', callId: 'call_1', content: travelGuidelines },
    ])
    expect((await assistantApiConversation(startedBy(events), allOff).json()).workspace).toBeNull()
  })

  it('two tool calls in one answer: both are used, in order, and each result names its own call', async () => {
    const { engine, asked } = model(
      says(call('call_a', 'search_documents', 'travel'), call('call_b', 'search_documents', 'report')),
      says(text('Done.')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('travel and reports?'), allOff, engine))

    expect(events.filter(({ type }) => type === 'step.end').map((step) => 'title' in step && step.title)).toEqual([
      'Searched for "travel" · 1 document',
      'Searched for "report" · 5 documents',
    ])
    expect(asked[1].messages.slice(3)).toEqual([
      { role: 'tool', callId: 'call_a', content: expect.stringContaining('Travel Guidelines') },
      { role: 'tool', callId: 'call_b', content: expect.stringContaining('Annual Report 2025') },
    ])
  })

  it("several lookups in one Reply: each shows as its own step, in order, with the model's text and thinking between them", async () => {
    const { engine, asked } = model(
      says(thinking('Leave first.'), call('call_1', 'search_documents', 'leave')),
      says(text('Found leave.'), thinking('Now pensions.'), call('call_2', 'search_documents', 'pension')),
      says(text('Both found.')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('compare leave and pensions'), allOff, engine))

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
    expect(asked.map(({ messages }) => messages.at(-1)?.role)).toEqual(['user', 'tool', 'tool'])
  })

  it("showing a search: the Workspace opens Search with the model's Query and its results, and the Reply talks about it", async () => {
    const { engine, asked } = model(
      says(text('Here they are.'), call('call_1', 'show_search', 'report')),
      says(text('Five reports.')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine))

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
    expect(asked[1].messages.at(-1)).toEqual({
      role: 'tool',
      callId: 'call_1',
      content: expect.stringContaining('The Workspace now shows Search for "report"'),
    })
  })

  it('showing a search: when the model thinks again after it, its text follows the Thinking with no blank line before it', async () => {
    const { engine } = model(
      says(text('Here they are.'), call('call_1', 'show_search', 'report')),
      says(thinking('Name a few.'), text('Five reports.')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine))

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
    // The model is asked to answer the second Question: the user types "audit" in the Workspace before the model shows
    // its search.
    const edited = async () => {
      const edit = new Request('http://localhost', { method: 'PUT', body: JSON.stringify({ widget: 'search', query: 'audit' }) })
      await assistantApiWorkspaceEdit(edit, workspaceId, allOff)
      return says(call('call_2', 'show_search', 'policy'))
    }
    const { engine, asked } = model(
      says(call('call_1', 'show_search', 'report')),
      says(text('Reports.')),
      edited,
      says(text('Policies.')),
    )
    const first = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine))
    const reports = shownBy(first)
    workspaceId = reports.id

    const events = await eventsOf(
      await assistantApiQuestion(
        question('show me the policies', { conversation: startedBy(first), workspace: reports }),
        allOff,
        engine,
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
    expect(asked[3].messages.at(-1)?.content).toContain('is offered to them as a suggestion they can apply or dismiss')
  })

  it('only one search shown per Reply: the Workspace keeps the first, and the model is told and goes on answering', async () => {
    const { engine, asked } = model(
      says(call('call_1', 'show_search', 'report')),
      says(call('call_2', 'show_search', 'policy')),
      says(text('Here are the reports.')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me everything'), allOff, engine))

    expect(events.filter(({ type }) => type.startsWith('workspace.'))).toEqual([
      expect.objectContaining({ type: 'workspace.update', query: 'report' }),
    ])
    expect(events.at(-2)).toEqual({ type: 'text.delta', text: 'Here are the reports.' })
    expect(asked[2].messages.at(-1)).toEqual({
      role: 'tool',
      callId: 'call_2',
      content: expect.stringContaining('you already showed Search for "report"'),
    })
  })

  it('what am I looking at: the model is told what the Workspace shows, its Query and its documents', async () => {
    const { engine, asked } = model(
      says(call('call_1', 'show_search', 'risk')),
      says(text('The risk register.')),
      says(text('You are looking at the risk register.')),
    )
    const first = await eventsOf(await assistantApiQuestion(question('show me risks'), allOff, engine))

    await eventsOf(
      await assistantApiQuestion(
        question('what am I looking at?', { conversation: startedBy(first), workspace: shownBy(first) }),
        allOff,
        engine,
      ),
    )

    expect(asked[2].messages[0].content).toBe(
      'You are a test assistant.\n\nThe Workspace beside the chat shows Search for "risk", which finds: ' +
        '[{"title":"Risk Register","type":"Report","snippet":"The top risks to the business and who owns each one."}]',
    )
  })

  it('follow-ups know earlier lookups: earlier Turns are replayed with their tool calls and full results, without thinking', async () => {
    const { engine, asked } = model(
      says(thinking('Look it up.'), call('call_1', 'search_documents', 'travel policy')),
      says(thinking('One guide.'), text('Book trains.')),
      says(text('Travel Guidelines.')),
    )
    const first = await eventsOf(await assistantApiQuestion(question('what does our travel policy say?'), allOff, engine))

    await eventsOf(
      await assistantApiQuestion(question('which of those is newest?', { conversation: startedBy(first) }), allOff, engine),
    )

    expect(asked[2].messages.slice(1)).toEqual([
      { role: 'user', content: 'what does our travel policy say?' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'call_1', name: 'search_documents', arguments: { query: 'travel policy' } }],
      },
      { role: 'tool', callId: 'call_1', content: travelGuidelines },
      { role: 'assistant', content: 'Book trains.' },
      { role: 'user', content: 'which of those is newest?' },
    ])
  })

  it('too many lookups: after 8 steps no more appear, and the model is told to answer with what it has, without tools', async () => {
    const lookingUpUntilStopped = (asked: Asked) =>
      asked.tools ? says(call('call_1', 'search_documents', 'policy')) : says(text('Here is what I have.'))
    const { engine, asked } = model(lookingUpUntilStopped)

    const events = await eventsOf(await assistantApiQuestion(question('look up everything'), allOff, engine))

    expect(events.filter(({ type }) => type === 'step.end')).toHaveLength(8)
    expect(events.at(-2)).toEqual({ type: 'text.delta', text: 'Here is what I have.' })
    expect(asked).toHaveLength(9)
    expect(offered(asked[8])).toBeUndefined()
    expect(asked[8].messages.at(-1)?.content).toContain('answer now with what you have')
  })

  it('too many lookups: a search shown is no step, so a Reply that shows one still makes 8 lookups', async () => {
    const lookingUpUntilStopped = (asked: Asked) =>
      asked.tools ? says(call('call_2', 'search_documents', 'policy')) : says(text('Here is what I have.'))
    const { engine } = model(says(call('call_1', 'show_search', 'report')), lookingUpUntilStopped)

    const events = await eventsOf(await assistantApiQuestion(question('show and tell'), allOff, engine))

    expect(events.filter(({ type }) => type === 'workspace.update')).toHaveLength(1)
    expect(events.filter(({ type }) => type === 'step.end')).toHaveLength(8)
    expect(events.at(-2)).toEqual({ type: 'text.delta', text: 'Here is what I have.' })
  })

  it('too many lookups: a model that calls tools once it has none is answered no more, and the Reply ends', async () => {
    const { engine, asked } = model(says(text('More. '), call('call_1', 'search_documents', 'policy')))

    const events = await eventsOf(await assistantApiQuestion(question('look up everything'), allOff, engine))

    expect(events.filter(({ type }) => type === 'step.end')).toHaveLength(8)
    expect(events.at(-1)).toEqual({ type: 'message.end' })
    expect(asked).toHaveLength(9)
  })

  it('the model fails after a lookup: the stream breaks after the step, the partial Reply is not kept, and the server log says so', async () => {
    const { engine } = model(says(call('call_1', 'search_documents', 'travel')), {
      refuses: 'Ollama refused model "test-model": 500 Internal Server Error: out of memory',
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const received: AssistantEvent[] = []

    const body = (await assistantApiQuestion(question('travel?'), allOff, engine)).body!
    const reading = (async () => {
      for await (const event of assistantEvents(body)) received.push(event)
    })()

    await expect(reading).rejects.toThrow()
    expect(received.slice(1).map(({ type }) => type)).toEqual(['message.start', 'step.start', 'step.end'])
    expect(await turnsOf(startedBy(received))).toEqual([])
    expect(log).toHaveBeenCalledWith(
      'Assistant broke mid-Reply: Ollama refused model "test-model": 500 Internal Server Error: out of memory',
    )
  })

  it('Stop stops the model after a lookup: cancelling the Reply stops the model asked after it', async () => {
    const { engine, stopped } = model(says(call('call_1', 'search_documents', 'travel')), {
      says: [text('Travel is ')],
      then: 'waits',
    })
    const body = (await assistantApiQuestion(question('travel?'), allOff, engine)).body!
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let received = ''

    while (!received.includes('event: text.delta')) received += decoder.decode((await reader.read()).value)
    await reader.cancel()

    await vi.waitFor(() => expect(stopped).toEqual([false, true]))
  })

  it('a lookup fails: the step shows as failed, the model is told, and still answers', async () => {
    const searchFails = { ...allOff, 'search.fails': true }
    const { engine, asked } = model(
      says(call('call_1', 'search_documents', 'travel policy')),
      says(text('I could not look that up.')),
    )

    const events = await eventsOf(
      await assistantApiQuestion(question('what does our travel policy say?'), searchFails, engine),
    )

    expect(events.slice(2)).toEqual([
      { type: 'step.start', id: expect.any(String), title: 'Searching for "travel policy"' },
      { type: 'step.end', id: expect.any(String), title: 'Search for "travel policy" failed', failed: true },
      { type: 'text.delta', text: 'I could not look that up.' },
      { type: 'message.end' },
    ])
    expect(asked[1].messages.at(-1)?.content).toContain('The search failed')
  })

  it('a shown search fails: nothing is shown, and the model is told and still answers', async () => {
    const searchFails = { ...allOff, 'search.fails': true }
    const { engine, asked } = model(says(call('call_1', 'show_search', 'report')), says(text('Searching failed.')))

    const events = await eventsOf(await assistantApiQuestion(question('show me the reports'), searchFails, engine))

    expect(events.slice(2)).toEqual([{ type: 'text.delta', text: 'Searching failed.' }, { type: 'message.end' }])
    expect(asked[1].messages.at(-1)?.content).toContain('The search failed, so nothing was shown')
  })

  it('the timeline is kept: a reopened Conversation shows each Reply as it was, and the Workspace the shown search, but never the model messages', async () => {
    const { engine } = model(
      says(thinking('Look.'), call('call_1', 'search_documents', 'report')),
      says(text('Showing them.'), call('call_2', 'show_search', 'report')),
      says(text('Done.')),
    )

    const events = await eventsOf(await assistantApiQuestion(question('show me the reports'), allOff, engine))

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
    const { engine } = model(says(call('call_1', 'search_documents', 'travel policy')), says(text('Book trains.')))
    // Only the model is given a lookup's documents, such as this snippet: the user sees the Step and the titles.
    const given = 'Booking trains and hotels in line with the travel policy.'

    const stream = await (await assistantApiQuestion(question('what does our travel policy say?'), allOff, engine)).text()

    expect(stream).toContain('Searched for \\"travel policy\\" · 1 document')
    expect(stream).not.toContain(given)
    const id = /"id":"([^"]+)","title":"what does our travel policy say\?"/.exec(stream)![1]
    expect(JSON.stringify(await assistantApiConversation(id, allOff).json())).not.toContain(given)
  })
})

describe('the model Engine and the Manifest', () => {
  it("Search is on: the model is told how to use Search's tools, after the system prompt, and is offered them", async () => {
    const { engine, asked } = model(says(text('Hi.')))

    await eventsOf(await api(allOff, engine, [search(allOff)]).ask(question('hello')))

    const [system] = asked[0].messages
    expect(system.content.startsWith('You are a test assistant.\n\nYou have two tools:\n\n- `search_documents` looks up')).toBe(true)
    expect(system.content).toContain('- `show_search` opens Search for a query in the Workspace')
    expect(offered(asked[0])).toEqual(['search_documents', 'show_search'])
  })

  it('the Manifest turns it on: without Search, the model is offered no tools and told of none', async () => {
    const { engine, asked } = model(says(text('Hi.')))

    await eventsOf(await api(allOff, engine, []).ask(question('hello')))

    expect(asked[0].messages[0]).toEqual({ role: 'system', content: 'You are a test assistant.' })
    expect(asked[0].tools).toBeUndefined()
  })

  it('the Manifest turns it on: without Search, a model that calls its tools anyway opens no Widget, looks nothing up, and is told there is no such tool', async () => {
    const { engine, asked } = model(
      says(call('call_1', 'show_search', 'policy'), call('call_2', 'search_documents', 'policy')),
      says(text('I cannot search.')),
    )

    const events = await eventsOf(await api(allOff, engine, []).ask(question('search for policy')))

    expect(events.map(({ type }) => type)).toEqual(['conversation.start', 'message.start', 'text.delta', 'message.end'])
    expect(asked[1].messages.slice(-2)).toEqual([
      { role: 'tool', callId: 'call_1', content: 'There is no tool "show_search" that takes these arguments.' },
      { role: 'tool', callId: 'call_2', content: 'There is no tool "search_documents" that takes these arguments.' },
    ])
  })

  it('a tool used with arguments that are not its own is not used: the model is told which tools there are', async () => {
    const { engine, asked } = model(
      says({ type: 'tool call', id: 'call_1', name: 'show_search', arguments: { words: 'policy' } }),
      says(text('Sorry.')),
    )

    const events = await eventsOf(await api(allOff, engine).ask(question('search for policy')))

    expect(events.map(({ type }) => type)).not.toContain('workspace.update')
    expect(asked[1].messages.at(-1)).toEqual({
      role: 'tool',
      callId: 'call_1',
      content:
        'There is no tool "show_search" that takes these arguments. Use search_documents or show_search, with the arguments it asks for.',
    })
  })
})
