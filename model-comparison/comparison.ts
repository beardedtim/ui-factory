import type { AssistantEvent, OpenWorkspace } from '../src/core/assistant'
import {
  inMemoryStore,
  ownAssistantApi,
  type ConversationStore,
  type Engine,
  type EngineEvent,
} from '../src/server/assistantApi.server'
import { readAssistantEvents } from '../src/clients/assistantEvents'
import { allOff } from '../src/server/devSwitches.server'
import { documents } from '../src/server/documents'
import type { ModelMessage } from '../src/server/askModel'
import { modelEngine } from '../src/server/modelReply.server'
import { openAiChat } from '../src/infrastructure/openAiChat'

// One Question of the kept set, with its rules: the tools the model should use to answer it, none if it needs none,
// and what a right answer names (`mentions`, in the Reply's text, ignoring case) or shows (`shows`, documents the
// Workspace finds once the Reply is done). A scripted Question is answered by the script, to set the scene for the
// Questions after it, and is not scored.
export type Question = { question: string; scripted?: boolean; uses?: string[]; mentions?: string[]; shows?: string[] }

// Questions asked one after the other in one Conversation, as a user would.
export type Conversation = Question[]

// How a model answered one Question: the Reply's text, the tools it called, with their queries, whether they were the right ones and its
// answer was right, the milliseconds until its first words (Thinking or text) and until the Reply was done, and how
// many characters of Thinking and text it streamed per second. A Reply that failed says why, and is right in nothing.
export type Answer = {
  question: string
  said: string
  tools: string[]
  rightTool: boolean
  right: boolean
  firstWords?: number
  streaming?: number
  whole: number
  failed?: string
}

// How one model answered the kept Questions, round after round.
export type Comparison = { model: string; answers: Answer[] }

// Asks the model in Ollama, at this address, each Conversation's Questions through the app's own Assistant API with
// the model Engine, asking Ollama through the OpenAI chat Adapter, as the app does, and scores each answer; then again, in new Conversations, for each round. A Reply
// still going after `longest` milliseconds (2 minutes, unless it says otherwise) is stopped, as the user would.
export async function comparedModel({
  url,
  model,
  conversations,
  rounds,
  longest = 120000,
  onAnswer = () => {},
}: {
  url: string
  model: string
  conversations: Conversation[]
  rounds: number
  longest?: number
  onAnswer?: (answer: Answer, round: number) => void
}): Promise<Comparison> {
  const engine = modelEngine(openAiChat({ name: 'Ollama', url: `${url.replace(/\/+$/, '')}/v1`, model }))
  const store = inMemoryStore()
  const answers: Answer[] = []
  for (let round = 1; round <= rounds; round++)
    for (const conversation of conversations) {
      let asked: Asked = {}
      for (const question of conversation) {
        const reply = await replyTo(question.question, asked, longest, question.scripted ? undefined : engine, store)
        asked = { conversation: reply.conversation ?? asked.conversation, workspace: reply.workspace ?? asked.workspace }
        if (question.scripted) continue
        const answer = scored(question, reply)
        answers.push(answer)
        onAnswer(answer, round)
      }
    }
  return { model, answers }
}

// Where a Question is asked: its Conversation, if it has one yet, and the Workspace it carries.
type Asked = { conversation?: string; workspace?: OpenWorkspace }

// What a Question's Reply did, as the comparison saw it.
type Reply = Asked & {
  text: string
  calls: string[][]
  firstWords?: number
  streaming?: number
  whole: number
  failed?: string
}

// The Reply to this Question, asked in this Conversation with this Workspace, from the Engine, or the script without
// one, stopped if it takes longer than `longest` milliseconds: its text, the tools the model called, the Workspace it
// leaves, and how long it took, or why it failed.
async function replyTo(
  question: string,
  { conversation, workspace }: Asked,
  longest: number,
  engine: Engine | undefined,
  store: ConversationStore,
): Promise<Reply> {
  let messages: ModelMessage[] = []
  const watched: Engine | undefined = engine && (async (reply) => kept(await engine(reply), (said) => (messages = said)))
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), longest)
  const sent = performance.now()
  const since = () => performance.now() - sent
  const events: { event: AssistantEvent; at: number }[] = []
  let failed: string | undefined
  try {
    const request = new Request('http://localhost/api/assistant/questions', {
      method: 'POST',
      body: JSON.stringify({ question, conversation, workspace }),
      signal: stop.signal,
    })
    // No Dev switch changes what the comparison sees, even one left on in the switches file.
    const api = ownAssistantApi({ engine: watched, documents, switches: () => allOff, store })
    const response = await api.ask(request)
    if (!response.ok) failed = await response.text()
    else for await (const event of readAssistantEvents(response.body!)) events.push({ event, at: since() })
    if (!failed && !events.some(({ event }) => event.type === 'message.end')) failed = 'The Reply did not end'
  } catch (error) {
    failed = error instanceof Error ? error.message : String(error)
  } finally {
    clearTimeout(timer)
  }
  if (stop.signal.aborted) failed = `Stopped: no Reply after ${(longest / 1000).toFixed(1)} s`
  return {
    conversation: events.flatMap(({ event }) => (event.type === 'conversation.start' ? [event.id] : [])).at(0),
    workspace: events
      .flatMap(({ event: { type, ...shown } }) => (type === 'workspace.update' ? [shown as OpenWorkspace] : []))
      .at(-1),
    text: events.map(({ event }) => (event.type === 'text.delta' ? event.text : '')).join(''),
    calls: messages.flatMap((message) =>
      message.role === 'assistant'
        ? (message.toolCalls ?? []).map(({ name, arguments: args }) => [name, JSON.stringify(args.query ?? args)])
        : [],
    ),
    ...timing(events),
    whole: since(),
    ...(failed !== undefined && { failed }),
  }
}

// The Engine's Events, passed on, with the model's own messages for the Turn given to `keep` as they pass.
async function* kept(events: AsyncIterable<EngineEvent>, keep: (messages: ModelMessage[]) => void) {
  for await (const event of events) {
    if (event.type === 'model.messages') keep(event.messages)
    yield event
  }
}

// When a Reply's first words came, and how fast it streamed: the characters of Thinking and text that came after the
// first of each stretch the model wrote without a tool between, per second of those stretches.
function timing(events: { event: AssistantEvent; at: number }[]): { firstWords?: number; streaming?: number } {
  const written = (type: string) => type === 'text.delta' || type === 'thinking.delta'
  const tool = (type: string) => type === 'step.start' || type.startsWith('workspace.')
  const stretches: { at: number; length: number }[][] = [[]]
  for (const { event, at } of events) {
    if (tool(event.type) && stretches.at(-1)!.length > 0) stretches.push([])
    if (written(event.type)) stretches.at(-1)!.push({ at, length: 'text' in event ? event.text.length : 0 })
  }
  const firstWords = stretches[0][0]?.at
  const seconds = stretches.reduce((sum, stretch) => sum + ((stretch.at(-1)?.at ?? 0) - (stretch[0]?.at ?? 0)) / 1000, 0)
  const characters = stretches.reduce((sum, [, ...after]) => sum + after.reduce((more, { length }) => more + length, 0), 0)
  return { firstWords, ...(seconds > 0 && { streaming: characters / seconds }) }
}

// How this Reply scores against its Question's rules: the right tools are exactly those it should use, each at least
// once; a right answer names everything its rule says (ignoring case and the kind of space), and the Workspace finds
// every document its rule says.
function scored({ question, uses = [], mentions = [], shows = [] }: Question, reply: Reply): Answer {
  const called = new Set(reply.calls.map(([name]) => name))
  const found = (reply.workspace?.results ?? []).map(({ title }) => title)
  // Some models write a no-break space between words, as gpt-oss does in "Annual Report\u202f2025".
  const plain = (text: string) => text.toLowerCase().replace(/\s+/g, ' ')
  const named = (words: string) => plain(reply.text).includes(plain(words))
  const failed = reply.failed !== undefined
  return {
    question,
    said: reply.text,
    tools: reply.calls.map(([name, query]) => `${name}(${query})`),
    rightTool: !failed && called.size === uses.length && uses.every((tool) => called.has(tool)),
    right: !failed && reply.text.trim() !== '' && mentions.every(named) && shows.every((title) => found.includes(title)),
    ...(reply.firstWords !== undefined && { firstWords: reply.firstWords }),
    ...(reply.streaming !== undefined && { streaming: reply.streaming }),
    whole: reply.whole,
    ...(failed && { failed: reply.failed }),
  }
}

// The models' results as markdown tables: per model, how often it picked the right tool and gave the right answer,
// and its median time to first words, streaming speed and time to the whole Reply; then, per Question, how often each
// model picked the right tool and gave the right answer.
export function resultsTable(comparisons: Comparison[]): string {
  const questions = [...new Set(comparisons.flatMap(({ answers }) => answers.map(({ question }) => question)))]
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`
  const header = (cells: string[]) => [row(cells), row(cells.map(() => '---'))]
  const count = (answers: Answer[], key: 'rightTool' | 'right') =>
    `${answers.filter((answer) => answer[key]).length}/${answers.length}`
  const seconds = (milliseconds?: number) => (milliseconds === undefined ? '-' : `${(milliseconds / 1000).toFixed(1)} s`)
  const speed = (perSecond?: number) => (perSecond === undefined ? '-' : `${Math.round(perSecond)} chars/s`)
  const of = (answers: Answer[], key: 'firstWords' | 'streaming' | 'whole') =>
    median(answers.flatMap((answer) => (answer[key] === undefined ? [] : [answer[key]])))
  return [
    ...header(['Model', 'Right tool', 'Right answer', 'First words', 'Streaming', 'Whole Reply']),
    ...comparisons.map(({ model, answers }) =>
      row([
        model,
        count(answers, 'rightTool'),
        count(answers, 'right'),
        seconds(of(answers, 'firstWords')),
        speed(of(answers, 'streaming')),
        seconds(of(answers, 'whole')),
      ]),
    ),
    '',
    'Right tool, right answer, per Question:',
    '',
    ...header(['Question', ...comparisons.map(({ model }) => model)]),
    ...questions.map((question) =>
      row([
        question,
        ...comparisons.map(({ answers }) => {
          const its = answers.filter((answer) => answer.question === question)
          return `${count(its, 'rightTool')}, ${count(its, 'right')}`
        }),
      ]),
    ),
  ].join('\n')
}

// The middle of these numbers, or the mean of the middle two; nothing if there are none.
function median(numbers: number[]): number | undefined {
  const sorted = [...numbers].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length === 0 ? undefined : sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
