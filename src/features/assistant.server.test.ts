import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AssistantEvent } from '../core/assistant'
import type { Document } from '../core/search'
import {
  assistantApiUrl,
  assistantApiQuestion,
  assistantApiConversation,
  assistantApiConversationDelete,
  assistantApiConversationRename,
  assistantApiConversations,
  assistantApiWorkspaceEdit,
} from './assistant.server'
import { readEvents } from './assistantEvents'

afterEach(() => vi.useRealTimers())

const noFlags = { fails: 'no-such-flag', slow: 'no-such-flag', drops: 'no-such-flag', searchFails: 'no-such-flag' }

// A flag file that exists, in a fresh folder.
async function flag(name: string) {
  const path = join(await mkdtemp(join(tmpdir(), 'assistant-')), name)
  await writeFile(path, '')
  return path
}

const question = (text: unknown, workspace?: unknown) =>
  new Request('http://localhost/api/assistant/questions', {
    method: 'POST',
    body: JSON.stringify({ question: text, workspace }),
  })

async function eventsOf(response: Response) {
  const received: AssistantEvent[] = []
  for await (const event of readEvents(response.body!)) received.push(event)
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
  const events = await eventsOf(await assistantApiQuestion(request, noFlags))
  return events.flatMap((event) => (event.type === 'workspace.update' ? [event.id] : []))[0]
}

describe('assistantApiQuestion', () => {
  it('answers a question it does not recognise with a stream of Events carrying the default Reply', async () => {
    const response = await assistantApiQuestion(question('hello'), noFlags)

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
    const events = await eventsOf(await assistantApiQuestion(question('search for policy'), noFlags))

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
    const events = await eventsOf(await assistantApiQuestion(question('FIND report'), noFlags))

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
    const events = await eventsOf(await assistantApiQuestion(question('Show me formatting'), noFlags))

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
    const events = await eventsOf(await assistantApiQuestion(question('show me HTML'), noFlags))

    expect(replyText(events)).toBe('Here is some HTML: <b>bold</b><script>alert(1)</script>')
  })

  it('says "1 document" when one document matches', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('search for brand'), noFlags))

    expect(replyText(events)).toBe('I found 1 document for "brand".')
  })

  it('says it found no documents when nothing matches', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('search for zzzz'), noFlags))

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
    expect((await assistantApiQuestion(question(''), noFlags)).status).toBe(400)
    expect((await assistantApiQuestion(question(42), noFlags)).status).toBe(400)
  })

  it('fails every request while the fail flag file exists', async () => {
    const response = await assistantApiQuestion(question('hello'), { ...noFlags, fails: await flag('.assistant-fails') })

    expect(response.status).toBe(500)
  })

  it('replies stream slowly while the slow flag file exists: each Event comes 300 milliseconds after the one before', async () => {
    const slow = await flag('.assistant-slow')
    vi.useFakeTimers()
    const received: AssistantEvent['type'][] = []
    const reading = (async () => {
      for await (const { type } of readEvents((await assistantApiQuestion(question('hello'), { ...noFlags, slow })).body!))
        received.push(type)
    })()

    await vi.advanceTimersByTimeAsync(299)
    expect(received).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(received).toEqual(['conversation.start'])
    await vi.advanceTimersByTimeAsync(600)
    expect(received).toEqual(['conversation.start', 'message.start', 'text.delta'])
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

  it('the stream drops while the drops flag file exists: it ends after part of the Reply, without message.end', async () => {
    const drops = await flag('.assistant-drops')

    const received = await eventsOf(await assistantApiQuestion(question('hello'), { ...noFlags, drops }))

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
    replyText(await eventsOf(await assistantApiQuestion(lookingAt(workspace), noFlags)))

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
  const noEditFlags = { fails: 'no-such-flag', searchFails: 'no-such-flag', searchSlow: 'no-such-flag' }

  const editTo = (id: string, query: string) =>
    assistantApiWorkspaceEdit(
      new Request(`http://localhost/api/assistant/workspaces/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ widget: 'search', query }),
      }),
      id,
      noEditFlags,
    )

  // The Workspace the assistant opened Search for "policy" in, as its workspace.update carries it.
  async function showingPolicy() {
    const events = await eventsOf(await assistantApiQuestion(question('search for policy'), noFlags))
    return events.flatMap((event) => (event.type === 'workspace.update' ? [{ ...event, type: undefined }] : []))[0]
  }

  it('no edit during the reply: changes the search directly, and bumps the version', async () => {
    const policy = await showingPolicy()

    const events = await eventsOf(await assistantApiQuestion(question('search for report', policy), noFlags))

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
    const slow = await flag('.assistant-slow')
    const policy = await showingPolicy()
    vi.useFakeTimers()
    const replying = eventsOf(await assistantApiQuestion(question('search for report', policy), { ...noFlags, slow }))

    // The Reply has begun, but the Workspace Event is not sent yet.
    await vi.advanceTimersByTimeAsync(600)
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

    const events = await eventsOf(await assistantApiQuestion(question('search for report', audit), noFlags))

    expect(events).toContainEqual(expect.objectContaining({ type: 'workspace.update', version: 3, query: 'report' }))
  })
})

describe('assistantApiWorkspaceEdit', () => {
  const noEditFlags = { fails: 'no-such-flag', searchFails: 'no-such-flag', searchSlow: 'no-such-flag' }

  const edit = (body: unknown) =>
    new Request('http://localhost/api/assistant/workspaces/w1', { method: 'PUT', body: JSON.stringify(body) })

  // A Workspace the assistant opened Search in, by its id.
  const opened = () => workspaceOpenedBy(question('search for policy'))

  it('typing in the Workspace search: searches for the new Query and answers with the Workspace\'s whole state', async () => {
    const id = await opened()

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), id, noEditFlags)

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

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: '' }), id, noEditFlags)

    expect(await response.json()).toEqual({ id, version: 2, widget: 'search', query: '', results: [] })
  })

  it('clearing the box: searches nothing, so it works even while the search fail flag file exists', async () => {
    const id = await opened()
    const searchFails = await flag('.search-fails')

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: '' }), id, { ...noEditFlags, searchFails })

    expect(await response.json()).toEqual({ id, version: 2, widget: 'search', query: '', results: [] })
  })

  it("the user's search fails: fails while the search fail flag file exists", async () => {
    const id = await opened()
    const searchFails = await flag('.search-fails')

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), id, {
      ...noEditFlags,
      searchFails,
    })

    expect(response.status).toBe(500)
  })

  it('fails while the assistant fail flag file exists', async () => {
    const fails = await flag('.assistant-fails')

    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), 'w1', {
      ...noEditFlags,
      fails,
    })

    expect(response.status).toBe(500)
  })

  it('refuses an edit of a Widget it does not have, or without a Query', async () => {
    const id = await opened()

    expect((await assistantApiWorkspaceEdit(edit({ widget: 'chart', query: 'x' }), id, noEditFlags)).status).toBe(400)
    expect((await assistantApiWorkspaceEdit(edit({ widget: 'search' }), id, noEditFlags)).status).toBe(400)
  })

  it('does not know a Workspace it never made', async () => {
    const response = await assistantApiWorkspaceEdit(edit({ widget: 'search', query: 'report' }), 'never-made', noEditFlags)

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
  const firstQuestion = async (text: string) => eventsOf(await assistantApiQuestion(question(text), noFlags))

  // The id of the Conversation a first Question made.
  const conversationMadeBy = async (text: string) => {
    const [start] = await firstQuestion(text)
    return start.type === 'conversation.start' ? start.id : undefined
  }

  const list = async () => (await assistantApiConversations(noFlags)).json()
  const record = async (id: string) => (await assistantApiConversation(id, noFlags)).json()

  it('a new conversation gets its own address: the first question makes a Conversation, titled by the question, and History lists it', async () => {
    const id = await conversationMadeBy('search for policy')

    expect(id).toEqual(expect.any(String))
    expect((await list())[0]).toEqual({ id, title: 'search for policy' })
  })

  it('a question in a Conversation adds its Turn there, and makes no new Conversation', async () => {
    const id = (await conversationMadeBy('hello'))!

    const events = await eventsOf(await assistantApiQuestion(inConversation(id, 'hi again'), noFlags))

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
      { fails: 'no-such-flag', searchFails: 'no-such-flag', searchSlow: 'no-such-flag' },
    )
    const audit = (await record(id)).workspace

    await eventsOf(await assistantApiQuestion(inConversation(id, 'search for report', audit), noFlags))

    expect(audit).toMatchObject({ id: policy.id, version: 2, query: 'audit' })
    expect((await record(id)).workspace).toMatchObject({ id: policy.id, version: 3, query: 'report' })
  })

  it('unknown conversation: does not know a Conversation it never made', async () => {
    expect((await assistantApiConversation('nope', noFlags)).status).toBe(404)
    expect((await assistantApiQuestion(inConversation('nope', 'hello'), noFlags)).status).toBe(404)
  })

  it('History fails to load: listing and opening Conversations fail while the fail flag file exists', async () => {
    const id = (await conversationMadeBy('hello'))!
    const fails = await flag('.assistant-fails')

    expect((await assistantApiConversations({ fails })).status).toBe(500)
    expect((await assistantApiConversation(id, { fails })).status).toBe(500)
  })

  it('the stream drops: the Conversation keeps only the Turns whose Reply was complete', async () => {
    const id = (await conversationMadeBy('hello'))!
    const drops = await flag('.assistant-drops')

    await eventsOf(await assistantApiQuestion(inConversation(id, 'hi again'), { ...noFlags, drops }))

    expect((await record(id)).turns).toEqual([
      { question: 'hello', parts: [said(defaultReply)] },
    ])
  })

  it('stopping the first question before the Conversation is announced makes no Conversation', async () => {
    const slow = await flag('.assistant-slow')
    const before = await list()
    vi.useFakeTimers()

    const response = await assistantApiQuestion(question('stopped early'), { ...noFlags, slow })
    await response.body!.cancel()
    await vi.advanceTimersByTimeAsync(3000)

    expect(await list()).toEqual(before)
  })

  it('stopping right after message.end: the Conversation keeps the complete Reply the user saw', async () => {
    const id = (await conversationMadeBy('hello'))!
    const reader = (await assistantApiQuestion(inConversation(id, 'hi again'), noFlags)).body!.getReader()
    const decoder = new TextDecoder()
    let received = ''

    while (!received.includes('event: message.end')) received += decoder.decode((await reader.read()).value)
    await reader.cancel()

    expect((await record(id)).turns).toHaveLength(2)
  })

  it('a failed question makes no Conversation', async () => {
    const before = await list()

    await assistantApiQuestion(question('hello'), { ...noFlags, fails: await flag('.assistant-fails') })

    expect(await list()).toEqual(before)
  })
})

describe('assistantApiQuestion, renaming and deleting Conversations', () => {
  const conversationMadeBy = async (text: string) => {
    const [start] = await eventsOf(await assistantApiQuestion(question(text), noFlags))
    return start.type === 'conversation.start' ? start.id : ''
  }
  const rename = (id: string, body: unknown, flags = noFlags) =>
    assistantApiConversationRename(
      new Request(`http://localhost/api/assistant/conversations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
      id,
      flags,
    )
  const list = async () => (await assistantApiConversations(noFlags)).json()

  it('renaming: answers with the new title, and lists and opens the Conversation with it', async () => {
    const id = await conversationMadeBy('search for policy')

    const response = await rename(id, { title: 'Policy review' })

    expect(await response.json()).toEqual({ id, title: 'Policy review' })
    expect((await list())[0]).toEqual({ id, title: 'Policy review' })
    expect((await (await assistantApiConversation(id, noFlags)).json()).title).toBe('Policy review')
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
    const workspaceId = (await (await assistantApiConversation(id, noFlags)).json()).workspace.id

    expect((await assistantApiConversationDelete(id, noFlags)).status).toBe(204)

    expect((await list()).map((entry: { id: string }) => entry.id)).not.toContain(id)
    expect((await assistantApiConversation(id, noFlags)).status).toBe(404)
    const inIt = new Request('http://localhost/api/assistant/questions', {
      method: 'POST',
      body: JSON.stringify({ question: 'hello', conversation: id }),
    })
    expect((await assistantApiQuestion(inIt, noFlags)).status).toBe(404)
    const edit = new Request(`http://localhost/api/assistant/workspaces/${workspaceId}`, {
      method: 'PUT',
      body: JSON.stringify({ widget: 'search', query: 'report' }),
    })
    expect(
      (await assistantApiWorkspaceEdit(edit, workspaceId, { fails: 'no-such-flag', searchFails: 'no-such-flag', searchSlow: 'no-such-flag' }))
        .status,
    ).toBe(404)
  })

  it('does not delete a Conversation it never made', async () => {
    expect((await assistantApiConversationDelete('nope', noFlags)).status).toBe(404)
  })

  it('rename or delete fails: both fail while the fail flag file exists, and change nothing', async () => {
    const id = await conversationMadeBy('search for policy')
    const fails = await flag('.assistant-fails')

    expect((await rename(id, { title: 'Policy review' }, { ...noFlags, fails })).status).toBe(500)
    expect((await assistantApiConversationDelete(id, { fails })).status).toBe(500)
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
    const events = await eventsOf(await assistantApiQuestion(question('research policy'), noFlags))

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
    const events = await eventsOf(await assistantApiQuestion(question('research policy'), noFlags))

    const ids = events.flatMap((event) => (event.type === 'step.start' || event.type === 'step.end' ? [event.id] : []))
    expect(ids[0]).toBe(ids[1])
    expect(ids[2]).toBe(ids[3])
    expect(ids[0]).not.toBe(ids[2])
  })

  it('researches in any case, and says "1 document" when one matches', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('RESEARCH brand'), noFlags))

    expect(steps(events)[1]).toEqual({ type: 'step.end', id: undefined, title: 'Searched for "brand" · 1 document', detail: ['Brand Guidelines'] })
  })

  it('a step finds nothing: "research zzzz" searches in one step that found no documents, and says so', async () => {
    const events = await eventsOf(await assistantApiQuestion(question('research zzzz'), noFlags))

    expect(steps(events)).toEqual([
      { type: 'step.start', id: undefined, title: 'Searching for "zzzz"' },
      { type: 'step.end', id: undefined, title: 'Searched for "zzzz" · no documents', detail: [] },
    ])
    expect(replyText(events)).toBe('Let me look that up.I found no documents about "zzzz".')
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('a step fails while the search fail flag file exists: the step is marked failed, and the Reply still finishes', async () => {
    const searchFails = await flag('.search-fails')

    const events = await eventsOf(await assistantApiQuestion(question('research policy'), { ...noFlags, searchFails }))

    expect(steps(events)).toEqual([
      { type: 'step.start', id: undefined, title: 'Searching for "policy"' },
      { type: 'step.end', id: undefined, title: 'Search for "policy" failed', failed: true },
    ])
    expect(replyText(events)).toBe('Let me look that up.I could not look up "policy": the search failed.')
    expect(events.at(-1)).toEqual({ type: 'message.end' })
  })

  it('looking something up leaves the Workspace alone: no Workspace Event, and none for the Conversation', async () => {
    const showingReport = { id: 'w1', version: 1, widget: 'search', query: 'report', results: [] }
    const events = await eventsOf(await assistantApiQuestion(question('research policy', showingReport), noFlags))

    expect(events.map(({ type }) => type)).not.toContain('workspace.update')
    expect(events.map(({ type }) => type)).not.toContain('workspace.proposal')
    const [start] = events
    const kept = await (await assistantApiConversation(start.type === 'conversation.start' ? start.id : '', noFlags)).json()
    expect(kept.workspace).toBeNull()
  })

  it("keeps the Turn with its Reply's timeline: its text and its steps, in order, each step as it ended", async () => {
    const [start] = await eventsOf(await assistantApiQuestion(question('research zzzz'), noFlags))

    const kept = await (await assistantApiConversation(start.type === 'conversation.start' ? start.id : '', noFlags)).json()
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
    const searchFails = await flag('.search-fails')
    const [start] = await eventsOf(await assistantApiQuestion(question('research policy'), { ...noFlags, searchFails }))

    const kept = await (await assistantApiConversation(start.type === 'conversation.start' ? start.id : '', noFlags)).json()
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

  it('the stream drops while the drops flag file exists: it ends while the first step is still running', async () => {
    const drops = await flag('.assistant-drops')

    const events = await eventsOf(await assistantApiQuestion(question('research policy'), { ...noFlags, drops }))

    expect(events.map(({ type }) => type)).toEqual([
      'conversation.start',
      'message.start',
      'text.delta',
      'text.delta',
      'step.start',
    ])
  })

  it('replies stream slowly while the slow flag file exists: a step runs for 1.5 seconds, so its spinner can be seen', async () => {
    const slow = await flag('.assistant-slow')
    vi.useFakeTimers()
    const received: AssistantEvent['type'][] = []
    const reading = (async () => {
      const response = await assistantApiQuestion(question('research zzzz'), { ...noFlags, slow })
      for await (const { type } of readEvents(response.body!)) received.push(type)
    })()

    // conversation.start, message.start and two text.deltas, then the step starts.
    await vi.advanceTimersByTimeAsync(1500)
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
    const events = await eventsOf(await assistantApiQuestion(question('search for policy'), noFlags))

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
    const events = await eventsOf(await assistantApiQuestion(question('Think First'), noFlags))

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
    const events = await eventsOf(await assistantApiQuestion(question('think first'), noFlags))

    expect(events.filter(({ type }) => type === 'thinking.delta').length).toBeGreaterThan(2)
  })

  it("keeps the Turn with its Reply's whole timeline: its thinking, step and text, in order", async () => {
    const [start] = await eventsOf(await assistantApiQuestion(question('think first'), noFlags))

    const kept = await (await assistantApiConversation(start.type === 'conversation.start' ? start.id : '', noFlags)).json()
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
    const slow = await flag('.assistant-slow')
    const [start] = await eventsOf(await assistantApiQuestion(question('hello'), noFlags))
    const id = start.type === 'conversation.start' ? start.id : ''
    vi.useFakeTimers()

    const response = await assistantApiQuestion(
      new Request('http://localhost/api/assistant/questions', {
        method: 'POST',
        body: JSON.stringify({ question: 'think first', conversation: id }),
      }),
      { ...noFlags, slow },
    )
    const reader = response.body!.getReader()
    await vi.advanceTimersByTimeAsync(1000)
    await reader.cancel()
    await vi.advanceTimersByTimeAsync(30000)

    const kept = await (await assistantApiConversation(id, noFlags)).json()
    expect(kept.turns).toEqual([{ question: 'hello', parts: [said(defaultReply)] }])
  })
})

describe('assistantApiUrl', () => {
  it("is this app's mock assistant when the setting is left at its default", () => {
    expect(assistantApiUrl({})).toBe('/api/assistant')
  })

  it('is the server the setting points at', () => {
    expect(assistantApiUrl({ ASSISTANT_API_URL: 'http://localhost:4000/assistant' })).toBe(
      'http://localhost:4000/assistant',
    )
  })
})
