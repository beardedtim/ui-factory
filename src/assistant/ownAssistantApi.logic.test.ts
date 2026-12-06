import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assistantEventTypes, type AssistantEvent } from './assistant.logic'
import type { Document } from '../search/search.logic'
import { inMemoryStore, ownAssistantApi } from './ownAssistantApi.logic'
import { readEvents } from './serverSentEvents.logic'
import { allOff, type DevSwitches } from '../shell/devSwitches.logic'
import { fakeDocuments } from '../search/fakeDocuments.logic'
import { scriptEngine } from './scriptEngine.logic'
import { searchScript } from '../search/searchScript.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'

// The documents the tests search: the sample, a copy of the fixture's.
const find = fakeDocuments()

// The app's own Assistant API, as the app puts it together, with the scripted Engine and Search as its one Widget,
// over the fake documents, with these Dev switches, with a fresh store for each test.
let store = inMemoryStore()
beforeEach(() => {
  store = inMemoryStore()
})
const api = (switches: DevSwitches) =>
  ownAssistantApi({
    engine: scriptEngine({ switches: () => switches, scripts: [searchScript] }),
    widgets: () => [servedSearchWidget({ find, switches })],
    switches: () => switches,
    store,
  })
const assistantApiQuestion = (request: Request, switches: DevSwitches) => api(switches).ask(request)
const assistantApiConversations = (switches: DevSwitches) => api(switches).listConversations()
const assistantApiConversation = (id: string, switches: DevSwitches) => api(switches).getConversation(id)
const assistantApiConversationRename = (request: Request, id: string, switches: DevSwitches) =>
  api(switches).renameConversation(request, id)
const assistantApiConversationDelete = (id: string, switches: DevSwitches) => api(switches).deleteConversation(id)
const assistantApiWorkspaceEdit = (request: Request, id: string, switches: DevSwitches) =>
  api(switches).editWorkspace(request, id)

// The Events in a response body from the Assistant API, as the client reads them.
const assistantEvents = (body: ReadableStream<Uint8Array>) => readEvents<AssistantEvent>(body, assistantEventTypes)

afterEach(() => vi.useRealTimers())

const question = (text: unknown, workspace?: unknown) =>
  new Request('http://localhost/api/assistant/questions', {
    method: 'POST',
    body: JSON.stringify({ question: text, workspace }),
  })

async function eventsOf(response: Response) {
  const received: AssistantEvent[] = []
  for await (const event of assistantEvents(response.body!)) received.push(event)
  return received
}

// What the mock assistant says to a Question it does not recognise.
const defaultReply = 'I can search the documents for you. Try "search for policy".'

// A kept part of a Reply that is text.
const said = (text: string) => ({ type: 'text', text })

// The Reply's text, all its pieces put together.
const replyText = (events: AssistantEvent[]) =>
  events.flatMap((event) => (event.type === 'text.delta' ? [event.text] : [])).join('')

// The id of the Workspace the assistant's search opened, as its workspace.update carries it.
async function workspaceOpenedBy(request: Request) {
  const events = await eventsOf(await assistantApiQuestion(request, allOff))
  return events.flatMap((event) => (event.type === 'workspace.update' ? [event.id] : []))[0]
}

describe('assistantApiQuestion', () => {
  it('answers a question it does not recognise with a stream of Events carrying the default Reply', async () => {
    const response = await assistantApiQuestion(question('hello'), allOff)

    expect(response.headers.get('content-type')).toBe('text/event-stream')
    expect(await eventsOf(response)).toEqual([
      { type: 'conversation.start', id: expect.any(String), title: 'hello' },
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'I can search ' },
      { type: 'text.delta', text: 'the documents for ' },
      { type: 'text.delta', text: 'you. Try "search ' },
      { type: 'text.delta', text: 'for policy".' },
      { type: 'message.end' },
    ])
  })

  it('the Workspace changes mid-reply: opens Search for "search for policy" after the first words, with the matching documents, and says how many it found', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('search for policy'), allOff))

    expect(events).toEqual([
      { type: 'conversation.start', id: expect.any(String), title: 'search for policy' },
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'I found 5 ' },
      {
        type: 'workspace.update',
        id: expect.any(String),
        version: 1,
        widget: 'search',
        query: 'policy',
        results: expect.any(Array),
      },
      { type: 'text.delta', text: 'documents for "policy".' },
      { type: 'message.end' },
    ])
    const [, , , update] = events as [unknown, unknown, unknown, { results: Document[] }]
    expect(update.results.map(({ title }) => title)).toEqual([
      'Annual Leave Policy',
      'Remote Working Policy',
      'Expenses Policy',
      'Travel Guidelines',
      'Data Protection Policy',
    ])
    expect(update.results[0]).toEqual({
      id: '1',
      title: 'Annual Leave Policy',
      type: 'Policy',
      snippet: 'How many days off you get each year and how to book them.',
    })
  })

  it('opens Search for "find report", in any case', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('FIND report'), allOff))

    expect(events).toContainEqual({
      type: 'workspace.update',
      id: expect.any(String),
      version: 1,
      widget: 'search',
      query: 'report',
      results: expect.any(Array),
    })
    expect(replyText(events)).toBe('I found 5 documents for "report".')
  })

  it('formatted reply: answers "show me formatting", in any case, with a sample of every markdown element it formats', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('Show me formatting'), allOff))

    expect(replyText(events)).toBe(
      [
        '# Formatting sample',
        '',
        'Here is **bold text** and *italic text*, with `inline code`.',
        '',
        '- First bullet',
        '- Second bullet',
        '',
        '1. First step',
        '2. Second step',
        '',
        '```ts',
        "const greeting = 'hello'",
        '```',
        '',
        '| Element | Written as |',
        '| --- | --- |',
        '| Bold | Two asterisks |',
        '| Code | Backticks |',
        '',
        'Read more in the [CommonMark help](https://commonmark.org/help/).',
      ].join('\n'),
    )
  })

  it('raw HTML is not run: answers "show me html", in any case, with raw HTML including a script tag', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('show me HTML'), allOff))

    expect(replyText(events)).toBe('Here is some HTML: <b>bold</b><script>alert(1)</script>')
  })

  it('says "1 document" when one document matches', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('search for brand'), allOff))

    expect(replyText(events)).toBe('I found 1 document for "brand".')
  })

  it('says the search failed while search.fails is on, and leaves the Workspace alone', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('search for policy'), { ...allOff, 'search.fails': true }))

    expect(replyText(events)).toBe('I could not search for "policy": the search failed.')
    expect(events.map(({ type }) => type)).not.toContain('workspace.update')
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('says it found no documents when nothing matches', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('search for zzzz'), allOff))

    expect(events).toContainEqual({
      type: 'workspace.update',
      id: expect.any(String),
      version: 1,
      widget: 'search',
      query: 'zzzz',
      results: [],
    })
    expect(replyText(events)).toBe('I found no documents for "zzzz".')
  })

  it('makes a new Workspace, with an id of its own, the first time it opens Search', async () => {
    const first = await workspaceOpenedBy(question('search for policy'))
    const second = await workspaceOpenedBy(question('search for policy'))

    expect(first).toEqual(expect.any(String))
    expect(second).not.toBe(first)
  })

  it('changes the Workspace the Question carries when it searches again', async () => {
    const id = await workspaceOpenedBy(question('search for policy'))

    const showingPolicy = { id, version: 1, widget: 'search', query: 'policy', results: [] }

    expect(await workspaceOpenedBy(question('search for report', showingPolicy))).toBe(id)
  })

  it('refuses a request without a question', async () => {
    expect((await assistantApiQuestion(question(''), allOff)).status).toBe(400)
    expect((await assistantApiQuestion(question(42), allOff)).status).toBe(400)
  })

  it('fails every request while assistant.fails is on', async () => {
    const response = await assistantApiQuestion(question('hello'), { ...allOff, 'assistant.fails': true })

    expect(response.status).toBe(500)
  })

  it('replies stream slowly while assistant.slow is on: the Conversation is announced at once, then each Event of the Reply comes 300 milliseconds after the one before', async () => {
    const slow = { ...allOff, 'assistant.slow': true }
    vi.useFakeTimers()
    const received: AssistantEvent['type'][] = []
    const reading = (async () => {
      for await (const { type } of assistantEvents((await assistantApiQuestion(question('hello'), slow)).body!))
        received.push(type)
    })()

    await vi.advanceTimersByTimeAsync(299)
    expect(received).toEqual(['conversation.start'])
    await vi.advanceTimersByTimeAsync(1)
    expect(received).toEqual(['conversation.start', 'message.start'])
    await vi.advanceTimersByTimeAsync(600)
    expect(received).toEqual(['conversation.start', 'message.start', 'text.delta', 'text.delta'])
    await vi.advanceTimersByTimeAsync(1200)
    await reading
    expect(received).toEqual([
      'conversation.start',
      'message.start',
      'text.delta',
      'text.delta',
      'text.delta',
      'text.delta',
      'message.end',
    ])
  })

  it('with paces set, a slow Reply keeps to them: each Event the event pace after the one before, and a Step ends the step pace after it starts', async () => {
    const slow = { ...allOff, 'assistant.slow': true }
    const paces = { event: 10, step: 100, search: 1 }
    vi.useFakeTimers()
    const received: AssistantEvent['type'][] = []
    const api = ownAssistantApi({
      engine: scriptEngine({ switches: () => slow, paces, scripts: [searchScript] }),
      widgets: () => [servedSearchWidget({ find, switches: slow, paces })],
      switches: () => slow,
      store,
    })
    const reading = (async () => {
      for await (const { type } of assistantEvents((await api.ask(question('research policy'))).body!)) received.push(type)
    })()

    await vi.advanceTimersByTimeAsync(39)
    expect(received).toEqual(['conversation.start', 'message.start', 'text.delta', 'text.delta'])
    await vi.advanceTimersByTimeAsync(1)
    expect(received.at(-1)).toBe('step.start')
    await vi.advanceTimersByTimeAsync(99)
    expect(received.at(-1)).toBe('step.start')
    await vi.advanceTimersByTimeAsync(1)
    expect(received.at(-1)).toBe('step.end')
    await vi.runAllTimersAsync()
    await reading
  })

  it('the stream drops while assistant.drops is on: it ends after part of the Reply, without message.end', async () => {
    const drops = { ...allOff, 'assistant.drops': true }

    const received = await eventsOf(await assistantApiQuestion(question('hello'), drops))

    expect(received).toEqual([
      { type: 'conversation.start', id: expect.any(String), title: 'hello' },
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'I can search ' },
      { type: 'text.delta', text: 'the documents for ' },
    ])
  })
})

describe('assistantApiQuestion, asked what the user is looking at', () => {
  const lookingAt = (workspace: unknown) =>
    new Request('http://localhost/api/assistant/questions', {
      method: 'POST',
      body: JSON.stringify({ question: 'what am I looking at?', workspace }),
    })
  const replyTo = async (workspace: unknown) =>
    replyText(await eventsOf(await assistantApiQuestion(lookingAt(workspace), allOff)))

  it('the assistant is told on the next question: it names the Query and how many results the Workspace shows', async () => {
    const results = [{ id: '6', title: 'Annual Report 2025', type: 'Report', snippet: 'Revenue.' }]

    expect(await replyTo({ id: 'w1', widget: 'search', query: 'report', results: [...results, ...results] })).toEqual('You\'re looking at 2 results for "report".')
    expect(await replyTo({ id: 'w1', widget: 'search', query: 'report', results })).toEqual('You\'re looking at 1 result for "report".')
  })

  it('says there are no results when the Query found none', async () => {
    expect(await replyTo({ id: 'w1', widget: 'search', query: 'zzzz', results: [] })).toEqual('You\'re looking at no results for "zzzz".')
  })

  it('nothing open: gives the default Reply', async () => {
    expect(await replyTo({ id: 'w1' })).toEqual('I can search the documents for you. Try "search for policy".')
  })

  it('clearing the box: says the user is not searching for anything yet', async () => {
    expect(await replyTo({ id: 'w1', widget: 'search', query: '', results: [] })).toEqual("You're not searching for anything yet.")
  })
})

describe('assistantApiQuestion, when the user changed the Workspace while it was replying', () => {

  const editTo = (id: string, query: string) =>
    assistantApiWorkspaceEdit(
      new Request(`http://localhost/api/assistant/workspaces/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ widget: 'search', query }),
      }),
      id,
      allOff,
    )

  // The Workspace the assistant opened Search for "policy" in, as its workspace.update carries it.
  async function showingPolicy() {
    const events = await eventsOf(await assistantApiQuestion(question('search for policy'), allOff))
    return events.flatMap((event) => (event.type === 'workspace.update' ? [{ ...event, type: undefined }] : []))[0]
  }

  it('no edit during the reply: changes the search directly, and bumps the version', async () => {
    const policy = await showingPolicy()

    const events = await eventsOf(await assistantApiQuestion(question('search for report', policy), allOff))

    expect(events).toContainEqual({
      type: 'workspace.update',
      id: policy.id,
      version: 2,
      widget: 'search',
      query: 'report',
      results: expect.any(Array),
    })
    expect(events.map(({ type }) => type)).not.toContain('workspace.proposal')
  })

  it('the user edits during the reply: keeps the user\'s search, and proposes the assistant\'s instead', async () => {
    const slow = { ...allOff, 'assistant.slow': true }
    const policy = await showingPolicy()
    vi.useFakeTimers()
    const replying = eventsOf(await assistantApiQuestion(question('search for report', policy), slow))

    // The Reply has begun, but the assistant has not shown its search yet.
    await vi.advanceTimersByTimeAsync(100)
    await editTo(policy.id, 'audit')
    await vi.advanceTimersByTimeAsync(3000)
    const events = await replying

    expect(events).toContainEqual({
      type: 'workspace.proposal',
      id: policy.id,
      widget: 'search',
      query: 'report',
      results: expect.any(Array),
    })
    expect(events.map(({ type }) => type)).not.toContain('workspace.update')
    expect(replyText(events)).toBe('I found 5 documents for "report".')
    // The proposal changed nothing: the user's next edit is the Workspace's third version.
    expect(await (await editTo(policy.id, 'audit')).json()).toMatchObject({ version: 3, query: 'audit' })
  })

  it('an edit that reached the API before the question was sent: the question carries it, so the search changes directly', async () => {
    const { id } = await showingPolicy()
    const audit = await (await editTo(id, 'audit')).json()

    const events = await eventsOf(await assistantApiQuestion(question('search for report', audit), allOff))

    expect(events).toContainEqual(expect.objectContaining({ type: 'workspace.update', version: 3, query: 'report' }))
  })
})

describe('assistantApiWorkspaceEdit', () => {

  const edit = (body: unknown) =>
    new Request('http://localhost/api/assistant/workspaces/w1', { method: 'PUT', body: JSON.stringify(body) })

  // A Workspace the assistant opened Search in, by its id.
  const opened = () => workspaceOpenedBy(question('search for policy'))

  it('typing in the Workspace search: searches for the new Query and answers with the Workspace\'s whole state', async () => {
    const id = await opened()

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), id, allOff)

    expect(response.status).toBe(200)
    const { widget, query, results, ...workspace } = await response.json()
    expect({ ...workspace, widget, query }).toEqual({ id, version: 2, widget: 'search', query: 'report' })
    expect(results.map(({ title }: Document) => title)).toEqual([
      'Annual Report 2025',
      'Quarterly Sales Report',
      'Incident Report: Website Outage',
      'Security Awareness Training',
      'Accessibility Statement',
    ])
  })

  it('clearing the box: answers with the empty Query and no results', async () => {
    const id = await opened()

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: '' }), id, allOff)

    expect(await response.json()).toEqual({ id, version: 2, widget: 'search', query: '', results: [] })
  })

  it('clearing the box: searches nothing, so it works even while search.fails is on', async () => {
    const id = await opened()
    const searchFails = { ...allOff, 'search.fails': true }

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: '' }), id, searchFails)

    expect(await response.json()).toEqual({ id, version: 2, widget: 'search', query: '', results: [] })
  })

  it('clearing the box: searches nothing, so it answers at once even while search.slow is on', async () => {
    const id = await opened()
    vi.useFakeTimers()
    let answered = false

    void assistantApiWorkspaceEdit(edit({ widget: 'search', query: '' }), id, { ...allOff, 'search.slow': true }).then(
      () => (answered = true),
    )

    await vi.advanceTimersByTimeAsync(0)
    expect(answered).toBe(true)
  })

  it('typing in the Workspace search takes 2 seconds while search.slow is on', async () => {
    const id = await opened()
    vi.useFakeTimers()
    let answered = false

    void assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), id, {
      ...allOff,
      'search.slow': true,
    }).then(() => (answered = true))

    await vi.advanceTimersByTimeAsync(1999)
    expect(answered).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(answered).toBe(true)
  })

  it("the user's search fails: fails while search.fails is on", async () => {
    const id = await opened()
    const searchFails = { ...allOff, 'search.fails': true }

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), id, searchFails)

    expect(response.status).toBe(500)
  })

  it('fails while assistant.fails is on', async () => {
    const fails = { ...allOff, 'assistant.fails': true }

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), 'w1', fails)

    expect(response.status).toBe(500)
  })

  it('refuses an edit of a Widget it does not have, or without a Query', async () => {
    const id = await opened()

    expect((await assistantApiWorkspaceEdit(edit({ widget: 'chart', query: 'x' }), id, allOff)).status).toBe(400)
    expect((await assistantApiWorkspaceEdit(edit({ widget: 'search' }), id, allOff)).status).toBe(400)
  })

  it('does not know a Workspace it never made', async () => {
    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), 'never-made', allOff)

    expect(response.status).toBe(404)
  })
})

describe('assistantApiQuestion, in Conversations', () => {
  const inConversation = (conversation: string, text: string, workspace?: unknown) =>
    new Request('http://localhost/api/assistant/questions', {
      method: 'POST',
      body: JSON.stringify({ question: text, conversation, workspace }),
    })

  // Asks a first Question, and gives back all the Events of its answer.
  const firstQuestion = async (text: string) => eventsOf(await assistantApiQuestion(question(text), allOff))

  // The id of the Conversation a first Question made.
  const conversationMadeBy = async (text: string) => {
    const [start] = await firstQuestion(text)
    return start.type === 'conversation.start' ? start.id : undefined
  }

  const list = async () => (await assistantApiConversations(allOff)).json()
  const record = async (id: string) => (await assistantApiConversation(id, allOff)).json()

  it('a new conversation gets its own address: the first question makes a Conversation, titled by the question, and History lists it', async () => {
    const id = await conversationMadeBy('search for policy')

    expect(id).toEqual(expect.any(String))
    expect((await list())[0]).toEqual({ id, title: 'search for policy' })
  })

  it('a question in a Conversation adds its Turn there, and makes no new Conversation', async () => {
    const id = (await conversationMadeBy('hello'))!

    const events = await eventsOf(await assistantApiQuestion(inConversation(id, 'hi again'), allOff))

    expect(events.map(({ type }) => type)).not.toContain('conversation.start')
    expect((await list())[0]).toEqual({ id, title: 'hello' })
    expect((await record(id)).turns).toEqual([
      { question: 'hello', parts: [said(defaultReply)] },
      { question: 'hi again', parts: [said(defaultReply)] },
    ])
  })

  it('newest first: lists the most recently started Conversation at the top', async () => {
    const policy = await conversationMadeBy('search for policy')
    const report = await conversationMadeBy('search for report')

    expect((await list()).slice(0, 2)).toEqual([
      { id: report, title: 'search for report' },
      { id: policy, title: 'search for policy' },
    ])
  })

  it('long titles: cuts a first question longer than 40 characters to 40, ending with "…"', async () => {
    const events = await firstQuestion('search for the remote working policy and the travel guidelines')

    expect(events[0]).toEqual({
      type: 'conversation.start',
      id: expect.any(String),
      title: 'search for the remote working policy and…',
    })
  })

  it('reloading a conversation: gives back its Turns and its Workspace, as it left them', async () => {
    const id = (await conversationMadeBy('search for policy'))!

    expect(await record(id)).toEqual({
      id,
      title: 'search for policy',
      turns: [{ question: 'search for policy', parts: [said('I found 5 documents for "policy".')] }],
      workspace: {
        id: expect.any(String),
        version: 1,
        widget: 'search',
        query: 'policy',
        results: expect.arrayContaining([expect.objectContaining({ title: 'Annual Leave Policy' })]),
      },
    })
  })

  it('a Conversation where the assistant opened no Widget has no Workspace', async () => {
    const id = (await conversationMadeBy('hello'))!

    expect((await record(id)).workspace).toBeNull()
  })

  it("the Workspace belongs to its Conversation: the user's edit and the assistant's next search there change it", async () => {
    const id = (await conversationMadeBy('search for policy'))!
    const policy = (await record(id)).workspace
    await assistantApiWorkspaceEdit(
      new Request(`http://localhost/api/assistant/workspaces/${policy.id}`, {
        method: 'PUT',
        body: JSON.stringify({ widget: 'search', query: 'audit' }),
      }),
      policy.id,
      allOff,
    )
    const audit = (await record(id)).workspace

    await eventsOf(await assistantApiQuestion(inConversation(id, 'search for report', audit), allOff))

    expect(audit).toMatchObject({ id: policy.id, version: 2, query: 'audit' })
    expect((await record(id)).workspace).toMatchObject({ id: policy.id, version: 3, query: 'report' })
  })

  it('unknown conversation: does not know a Conversation it never made', async () => {
    expect((await assistantApiConversation('nope', allOff)).status).toBe(404)
    expect((await assistantApiQuestion(inConversation('nope', 'hello'), allOff)).status).toBe(404)
  })

  it('History fails to load: listing and opening Conversations fail while assistant.fails is on', async () => {
    const id = (await conversationMadeBy('hello'))!
    const fails = { ...allOff, 'assistant.fails': true }

    expect((await assistantApiConversations(fails)).status).toBe(500)
    expect((await assistantApiConversation(id, fails)).status).toBe(500)
  })

  it('the stream drops: the Conversation keeps only the Turns whose Reply was complete', async () => {
    const id = (await conversationMadeBy('hello'))!
    const drops = { ...allOff, 'assistant.drops': true }

    await eventsOf(await assistantApiQuestion(inConversation(id, 'hi again'), drops))

    expect((await record(id)).turns).toEqual([
      { question: 'hello', parts: [said(defaultReply)] },
    ])
  })

  it('stopping the first question before the Conversation is announced makes no Conversation', async () => {
    const slow = { ...allOff, 'assistant.slow': true }
    const before = await list()
    vi.useFakeTimers()

    const response = await assistantApiQuestion(question('stopped early'), slow)
    await response.body!.cancel()
    await vi.advanceTimersByTimeAsync(3000)

    expect(await list()).toEqual(before)
  })

  it('stopping right after message.end: the Conversation keeps the complete Reply the user saw', async () => {
    const id = (await conversationMadeBy('hello'))!
    const reader = (await assistantApiQuestion(inConversation(id, 'hi again'), allOff)).body!.getReader()
    const decoder = new TextDecoder()
    let received = ''

    while (!received.includes('event: message.end')) received += decoder.decode((await reader.read()).value)
    await reader.cancel()

    expect((await record(id)).turns).toHaveLength(2)
  })

  it('a failed question makes no Conversation', async () => {
    const before = await list()

    await assistantApiQuestion(question('hello'), { ...allOff, 'assistant.fails': true })

    expect(await list()).toEqual(before)
  })
})

describe('assistantApiQuestion, renaming and deleting Conversations', () => {
  const conversationMadeBy = async (text: string) => {
    const [start] = await eventsOf(await assistantApiQuestion(question(text), allOff))
    return start.type === 'conversation.start' ? start.id : ''
  }
  const rename = (id: string, body: unknown, switches = allOff) =>
    assistantApiConversationRename(
      new Request(`http://localhost/api/assistant/conversations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
      id,
      switches,
    )
  const list = async () => (await assistantApiConversations(allOff)).json()

  it('renaming: answers with the new title, and lists and opens the Conversation with it', async () => {
    const id = await conversationMadeBy('search for policy')

    const response = await rename(id, { title: 'Policy review' })

    expect(await response.json()).toEqual({ id, title: 'Policy review' })
    expect((await list())[0]).toEqual({ id, title: 'Policy review' })
    expect((await (await assistantApiConversation(id, allOff)).json()).title).toBe('Policy review')
  })

  it('renaming trims the title', async () => {
    const id = await conversationMadeBy('search for policy')

    expect(await (await rename(id, { title: '  Policy review  ' })).json()).toEqual({ id, title: 'Policy review' })
  })

  it('an empty name: refuses it, and keeps the title', async () => {
    const id = await conversationMadeBy('search for policy')

    expect((await rename(id, { title: '  ' })).status).toBe(400)
    expect((await rename(id, {})).status).toBe(400)
    expect((await list())[0]).toEqual({ id, title: 'search for policy' })
  })

  it('does not rename a Conversation it never made', async () => {
    expect((await rename('nope', { title: 'Policy review' })).status).toBe(404)
  })

  it('deleting a conversation: no longer lists or opens it, nor takes Questions or Edits in it', async () => {
    const id = await conversationMadeBy('search for policy')
    const workspaceId = (await (await assistantApiConversation(id, allOff)).json()).workspace.id

    expect((await assistantApiConversationDelete(id, allOff)).status).toBe(204)

    expect((await list()).map((entry: { id: string }) => entry.id)).not.toContain(id)
    expect((await assistantApiConversation(id, allOff)).status).toBe(404)
    const inIt = new Request('http://localhost/api/assistant/questions', {
      method: 'POST',
      body: JSON.stringify({ question: 'hello', conversation: id }),
    })
    expect((await assistantApiQuestion(inIt, allOff)).status).toBe(404)
    const edit = new Request(`http://localhost/api/assistant/workspaces/${workspaceId}`, {
      method: 'PUT',
      body: JSON.stringify({ widget: 'search', query: 'report' }),
    })
    expect(
      (await assistantApiWorkspaceEdit(edit, workspaceId, allOff))
        .status,
    ).toBe(404)
  })

  it('does not delete a Conversation it never made', async () => {
    expect((await assistantApiConversationDelete('nope', allOff)).status).toBe(404)
  })

  it('rename or delete fails: both fail while assistant.fails is on, and change nothing', async () => {
    const id = await conversationMadeBy('search for policy')
    const fails = { ...allOff, 'assistant.fails': true }

    expect((await rename(id, { title: 'Policy review' }, fails)).status).toBe(500)
    expect((await assistantApiConversationDelete(id, fails)).status).toBe(500)
    expect((await list())[0]).toEqual({ id, title: 'search for policy' })
  })
})

describe('assistantApiQuestion, looking something up', () => {
  // The Events of the Reply that are not its text, each Step's id left out.
  const steps = (events: AssistantEvent[]) =>
    events.flatMap((event) =>
      event.type === 'step.start' || event.type === 'step.end' ? [{ ...event, id: undefined }] : [],
    )

  it('"research policy": says it will look, searches the documents, finding every match as /search does, and reads the closest in two steps, then answers', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('research policy'), allOff))

    expect(events.map(({ type }) => type)).toEqual([
      'conversation.start',
      'message.start',
      'text.delta',
      'text.delta',
      'step.start',
      'step.end',
      'step.start',
      'step.end',
      'text.delta',
      'text.delta',
      'text.delta',
      'text.delta',
      'text.delta',
      'text.delta',
      'text.delta',
      'text.delta',
      'text.delta',
      'message.end',
    ])
    expect(steps(events)).toEqual([
      { type: 'step.start', id: undefined, title: 'Searching for "policy"' },
      {
        type: 'step.end',
        id: undefined,
        title: 'Searched for "policy" · 5 documents',
        detail: [
          'Annual Leave Policy',
          'Remote Working Policy',
          'Expenses Policy',
          'Travel Guidelines',
          'Data Protection Policy',
        ],
      },
      { type: 'step.start', id: undefined, title: 'Reading "Annual Leave Policy"' },
      {
        type: 'step.end',
        id: undefined,
        title: 'Read "Annual Leave Policy"',
        detail: ['How many days off you get each year and how to book them.'],
      },
    ])
    expect(replyText(events)).toBe(
      'Let me look that up.' +
        'I found 5 documents about "policy". The closest is **Annual Leave Policy**, which says: "How many days off you get each year and how to book them."',
    )
  })

  it('each step ends with the id it started with, and the two steps have ids of their own', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('research policy'), allOff))

    const ids = events.flatMap((event) => (event.type === 'step.start' || event.type === 'step.end' ? [event.id] : []))
    expect(ids[0]).toBe(ids[1])
    expect(ids[2]).toBe(ids[3])
    expect(ids[0]).not.toBe(ids[2])
  })

  it('researches in any case, and says "1 document" when one matches', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('RESEARCH brand'), allOff))

    expect(steps(events)[1]).toEqual({ type: 'step.end', id: undefined, title: 'Searched for "brand" · 1 document', detail: ['Brand Guidelines'] })
  })

  it('a step finds nothing: "research zzzz" searches in one step that found no documents, and says so', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('research zzzz'), allOff))

    expect(steps(events)).toEqual([
      { type: 'step.start', id: undefined, title: 'Searching for "zzzz"' },
      { type: 'step.end', id: undefined, title: 'Searched for "zzzz" · no documents', detail: [] },
    ])
    expect(replyText(events)).toBe('Let me look that up.I found no documents about "zzzz".')
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('a step fails while search.fails is on: the step is marked failed, and the Reply still finishes', async () => {
    const searchFails = { ...allOff, 'search.fails': true }

    const events = await eventsOf(await assistantApiQuestion(question('research policy'), searchFails))

    expect(steps(events)).toEqual([
      { type: 'step.start', id: undefined, title: 'Searching for "policy"' },
      { type: 'step.end', id: undefined, title: 'Search for "policy" failed', failed: true },
    ])
    expect(replyText(events)).toBe('Let me look that up.I could not look up "policy": the search failed.')
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('looking something up leaves the Workspace alone: no Workspace Event, and none for the Conversation', async () => {
    const showingReport = { id: 'w1', version: 1, widget: 'search', query: 'report', results: [] }
    const events = await eventsOf(await assistantApiQuestion(question('research policy', showingReport), allOff))

    expect(events.map(({ type }) => type)).not.toContain('workspace.update')
    expect(events.map(({ type }) => type)).not.toContain('workspace.proposal')
    const [start] = events
    const kept = await (await assistantApiConversation(start.type === 'conversation.start' ? start.id : '', allOff)).json()
    expect(kept.workspace).toBeNull()
  })

  it("keeps the Turn with its Reply's timeline: its text and its steps, in order, each step as it ended", async () => {
    const [start] = await eventsOf(await assistantApiQuestion(question('research zzzz'), allOff))

    const kept = await (await assistantApiConversation(start.type === 'conversation.start' ? start.id : '', allOff)).json()
    expect(kept.turns).toEqual([
      {
        question: 'research zzzz',
        parts: [
          said('Let me look that up.'),
          { type: 'step', title: 'Searched for "zzzz" · no documents', detail: [] },
          said('I found no documents about "zzzz".'),
        ],
      },
    ])
  })

  it('a failed step stays failed: the Turn keeps it failed, with the same wording', async () => {
    const searchFails = { ...allOff, 'search.fails': true }
    const [start] = await eventsOf(await assistantApiQuestion(question('research policy'), searchFails))

    const kept = await (await assistantApiConversation(start.type === 'conversation.start' ? start.id : '', allOff)).json()
    expect(kept.turns).toEqual([
      {
        question: 'research policy',
        parts: [
          said('Let me look that up.'),
          { type: 'step', title: 'Search for "policy" failed', failed: true },
          said('I could not look up "policy": the search failed.'),
        ],
      },
    ])
  })

  it('the stream drops while assistant.drops is on: it ends while the first step is still running', async () => {
    const drops = { ...allOff, 'assistant.drops': true }

    const events = await eventsOf(await assistantApiQuestion(question('research policy'), drops))

    expect(events.map(({ type }) => type)).toEqual([
      'conversation.start',
      'message.start',
      'text.delta',
      'text.delta',
      'step.start',
    ])
  })

  it('replies stream slowly while assistant.slow is on: a step runs for 1.5 seconds, so its spinner can be seen', async () => {
    const slow = { ...allOff, 'assistant.slow': true }
    vi.useFakeTimers()
    const received: AssistantEvent['type'][] = []
    const reading = (async () => {
      const response = await assistantApiQuestion(question('research zzzz'), slow)
      for await (const { type } of assistantEvents(response.body!)) received.push(type)
    })()

    // conversation.start at once, message.start and two text.deltas, then the step starts.
    await vi.advanceTimersByTimeAsync(1200)
    expect(received.at(-1)).toBe('step.start')
    await vi.advanceTimersByTimeAsync(1499)
    expect(received.at(-1)).toBe('step.start')
    await vi.advanceTimersByTimeAsync(1)
    expect(received.at(-1)).toBe('step.end')
    await vi.advanceTimersByTimeAsync(3000)
    await reading
    expect(received.at(-1)).toBe('message.end')
  })

  it('showing a search is unchanged: "search for policy" takes no step', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('search for policy'), allOff))

    expect(steps(events)).toEqual([])
  })
})

describe('assistantApiQuestion, thinking first', () => {
  // The Reply's parts as they came: each run of thinking or text put together, and each Step as it ended.
  const timeline = (events: AssistantEvent[]) =>
    events.reduce<string[]>((parts, event) => {
      const part =
        event.type === 'thinking.delta'
          ? ['thinking', event.text]
          : event.type === 'text.delta'
            ? ['text', event.text]
            : event.type === 'step.end'
              ? ['step', event.title]
              : undefined
      if (!part) return parts
      const [kind, text] = part
      const last = parts.at(-1)
      return kind !== 'step' && last?.startsWith(`${kind}: `)
        ? [...parts.slice(0, -1), last + text]
        : [...parts, `${kind}: ${text}`]
    }, [])

  it('"think first", in any case: thinks, looks something up in a step, says what it found, thinks again, and answers', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('Think First'), allOff))

    expect(timeline(events)).toEqual([
      'thinking: The user wants me to think before I answer. I should look up the policies first, then say which matters most.',
      'step: Searched for "policy" · 5 documents',
      'text: I found 5 documents about "policy".',
      'thinking: Which of them is closest? Annual Leave Policy comes first, so I will name that one.',
      'text: The closest is **Annual Leave Policy**.',
    ])
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('thinking streams: its thinking comes a few words at a time', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('think first'), allOff))

    expect(events.filter(({ type }) => type === 'thinking.delta').length).toBeGreaterThan(2)
  })

  it("keeps the Turn with its Reply's whole timeline: its thinking, step and text, in order", async () => {
    const [start] = await eventsOf(await assistantApiQuestion(question('think first'), allOff))

    const kept = await (await assistantApiConversation(start.type === 'conversation.start' ? start.id : '', allOff)).json()
    expect(kept.turns).toEqual([
      {
        question: 'think first',
        parts: [
          {
            type: 'thinking',
            text: 'The user wants me to think before I answer. I should look up the policies first, then say which matters most.',
          },
          {
            type: 'step',
            title: 'Searched for "policy" · 5 documents',
            detail: [
              'Annual Leave Policy',
              'Remote Working Policy',
              'Expenses Policy',
              'Travel Guidelines',
              'Data Protection Policy',
            ],
          },
          said('I found 5 documents about "policy".'),
          { type: 'thinking', text: 'Which of them is closest? Annual Leave Policy comes first, so I will name that one.' },
          said('The closest is **Annual Leave Policy**.'),
        ],
      },
    ])
  })

  it('stopped partway: a Reply to "think first" stopped while it thinks is not kept', async () => {
    const slow = { ...allOff, 'assistant.slow': true }
    const [start] = await eventsOf(await assistantApiQuestion(question('hello'), allOff))
    const id = start.type === 'conversation.start' ? start.id : ''
    vi.useFakeTimers()

    const response = await assistantApiQuestion(
      new Request('http://localhost/api/assistant/questions', {
        method: 'POST',
        body: JSON.stringify({ question: 'think first', conversation: id }),
      }),
      slow,
    )
    const reader = response.body!.getReader()
    await vi.advanceTimersByTimeAsync(1000)
    await reader.cancel()
    await vi.advanceTimersByTimeAsync(30000)

    const kept = await (await assistantApiConversation(id, allOff)).json()
    expect(kept.turns).toEqual([{ question: 'hello', parts: [said(defaultReply)] }])
  })
})

describe('the app\'s own Assistant API, given what it needs', () => {
  const script = scriptEngine({ switches: () => allOff, scripts: [searchScript] })
  const widgets = () => [servedSearchWidget({ find, switches: allOff })]

  it('keeps its Conversations in the store it is given, which another store does not share', async () => {
    const kept = inMemoryStore()
    const given = ownAssistantApi({ engine: script, widgets, switches: () => allOff, store: kept })
    const [start] = await eventsOf(await given.ask(question('hello')))
    const id = start?.type === 'conversation.start' ? start.id : ''

    expect(given.getConversation(id).status).toBe(200)
    expect(ownAssistantApi({ engine: script, widgets, switches: () => allOff, store: kept }).getConversation(id).status).toBe(200)
    expect(ownAssistantApi({ engine: script, widgets, switches: () => allOff, store: inMemoryStore() }).getConversation(id).status).toBe(
      404,
    )
  })

  it('serves each Widget as it is given: Search finds documents as it was given', async () => {
    const onlyOne: Document = { id: 'x', title: 'Only Policy', type: 'Policy', snippet: 'The one document.' }
    const given = ownAssistantApi({
      engine: script,
      widgets: () => [servedSearchWidget({ find: fakeDocuments([onlyOne]), switches: allOff })],
      switches: () => allOff,
      store: inMemoryStore(),
    })

    const events = await eventsOf(await given.ask(question('search for policy')))

    expect(events).toContainEqual(expect.objectContaining({ type: 'workspace.update', results: [onlyOne] }))
  })

  it('reads the Dev switches on each request', async () => {
    let switches = allOff
    const given = ownAssistantApi({ engine: script, widgets, switches: () => switches, store: inMemoryStore() })

    switches = { ...allOff, 'assistant.fails': true }

    expect(given.listConversations().status).toBe(500)
  })
})

describe("the app's own Assistant API, for a user whose Manifest leaves out Search", () => {
  // As the app's wiring hands it over: the script has its part for Search, but the API is given no Widget.
  const withoutSearch = () =>
    ownAssistantApi({
      engine: scriptEngine({ switches: () => allOff, scripts: [searchScript] }),
      widgets: () => [],
      switches: () => allOff,
      store,
    })

  it('the Manifest turns it on: "search for policy" opens no Search Widget, and the script says what it says without one', async () => {
    const events = await eventsOf(await withoutSearch().ask(question('search for policy')))

    expect(events.map(({ type }) => type)).toEqual([
      'conversation.start',
      'message.start',
      'text.delta',
      'text.delta',
      'text.delta',
      'text.delta',
      'message.end',
    ])
    expect(replyText(events)).toBe('I have nothing to show you here yet. Try "show me formatting".')
  })

  it('the Manifest turns it on: the script looks nothing up either, so "research policy" takes no step', async () => {
    const events = await eventsOf(await withoutSearch().ask(question('research policy')))

    expect(events.map(({ type }) => type)).not.toContain('step.start')
    expect(replyText(events)).toBe('I have nothing to show you here yet. Try "show me formatting".')
  })

  it('the Manifest turns it on: an Edit of Search is refused, and the Workspace stays as it was', async () => {
    const id = (await workspaceOpenedBy(question('search for policy'))) ?? ''
    const edit = new Request(`http://localhost/api/assistant/workspaces/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ widget: 'search', query: 'report' }),
    })

    expect((await withoutSearch().editWorkspace(edit, id)).status).toBe(400)
    expect(store.workspaces.get(id)).toMatchObject({ version: 1, query: 'policy' })
  })
})
