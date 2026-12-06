import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotFound, Outdated, Refused, type AssistantEvent, type Workspace, type WorkspaceEdit } from './assistant.logic'
import { assistantApiContract } from './assistantApi.logic.contract'
import type { FoundDocument } from '../search/search.logic'
import { inMemoryStore, ownAssistantApi } from './ownAssistantApi.logic'
import { allOff, type DevSwitches } from '../shell/devSwitches.logic'
import { fakeDocuments } from '../search/fakeDocuments.logic'
import type { Document } from '../documents/document.logic'
import { fakeReadDocument } from '../documents/fakeReadDocument.logic'
import { scriptEngine } from './scriptEngine.logic'
import { searchScript } from '../search/searchScript.logic'
import { servedSearchWidget } from '../search/searchWidget.logic'

// The documents the tests search: the sample, a copy of the fixture's; and the one they read, the outage report.
const find = fakeDocuments()
const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'An expired certificate took the website down for two hours.',
  body: { format: 'markdown', text: '## What happened' },
}
const read = fakeReadDocument({ documents: [outage] })

assistantApiContract("the app's own Assistant API", () =>
  ownAssistantApi({
    engine: scriptEngine({ switches: () => allOff, scripts: [searchScript()] }),
    widgets: () => [servedSearchWidget({ find, read, switches: allOff })],
    store: inMemoryStore(),
  }),
)

// The app's own Assistant API, as the app puts it together, with the scripted Engine and Search as its one Widget,
// over the fake documents, with these Dev switches, with a fresh store for each test.
let store = inMemoryStore()
beforeEach(() => {
  store = inMemoryStore()
})
const api = (switches: DevSwitches = allOff) =>
  ownAssistantApi({
    engine: scriptEngine({ switches: () => switches, scripts: [searchScript()] }),
    widgets: () => [servedSearchWidget({ find, read, switches })],
    store,
  })

afterEach(() => vi.useRealTimers())

// What a Question is asked with: the Dev switches of the request, the Workspace snapshot it carries (as the UI sends
// it, which may be only part of a Workspace), and the Conversation it is asked in.
type Asking = { switches?: DevSwitches; workspace?: object; conversation?: string }

// The Events of the Reply to this Question, as the API sends them.
const replying = (question: string, { switches, workspace, conversation }: Asking = {}) =>
  api(switches).ask(question, workspace as Workspace, conversation)

// All the Events of the Reply to this Question.
const ask = (question: string, asking: Asking = {}) => all(replying(question, asking))

async function all(events: AsyncIterable<AssistantEvent>) {
  const received: AssistantEvent[] = []
  for await (const event of events) received.push(event)
  return received
}

// The user's Edit of the Search Widget in the Workspace with this id, as the API answers it.
const editTo = (id: string, query: string, switches = allOff) => api(switches).editWorkspace(id, { widget: 'search', query })

// What the mock assistant says to a Question it does not recognise.
const defaultReply = 'I can search the documents for you. Try "search for policy".'

// A kept part of a Reply that is text.
const said = (text: string) => ({ type: 'text', text })

// The Reply's text, all its pieces put together.
const replyText = (events: AssistantEvent[]) =>
  events.flatMap((event) => (event.type === 'text.delta' ? [event.text] : [])).join('')

// The id of the Conversation these Events announced.
const startedBy = (events: AssistantEvent[]) => (events[0]?.type === 'conversation.start' ? events[0].id : '')

// The id of the Conversation a first Question made.
const conversationMadeBy = async (question: string, switches = allOff) => startedBy(await ask(question, { switches }))

// The id of the Workspace the assistant's search opened, as its workspace.update carries it.
async function workspaceOpenedBy(question: string, asking: Asking = {}) {
  const events = await ask(question, asking)
  return events.flatMap((event) => (event.type === 'workspace.update' ? [event.id] : []))[0] ?? ''
}

// The Conversation with this id, as the API keeps it.
const record = (id: string) => api().getConversation(id)

// The Conversations, as History lists them.
const list = () => api().listConversations()

describe('asking a Question', () => {
  it('answers a question it does not recognise with Events carrying the default Reply', async () => {
    expect(await ask('hello')).toEqual([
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
    const events = await ask('search for policy')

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
    const [, , , update] = events as [unknown, unknown, unknown, { results: FoundDocument[] }]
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
    const events = await ask('FIND report')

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
    const events = await ask('Show me formatting')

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
    expect(replyText(await ask('show me HTML'))).toBe('Here is some HTML: <b>bold</b><script>alert(1)</script>')
  })

  it('says "1 document" when one document matches', async () => {
    expect(replyText(await ask('search for brand'))).toBe('I found 1 document for "brand".')
  })

  it('says the search failed while search.fails is on, and leaves the Workspace alone', async () => {
    const events = await ask('search for policy', { switches: { ...allOff, 'search.fails': true } })

    expect(replyText(events)).toBe('I could not search for "policy": the search failed.')
    expect(events.map(({ type }) => type)).not.toContain('workspace.update')
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('says it found no documents when nothing matches', async () => {
    const events = await ask('search for zzzz')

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
    const first = await workspaceOpenedBy('search for policy')
    const second = await workspaceOpenedBy('search for policy')

    expect(first).toEqual(expect.any(String))
    expect(second).not.toBe(first)
  })

  it('changes the Workspace the Question carries when it searches again', async () => {
    const id = await workspaceOpenedBy('search for policy')

    const showingPolicy = { id, version: 1, widget: 'search', query: 'policy', results: [] }

    expect(await workspaceOpenedBy('search for report', { workspace: showingPolicy })).toBe(id)
  })

  it('refuses a Question with no text', async () => {
    await expect(ask('')).rejects.toThrow(Refused)
    await expect(ask('   ')).rejects.toThrow(Refused)
  })

  it('replies stream slowly while assistant.slow is on: the Conversation is announced at once, then each Event of the Reply comes 300 milliseconds after the one before', async () => {
    vi.useFakeTimers()
    const received: AssistantEvent['type'][] = []
    const reading = (async () => {
      for await (const { type } of replying('hello', { switches: { ...allOff, 'assistant.slow': true } })) received.push(type)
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
    const paced = ownAssistantApi({
      engine: scriptEngine({ switches: () => slow, paces, scripts: [searchScript()] }),
      widgets: () => [servedSearchWidget({ find, read, switches: slow, paces })],
      store,
    })
    const reading = (async () => {
      for await (const { type } of paced.ask('research policy', undefined)) received.push(type)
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
    const received = await ask('hello', { switches: { ...allOff, 'assistant.drops': true } })

    expect(received).toEqual([
      { type: 'conversation.start', id: expect.any(String), title: 'hello' },
      { type: 'message.start', id: expect.any(String) },
      { type: 'text.delta', text: 'I can search ' },
      { type: 'text.delta', text: 'the documents for ' },
    ])
  })
})

describe('asking a Question, asked what the user is looking at', () => {
  const replyTo = async (workspace: object) => replyText(await ask('what am I looking at?', { workspace }))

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

describe('asking a Question, when the user changed the Workspace while it was replying', () => {
  // The Workspace the assistant opened Search for "policy" in, as its workspace.update carries it.
  async function showingPolicy() {
    const events = await ask('search for policy')
    return events.flatMap(({ type, ...event }) => (type === 'workspace.update' ? [event as { id: string }] : []))[0]!
  }

  it('no edit during the reply: changes the search directly, and bumps the version', async () => {
    const policy = await showingPolicy()

    const events = await ask('search for report', { workspace: policy })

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

  it("the user edits during the reply: keeps the user's search, and proposes the assistant's instead", async () => {
    const policy = await showingPolicy()
    vi.useFakeTimers()
    const reply = ask('search for report', { workspace: policy, switches: { ...allOff, 'assistant.slow': true } })

    // The Reply has begun, but the assistant has not shown its search yet.
    await vi.advanceTimersByTimeAsync(100)
    await editTo(policy.id, 'audit')
    await vi.advanceTimersByTimeAsync(3000)
    const events = await reply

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
    expect(await editTo(policy.id, 'audit')).toMatchObject({ version: 3, query: 'audit' })
  })

  it('an edit that reached the API before the question was sent: the question carries it, so the search changes directly', async () => {
    const { id } = await showingPolicy()
    const audit = await editTo(id, 'audit')

    const events = await ask('search for report', { workspace: audit })

    expect(events).toContainEqual(expect.objectContaining({ type: 'workspace.update', version: 3, query: 'report' }))
  })
})

describe("the user's Edit of the Workspace", () => {
  // A Workspace the assistant opened Search in, by its id.
  const opened = () => workspaceOpenedBy('search for policy')

  it("typing in the Workspace search: searches for the new Query and answers with the Workspace's whole state", async () => {
    const id = await opened()

    const { widget, query, results, ...workspace } = await editTo(id, 'report')

    expect({ ...workspace, widget, query }).toEqual({ id, version: 2, widget: 'search', query: 'report' })
    expect((results as FoundDocument[]).map(({ title }) => title)).toEqual([
      'Annual Report 2025',
      'Quarterly Sales Report',
      'Incident Report: Website Outage',
      'Security Awareness Training',
      'Accessibility Statement',
    ])
  })

  it('clearing the box: answers with the empty Query and no results', async () => {
    const id = await opened()

    expect(await editTo(id, '')).toEqual({ id, version: 2, widget: 'search', query: '', results: [] })
  })

  it('clearing the box: searches nothing, so it works even while search.fails is on', async () => {
    const id = await opened()

    expect(await editTo(id, '', { ...allOff, 'search.fails': true })).toEqual({ id, version: 2, widget: 'search', query: '', results: [] })
  })

  it('clearing the box: searches nothing, so it answers at once even while search.slow is on', async () => {
    const id = await opened()
    vi.useFakeTimers()
    let answered = false

    void editTo(id, '', { ...allOff, 'search.slow': true }).then(() => (answered = true))

    await vi.advanceTimersByTimeAsync(0)
    expect(answered).toBe(true)
  })

  it('typing in the Workspace search takes 2 seconds while search.slow is on', async () => {
    const id = await opened()
    vi.useFakeTimers()
    let answered = false

    void editTo(id, 'report', { ...allOff, 'search.slow': true }).then(() => (answered = true))

    await vi.advanceTimersByTimeAsync(1999)
    expect(answered).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(answered).toBe(true)
  })

  it("the user's search fails: fails while search.fails is on", async () => {
    const id = await opened()

    await expect(editTo(id, 'report', { ...allOff, 'search.fails': true })).rejects.toThrow()
  })

  it('refuses an edit of a Widget it does not have, or without a Query', async () => {
    const id = await opened()

    await expect(api().editWorkspace(id, { widget: 'chart', query: 'x' })).rejects.toThrow(Refused)
    await expect(api().editWorkspace(id, { widget: 'search' })).rejects.toThrow(Refused)
  })

  it('does not know a Workspace it never made', async () => {
    await expect(editTo('never-made', 'report')).rejects.toThrow(NotFound)
  })
})

describe("reading a document in the Workspace's Search", () => {
  const theOutage = { id: '9', title: 'Incident Report: Website Outage', type: 'Report', summary: outage.summary }

  // A Conversation in which the assistant showed Search for "report" and the user opened the outage report there: its
  // id, and its Workspace as the API answered the user's Edit.
  async function readingTheOutage(switches = allOff) {
    const conversation = await conversationMadeBy('search for report')
    const { id } = (await record(conversation))!.workspace!
    const workspace = await api(switches).editWorkspace(id, { widget: 'search', document: '9' })
    return { conversation, workspace }
  }

  it('opening a result: the Workspace keeps the search and refers to the document, without its text', async () => {
    const { workspace } = await readingTheOutage()

    expect(workspace).toMatchObject({ version: 2, widget: 'search', query: 'report', document: theOutage })
    expect(workspace.results).toHaveLength(5)
  })

  it('back to results: the Workspace shows the same search, with no document', async () => {
    const { workspace } = await readingTheOutage()

    const back = await api().editWorkspace(workspace.id, { widget: 'search', document: null })

    expect(back).toMatchObject({ version: 3, query: 'report', results: workspace.results })
    expect(back).not.toHaveProperty('document')
  })

  it('the assistant knows what I am reading: "what is this about?" answers from its title and summary', async () => {
    const { conversation, workspace } = await readingTheOutage()

    const events = await ask('what is this about?', { conversation, workspace })

    expect(replyText(events)).toBe(
      "You're reading **Incident Report: Website Outage** (Report). An expired certificate took the website down for two hours.",
    )
  })

  it("the assistant's new search: shows its results, and the document is closed", async () => {
    const { conversation, workspace } = await readingTheOutage()

    const events = await ask('search for policy', { conversation, workspace })

    const update = events.find(({ type }) => type === 'workspace.update')
    expect(update).toMatchObject({ version: 3, query: 'policy' })
    expect(update).not.toHaveProperty('document')
  })

  it("the assistant's search while I'm reading: keeps the document I opened, and proposes the search", async () => {
    const conversation = await conversationMadeBy('search for report')
    const report = (await record(conversation))!.workspace!
    vi.useFakeTimers()
    const reply = ask('search for policy', { conversation, workspace: report, switches: { ...allOff, 'assistant.slow': true } })

    // The Reply has begun, but the assistant has not shown its search yet.
    await vi.advanceTimersByTimeAsync(100)
    await api().editWorkspace(report.id, { widget: 'search', document: '9' })
    await vi.advanceTimersByTimeAsync(3000)
    const events = await reply

    expect(events).toContainEqual(expect.objectContaining({ type: 'workspace.proposal', query: 'policy' }))
    expect((await record(conversation))?.workspace).toMatchObject({ query: 'report', document: theOutage })
  })

  it('reopening the Conversation: its Workspace still has the document open', async () => {
    const { conversation } = await readingTheOutage()

    expect((await record(conversation))?.workspace).toMatchObject({ version: 2, query: 'report', document: theOutage })
  })

  it("the document can't be loaded: opening it fails while documents.fails is on, and the Workspace keeps the search", async () => {
    const conversation = await conversationMadeBy('search for report')
    const { id } = (await record(conversation))!.workspace!

    await expect(api({ ...allOff, 'documents.fails': true }).editWorkspace(id, { widget: 'search', document: '9' })).rejects.toThrow()
    expect((await record(conversation))?.workspace).not.toHaveProperty('document')
  })

  it('refuses opening a document no document has the id of', async () => {
    const conversation = await conversationMadeBy('search for report')
    const { id } = (await record(conversation))!.workspace!

    await expect(api().editWorkspace(id, { widget: 'search', document: '99' })).rejects.toThrow(Refused)
  })
})

describe('an Edit made while the Workspace changed', () => {
  // The app's own Assistant API, sharing the tests' store, whose reading of a document answers only once `answer()` is
  // called: the user's opening of a document waits on it.
  function readingSlowly() {
    let answer = () => {}
    const answered = new Promise<void>((resolve) => (answer = resolve))
    const slowRead: typeof read = async (id) => {
      await answered
      return read(id)
    }
    const slow = ownAssistantApi({
      engine: scriptEngine({ switches: () => allOff, scripts: [searchScript()] }),
      widgets: () => [servedSearchWidget({ find, read: slowRead, switches: allOff })],
      store,
    })
    return { api: slow, answer }
  }

  it('a faster "Back to results" lands while the document is read: the opening is refused as out of date, and the Workspace keeps the results', async () => {
    const conversation = await conversationMadeBy('search for report')
    const { id } = (await record(conversation))!.workspace!
    const slow = readingSlowly()

    const opening = slow.api.editWorkspace(id, { widget: 'search', document: '9' })
    const back = await api().editWorkspace(id, { widget: 'search', document: null })
    slow.answer()

    await expect(opening).rejects.toThrow(Outdated)
    expect((await record(conversation))?.workspace).toEqual(back)
  })

  it("the assistant's search lands while the document is read: the opening is refused as out of date, and the Workspace keeps the assistant's search", async () => {
    const conversation = await conversationMadeBy('search for report')
    const report = (await record(conversation))!.workspace!
    const slow = readingSlowly()

    const opening = slow.api.editWorkspace(report.id, { widget: 'search', document: '9' })
    await ask('search for policy', { conversation, workspace: report })
    slow.answer()

    await expect(opening).rejects.toThrow(Outdated)
    expect((await record(conversation))?.workspace).toMatchObject({ version: 2, query: 'policy' })
    expect((await record(conversation))?.workspace).not.toHaveProperty('document')
  })
})

describe('asking a Question, in Conversations', () => {
  it('a new conversation gets its own address: the first question makes a Conversation, titled by the question, and History lists it', async () => {
    const id = await conversationMadeBy('search for policy')

    expect(id).toEqual(expect.any(String))
    expect((await list())[0]).toEqual({ id, title: 'search for policy' })
  })

  it('a question in a Conversation adds its Turn there, and makes no new Conversation', async () => {
    const id = await conversationMadeBy('hello')

    const events = await ask('hi again', { conversation: id })

    expect(events.map(({ type }) => type)).not.toContain('conversation.start')
    expect((await list())[0]).toEqual({ id, title: 'hello' })
    expect((await record(id))?.turns).toEqual([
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
    const events = await ask('search for the remote working policy and the travel guidelines')

    expect(events[0]).toEqual({
      type: 'conversation.start',
      id: expect.any(String),
      title: 'search for the remote working policy and…',
    })
  })

  it('reloading a conversation: gives back its Turns and its Workspace, as it left them', async () => {
    const id = await conversationMadeBy('search for policy')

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
    const id = await conversationMadeBy('hello')

    expect((await record(id))?.workspace).toBeUndefined()
  })

  it("the Workspace belongs to its Conversation: the user's edit and the assistant's next search there change it", async () => {
    const id = await conversationMadeBy('search for policy')
    const policy = (await record(id))!.workspace!
    await editTo(policy.id, 'audit')
    const audit = (await record(id))?.workspace

    await ask('search for report', { conversation: id, workspace: audit })

    expect(audit).toMatchObject({ id: policy.id, version: 2, query: 'audit' })
    expect((await record(id))?.workspace).toMatchObject({ id: policy.id, version: 3, query: 'report' })
  })

  it('unknown conversation: does not know a Conversation it never made', async () => {
    expect(await record('nope')).toBeUndefined()
    await expect(ask('hello', { conversation: 'nope' })).rejects.toThrow(NotFound)
  })

  it('the stream drops: the Conversation keeps only the Turns whose Reply was complete', async () => {
    const id = await conversationMadeBy('hello')

    await ask('hi again', { conversation: id, switches: { ...allOff, 'assistant.drops': true } })

    expect((await record(id))?.turns).toEqual([{ question: 'hello', parts: [said(defaultReply)] }])
  })

  it('stopping the first question as it is announced makes no Conversation: it is kept only once the reader goes on past its announcement', async () => {
    const before = await list()
    const events = replying('stopped early')[Symbol.asyncIterator]()

    expect((await events.next()).value).toMatchObject({ type: 'conversation.start' })
    await events.return?.()

    expect(await list()).toEqual(before)
  })

  it('stopping right after message.end: the Conversation keeps the complete Reply the user saw', async () => {
    const id = await conversationMadeBy('hello')

    for await (const { type } of replying('hi again', { conversation: id })) if (type === 'message.end') break

    expect((await record(id))?.turns).toHaveLength(2)
  })
})

describe('renaming and deleting Conversations', () => {
  const rename = (id: string, title: string) => api().renameConversation(id, title)

  it('renaming: answers with the new title, and lists and opens the Conversation with it', async () => {
    const id = await conversationMadeBy('search for policy')

    expect(await rename(id, 'Policy review')).toEqual({ id, title: 'Policy review' })
    expect((await list())[0]).toEqual({ id, title: 'Policy review' })
    expect((await record(id))?.title).toBe('Policy review')
  })

  it('renaming trims the title', async () => {
    const id = await conversationMadeBy('search for policy')

    expect(await rename(id, '  Policy review  ')).toEqual({ id, title: 'Policy review' })
  })

  it('an empty name: refuses it, and keeps the title', async () => {
    const id = await conversationMadeBy('search for policy')

    await expect(rename(id, '  ')).rejects.toThrow(Refused)
    expect((await list())[0]).toEqual({ id, title: 'search for policy' })
  })

  it('does not rename a Conversation it never made', async () => {
    await expect(rename('nope', 'Policy review')).rejects.toThrow(NotFound)
  })

  it('deleting a conversation: no longer lists or opens it, nor takes Questions or Edits in it', async () => {
    const id = await conversationMadeBy('search for policy')
    const workspaceId = (await record(id))!.workspace!.id

    await api().deleteConversation(id)

    expect((await list()).map((entry) => entry.id)).not.toContain(id)
    expect(await record(id)).toBeUndefined()
    await expect(ask('hello', { conversation: id })).rejects.toThrow(NotFound)
    await expect(editTo(workspaceId, 'report')).rejects.toThrow(NotFound)
  })

  it('does not delete a Conversation it never made', async () => {
    await expect(api().deleteConversation('nope')).rejects.toThrow(NotFound)
  })
})

describe('asking a Question, looking something up', () => {
  // The Events of the Reply that are not its text, each Step's id left out.
  const steps = (events: AssistantEvent[]) =>
    events.flatMap((event) =>
      event.type === 'step.start' || event.type === 'step.end' ? [{ ...event, id: undefined }] : [],
    )

  it('"research policy": says it will look, searches the documents, finding every match as /search does, and reads the closest in two steps, then answers', async () => {
    const events = await ask('research policy')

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
    const events = await ask('research policy')

    const ids = events.flatMap((event) => (event.type === 'step.start' || event.type === 'step.end' ? [event.id] : []))
    expect(ids[0]).toBe(ids[1])
    expect(ids[2]).toBe(ids[3])
    expect(ids[0]).not.toBe(ids[2])
  })

  it('researches in any case, and says "1 document" when one matches', async () => {
    const events = await ask('RESEARCH brand')

    expect(steps(events)[1]).toEqual({ type: 'step.end', id: undefined, title: 'Searched for "brand" · 1 document', detail: ['Brand Guidelines'] })
  })

  it('a step finds nothing: "research zzzz" searches in one step that found no documents, and says so', async () => {
    const events = await ask('research zzzz')

    expect(steps(events)).toEqual([
      { type: 'step.start', id: undefined, title: 'Searching for "zzzz"' },
      { type: 'step.end', id: undefined, title: 'Searched for "zzzz" · no documents', detail: [] },
    ])
    expect(replyText(events)).toBe('Let me look that up.I found no documents about "zzzz".')
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('a step fails while search.fails is on: the step is marked failed, and the Reply still finishes', async () => {
    const events = await ask('research policy', { switches: { ...allOff, 'search.fails': true } })

    expect(steps(events)).toEqual([
      { type: 'step.start', id: undefined, title: 'Searching for "policy"' },
      { type: 'step.end', id: undefined, title: 'Search for "policy" failed', failed: true },
    ])
    expect(replyText(events)).toBe('Let me look that up.I could not look up "policy": the search failed.')
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('looking something up leaves the Workspace alone: no Workspace Event, and none for the Conversation', async () => {
    const showingReport = { id: 'w1', version: 1, widget: 'search', query: 'report', results: [] }
    const events = await ask('research policy', { workspace: showingReport })

    expect(events.map(({ type }) => type)).not.toContain('workspace.update')
    expect(events.map(({ type }) => type)).not.toContain('workspace.proposal')
    expect((await record(startedBy(events)))?.workspace).toBeUndefined()
  })

  it("keeps the Turn with its Reply's timeline: its text and its steps, in order, each step as it ended", async () => {
    const id = await conversationMadeBy('research zzzz')

    expect((await record(id))?.turns).toEqual([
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
    const id = await conversationMadeBy('research policy', { ...allOff, 'search.fails': true })

    expect((await record(id))?.turns).toEqual([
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

  it('a step that ends without starting is kept where it ended, as the live Reply shows it', async () => {
    const endsOnly: AssistantEvent[] = [
      { type: 'message.start', id: 'm1' },
      { type: 'step.end', id: 's1', title: 'Searched for "policy" · no documents', detail: [] },
      { type: 'text.delta', text: 'Nothing.' },
      { type: 'message.end' },
    ]
    const given = ownAssistantApi({
      engine: async () => (async function* () { yield* endsOnly })(),
      widgets: () => [],
      store,
    })
    const id = startedBy(await all(given.ask('research policy', undefined as unknown as Workspace)))

    expect((await given.getConversation(id))?.turns).toEqual([
      {
        question: 'research policy',
        parts: [{ type: 'step', title: 'Searched for "policy" · no documents', detail: [] }, said('Nothing.')],
      },
    ])
  })

  it('the stream drops while assistant.drops is on: it ends while the first step is still running', async () => {
    const events = await ask('research policy', { switches: { ...allOff, 'assistant.drops': true } })

    expect(events.map(({ type }) => type)).toEqual(['conversation.start', 'message.start', 'text.delta', 'text.delta', 'step.start'])
  })

  it('replies stream slowly while assistant.slow is on: a step runs for 1.5 seconds, so its spinner can be seen', async () => {
    vi.useFakeTimers()
    const received: AssistantEvent['type'][] = []
    const reading = (async () => {
      for await (const { type } of replying('research zzzz', { switches: { ...allOff, 'assistant.slow': true } }))
        received.push(type)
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
    expect(steps(await ask('search for policy'))).toEqual([])
  })
})

describe('asking a Question, thinking first', () => {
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
    const events = await ask('Think First')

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
    const events = await ask('think first')

    expect(events.filter(({ type }) => type === 'thinking.delta').length).toBeGreaterThan(2)
  })

  it("keeps the Turn with its Reply's whole timeline: its thinking, step and text, in order", async () => {
    const id = await conversationMadeBy('think first')

    expect((await record(id))?.turns).toEqual([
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
    const id = await conversationMadeBy('hello')
    vi.useFakeTimers()
    let stopped = false
    const received: AssistantEvent['type'][] = []

    const reading = (async () => {
      for await (const { type } of replying('think first', { conversation: id, switches: { ...allOff, 'assistant.slow': true } })) {
        if (stopped) break
        received.push(type)
      }
    })()
    await vi.advanceTimersByTimeAsync(1000)
    stopped = true
    await vi.advanceTimersByTimeAsync(30000)
    await reading

    expect(received.at(-1)).toBe('thinking.delta')
    expect((await record(id))?.turns).toEqual([{ question: 'hello', parts: [said(defaultReply)] }])
  })
})

describe("the app's own Assistant API, given what it needs", () => {
  const script = scriptEngine({ switches: () => allOff, scripts: [searchScript()] })
  const widgets = () => [servedSearchWidget({ find, read, switches: allOff })]

  it('keeps its Conversations in the store it is given, which another store does not share', async () => {
    const kept = inMemoryStore()
    const given = ownAssistantApi({ engine: script, widgets, store: kept })
    const id = startedBy(await all(given.ask('hello', undefined)))

    expect(await given.getConversation(id)).toBeDefined()
    expect(await ownAssistantApi({ engine: script, widgets, store: kept }).getConversation(id)).toBeDefined()
    expect(await ownAssistantApi({ engine: script, widgets, store: inMemoryStore() }).getConversation(id)).toBeUndefined()
  })

  it('serves each Widget as it is given: Search finds documents as it was given', async () => {
    const onlyOne: FoundDocument = { id: 'x', title: 'Only Policy', type: 'Policy', snippet: 'The one document.' }
    const given = ownAssistantApi({
      engine: script,
      widgets: () => [servedSearchWidget({ find: fakeDocuments([onlyOne]), read, switches: allOff })],
      store: inMemoryStore(),
    })

    const events = await all(given.ask('search for policy', undefined))

    expect(events).toContainEqual(expect.objectContaining({ type: 'workspace.update', results: [onlyOne] }))
  })
})

describe("the app's own Assistant API, for a user whose Manifest leaves out Search", () => {
  // As the app's wiring hands it over: the script has its part for Search, but the API is given no Widget.
  const withoutSearch = () =>
    ownAssistantApi({
      engine: scriptEngine({ switches: () => allOff, scripts: [searchScript()] }),
      widgets: () => [],
      store,
    })

  it('the Manifest turns it on: "search for policy" opens no Search Widget, and the script says what it says without one', async () => {
    const events = await all(withoutSearch().ask('search for policy', undefined))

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
    const events = await all(withoutSearch().ask('research policy', undefined))

    expect(events.map(({ type }) => type)).not.toContain('step.start')
    expect(replyText(events)).toBe('I have nothing to show you here yet. Try "show me formatting".')
  })

  it('the Manifest turns it on: an Edit of Search is refused, and the Workspace stays as it was', async () => {
    const id = await workspaceOpenedBy('search for policy')
    const edit: WorkspaceEdit = { widget: 'search', query: 'report' }

    await expect(withoutSearch().editWorkspace(id, edit)).rejects.toThrow(Refused)
    expect(store.workspaces.get(id)).toMatchObject({ version: 1, query: 'policy' })
  })
})
