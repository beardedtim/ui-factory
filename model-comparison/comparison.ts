import type { ModelMessage } from '../src/assistant/askModel.logic'
import { allOff } from '../src/shell/devSwitches.logic'
import { briefing, replyTools, type Engine, type EngineEvent, type WorkspaceSnapshot } from '../src/assistant/engine.logic'
import type { ModelTurn } from '../src/assistant/modelInput.logic'
import { modelEngine } from '../src/assistant/modelEngine.logic'
import { scriptEngine } from '../src/assistant/scriptEngine.logic'
import { fixtureDocuments } from '../src/search/fixtureDocuments.edge'
import { fixtureReadDocument } from '../src/documents/fixtureDocuments.edge'
import type { FoundDocument } from '../src/search/search.logic'
import { searchScript } from '../src/search/searchScript.logic'
import { servedSearchWidget } from '../src/search/searchWidget.logic'
import { openAiChat } from '../src/assistant/openAiChat.edge'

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

// Asks the model in Ollama, at this address, each Conversation's Questions, driving the model Engine directly, asking
// Ollama through the OpenAI chat Adapter, as the app does, and scores each answer; then again, in new Conversations,
// for each round. A scripted Question is answered by the scripted Engine. A Reply still going after `longest`
// milliseconds (2 minutes, unless it says otherwise) is stopped, as the user would.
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
  // No Dev switch changes what the comparison sees, even one left on in the switches file.
  const script = scriptEngine({ switches: () => allOff, scripts: [searchScript()] })
  const answers: Answer[] = []
  for (let round = 1; round <= rounds; round++)
    for (const conversation of conversations) {
      let asked: Asked = { turns: [], workspace: {} }
      for (const question of conversation) {
        const reply = await replyTo(question.question, asked, longest, question.scripted ? script : engine)
        asked = {
          turns: reply.failed === undefined ? [...asked.turns, reply.turn] : asked.turns,
          workspace: reply.workspace ?? asked.workspace,
        }
        if (question.scripted) continue
        const answer = scored(question, reply)
        answers.push(answer)
        onAnswer(answer, round)
      }
    }
  return { model, answers }
}

// Where a Question is asked: after these Turns of its Conversation, with the Workspace as they left it.
type Asked = { turns: ModelTurn[]; workspace: WorkspaceSnapshot }

// What a Question's Reply did, as the comparison saw it.
type Reply = {
  turn: ModelTurn
  workspace?: WorkspaceSnapshot
  text: string
  calls: string[][]
  firstWords?: number
  streaming?: number
  whole: number
  failed?: string
}

// The Reply to this Question, asked after these Turns with this Workspace, from the Engine, stopped if it takes longer
// than `longest` milliseconds: its Turn, its text, the tools the model called, the Workspace it leaves, and how long it
// took, or why it failed. The Engine's tools are the Search Widget's, which search the fixture documents, and show a
// search in the Workspace.
async function replyTo(question: string, { turns, workspace }: Asked, longest: number, engine: Engine): Promise<Reply> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), longest)
  const sent = performance.now()
  const since = () => performance.now() - sent
  const events: { event: EngineEvent; at: number }[] = []
  let version = workspace.version ?? 0
  const widgets = [servedSearchWidget({ find: fixtureDocuments(), read: fixtureReadDocument(), switches: allOff }, { shows: true })]
  const tools = replyTools(widgets, (found) => ({ type: 'workspace.update', id: 'compared', version: (version += 1), ...found }))
  let failed: string | undefined
  try {
    for await (const event of await engine({ question, turns, workspace, briefing: briefing(widgets, workspace), tools, signal: stop.signal }))
      events.push({ event, at: since() })
    if (!events.some(({ event }) => event.type === 'message.end')) failed = 'The Reply did not end'
  } catch (error) {
    failed = error instanceof Error ? error.message : String(error)
  } finally {
    clearTimeout(timer)
  }
  if (stop.signal.aborted) failed = `Stopped: no Reply after ${(longest / 1000).toFixed(1)} s`
  const text = events.map(({ event }) => (event.type === 'text.delta' ? event.text : '')).join('')
  const messages = events.flatMap(({ event }) => (event.type === 'model.messages' ? event.messages : []))
  return {
    turn: { question, parts: [{ type: 'text', text }], ...(messages.length > 0 && { messages }) },
    workspace: events
      .flatMap(({ event: { type, ...shown } }) => (type === 'workspace.update' ? [shown as WorkspaceSnapshot] : []))
      .at(-1),
    text,
    calls: messages.flatMap((message: ModelMessage) =>
      message.role === 'assistant'
        ? (message.toolCalls ?? []).map(({ name, arguments: args }) => [name, JSON.stringify(args.query ?? args)])
        : [],
    ),
    ...timing(events),
    whole: since(),
    ...(failed !== undefined && { failed }),
  }
}

// When a Reply's first words came, and how fast it streamed: the characters of Thinking and text that came after the
// first of each stretch the model wrote without a tool between, per second of those stretches.
function timing(events: { event: EngineEvent; at: number }[]): { firstWords?: number; streaming?: number } {
  const tool = (type: string) => type === 'step.start' || type.startsWith('workspace.')
  const stretches: { at: number; length: number }[][] = [[]]
  for (const { event, at } of events) {
    if (tool(event.type) && stretches.at(-1)!.length > 0) stretches.push([])
    if (event.type === 'text.delta' || event.type === 'thinking.delta') stretches.at(-1)!.push({ at, length: event.text.length })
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
  const found = ((reply.workspace?.results ?? []) as FoundDocument[]).map(({ title }) => title)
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
