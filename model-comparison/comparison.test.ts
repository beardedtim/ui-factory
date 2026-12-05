import { createServer, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { comparedModel, resultsTable, type Comparison, type Conversation } from './comparison'

type ChatRequest = { model: string; messages: { role: string; content: string }[]; tools?: unknown[] }

// The fake Ollamas still running, stopped after each test.
const running: Server[] = []
afterEach(() => {
  for (const server of running.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

// A stand-in for Ollama's chat API, on a free port: it answers each `POST /api/chat` with the first answer, the next
// with the second, and so on, the last answering every request after it.
async function fakeOllama(...answers: ((response: ServerResponse, body: ChatRequest) => void)[]) {
  const requests: ChatRequest[] = []
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      requests.push(JSON.parse(body))
      answers[Math.min(requests.length, answers.length) - 1](response, JSON.parse(body))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  running.push(server)
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests }
}

const line = (message: object, done = false) =>
  JSON.stringify({ model: 'test-model', message: { role: 'assistant', content: '', ...message }, done }) + '\n'

// Ollama streaming the model's answer: its thinking, then its text, a few words at a time, after waiting this long.
const says =
  (text: string, { thinking = '', after = 0 } = {}) =>
  (response: ServerResponse) => {
    response.writeHead(200, { 'content-type': 'application/x-ndjson' })
    setTimeout(() => {
      if (thinking) response.write(line({ thinking }))
      for (const words of text.match(/\S+\s*/g) ?? []) response.write(line({ content: words }))
      response.end(line({}, true))
    }, after)
  }

// Ollama streaming the model's call to a tool, with this query.
const calls = (name: string, query: string) => (response: ServerResponse) => {
  response.writeHead(200, { 'content-type': 'application/x-ndjson' })
  response.write(line({ tool_calls: [{ function: { name, arguments: { query } } }] }))
  response.end(line({}, true))
}

const compared = (url: string, conversations: Conversation[]) =>
  comparedModel({ url, model: 'test-model', conversations, rounds: 1 })

describe('the comparison runs', () => {
  it('a Question that needs a lookup: the right tool is a lookup, and the answer is right when it names what its rule says', async () => {
    const ollama = await fakeOllama(calls('search_documents', 'travel'), says('The **Travel Guidelines** cover trains.'))

    const { answers } = await compared(ollama.url, [
      [{ question: 'what does our travel policy say?', uses: ['search_documents'], mentions: ['Travel Guidelines'] }],
    ])

    expect(answers).toEqual([
      expect.objectContaining({
        question: 'what does our travel policy say?',
        tools: ['search_documents("travel")'],
        rightTool: true,
        right: true,
      }),
    ])
  })

  it('a Question that needs no tool: a lookup is the wrong tool, and an answer without what its rule names is wrong', async () => {
    const ollama = await fakeOllama(calls('search_documents', 'French'), says('It is "gracias".'))

    const { answers } = await compared(ollama.url, [
      [{ question: "how do I say 'thank you' in French?", uses: [], mentions: ['merci'] }],
    ])

    expect(answers).toEqual([
      expect.objectContaining({ tools: ['search_documents("French")'], rightTool: false, right: false }),
    ])
  })

  it('an answer is right when it names what its rule says with other spaces, such as the narrow no-break space some models write', async () => {
    const ollama = await fakeOllama(says('The newest is the **Annual Report 2025**.'))

    const { answers } = await compared(ollama.url, [
      [{ question: 'which of those is newest?', uses: [], mentions: ['Annual Report 2025'] }],
    ])

    expect(answers).toEqual([expect.objectContaining({ right: true })])
  })

  it('a request to show a search: right when the Workspace shows the documents its rule names', async () => {
    const ollama = await fakeOllama(calls('show_search', 'report'), says('I opened the reports.'))

    const { answers } = await compared(ollama.url, [
      [{ question: 'show me the reports', uses: ['show_search'], shows: ['Annual Report 2025', 'Quarterly Sales Report'] }],
    ])

    expect(answers).toEqual([expect.objectContaining({ tools: ['show_search("report")'], rightTool: true, right: true })])
  })

  it('a request to show a search: wrong when it shows a search that finds none of them', async () => {
    const ollama = await fakeOllama(calls('show_search', 'reports'), says('I opened the reports.'))

    const { answers } = await compared(ollama.url, [
      [{ question: 'show me the reports', uses: ['show_search'], shows: ['Annual Report 2025'] }],
    ])

    expect(answers).toEqual([expect.objectContaining({ rightTool: true, right: false })])
  })

  it('a scripted Question sets the scene: the script answers it, unscored, and the next Question carries its Workspace, in the same Conversation', async () => {
    const ollama = await fakeOllama(says('You are looking at the Annual Leave Policy and the Data Protection Policy.'))

    const { answers } = await compared(ollama.url, [
      [
        { question: 'search for policy', scripted: true },
        { question: 'what am I looking at?', uses: [], mentions: ['Annual Leave Policy', 'Data Protection Policy'] },
      ],
    ])

    expect(answers).toEqual([expect.objectContaining({ question: 'what am I looking at?', tools: [], rightTool: true, right: true })])
    expect(ollama.requests[0].messages[0].content).toContain('The Workspace beside the chat shows Search for "policy"')
    expect(ollama.requests[0].messages.slice(1).map(({ role, content }) => [role, content])).toEqual([
      ['user', 'search for policy'],
      ['assistant', 'I found 5 documents for "policy".'],
      ['user', 'what am I looking at?'],
    ])
  })

  it('times the Reply: its first words, Thinking or text, from when the Question is sent, and how fast it streams', async () => {
    const ollama = await fakeOllama(says('Merci.', { thinking: 'French for thanks.', after: 200 }))

    const { answers } = await compared(ollama.url, [[{ question: "how do I say 'thank you' in French?", uses: [], mentions: ['merci'] }]])

    expect(answers[0].firstWords).toBeGreaterThanOrEqual(200)
    expect(answers[0].whole).toBeGreaterThanOrEqual(answers[0].firstWords!)
    expect(answers[0].streaming).toBeGreaterThan(0)
  })

  it('a model that cannot answer gets nothing right, and the comparison says why', async () => {
    const ollama = await fakeOllama((response) => {
      response.writeHead(404, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: "model 'test-model' not found" }))
    })

    const { answers } = await compared(ollama.url, [[{ question: 'hello', uses: [], mentions: ['document'] }]])

    expect(answers).toEqual([
      expect.objectContaining({
        rightTool: false,
        right: false,
        failed: 'Assistant failed: Ollama refused model "test-model": model \'test-model\' not found',
      }),
    ])
  })

  it('a Reply that goes on too long is stopped, gets nothing right, and the comparison says so', async () => {
    const ollama = await fakeOllama((response) => {
      response.writeHead(200, { 'content-type': 'application/x-ndjson' })
      response.write(line({ content: 'Merci, merci, merci' }))
    })

    const { answers } = await comparedModel({
      url: ollama.url,
      model: 'test-model',
      conversations: [[{ question: "how do I say 'thank you' in French?", uses: [], mentions: ['merci'] }]],
      rounds: 1,
      longest: 300,
    })

    expect(answers).toEqual([
      expect.objectContaining({ rightTool: false, right: false, failed: 'Stopped: no Reply after 0.3 s' }),
    ])
  })

  it('each round asks every Question again, in new Conversations', async () => {
    const ollama = await fakeOllama(says('Merci.'))

    const { answers } = await comparedModel({
      url: ollama.url,
      model: 'test-model',
      conversations: [[{ question: "how do I say 'thank you' in French?", uses: [], mentions: ['merci'] }]],
      rounds: 3,
    })

    expect(answers).toHaveLength(3)
    expect(ollama.requests.map(({ messages }) => messages.length)).toEqual([2, 2, 2])
  })
})

describe('the results table', () => {
  const answer = { said: '', tools: [], whole: 4000 }
  const comparisons: Comparison[] = [
    {
      model: 'slow-but-right',
      answers: [
        { ...answer, question: 'hello', rightTool: true, right: true, firstWords: 3000, streaming: 50 },
        { ...answer, question: 'show me the reports', rightTool: true, right: true, firstWords: 5000, streaming: 50 },
      ],
    },
    {
      model: 'fast-but-wrong',
      answers: [
        { ...answer, question: 'hello', rightTool: true, right: false, firstWords: 500, streaming: 120, whole: 1000 },
        { ...answer, question: 'show me the reports', rightTool: false, right: false, failed: 'Ollama broke', whole: 2000 },
      ],
    },
  ]

  it('shows, per model, how often it picked the right tool and answered right, and the median time to first words, streaming speed and whole Reply', () => {
    expect(resultsTable(comparisons)).toBe(
      [
        '| Model | Right tool | Right answer | First words | Streaming | Whole Reply |',
        '| --- | --- | --- | --- | --- | --- |',
        '| slow-but-right | 2/2 | 2/2 | 4.0 s | 50 chars/s | 4.0 s |',
        '| fast-but-wrong | 1/2 | 0/2 | 0.5 s | 120 chars/s | 1.5 s |',
        '',
        'Right tool, right answer, per Question:',
        '',
        '| Question | slow-but-right | fast-but-wrong |',
        '| --- | --- | --- |',
        '| hello | 1/1, 1/1 | 1/1, 0/1 |',
        '| show me the reports | 1/1, 1/1 | 0/1, 0/1 |',
      ].join('\n'),
    )
  })
})
