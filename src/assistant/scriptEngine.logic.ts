import type { AssistantEvent } from './assistant.logic'
import { devPaces, type DevSwitches, type Paces } from '../shell/devSwitches.logic'
import type { Engine, ReplyTool, Used, WorkspaceSnapshot } from './engine.logic'

// The mock assistant's script. It is not an LLM: it is only there to prove the Assistant API.

// The part of the script that tries one Widget, written beside the Widget's declaration. It is used only in a Reply
// that has the Widget's tools.
export type WidgetScript = {
  // The name of the Widget it tries.
  widget: string
  // What the script says to a Question it does not recognise, while the Widget is on, if it says anything.
  otherwise?: string
  // The Reply's Events, from message.start, to a Question this part recognises, or nothing to one it does not.
  replies: (question: string, reply: ScriptedReply) => Iterable<AssistantEvent> | AsyncIterable<AssistantEvent> | undefined
}

// What a part of the script is given for one Reply: the Workspace snapshot that came with the Question, a way to use
// one of the Reply's tools, by the tool's name and with its arguments, whether the Reply has a tool, by its name, and
// whether the Reply drops.
export type ScriptedReply = {
  workspace: WorkspaceSnapshot
  tool: (tool: string, args: Record<string, unknown>) => AsyncGenerator<AssistantEvent, Used>
  has: (tool: string) => boolean
  drops: boolean
}

// One use of another Widget's tool, as the app's wiring hands it to a part of the script: the tool's name, and its
// arguments. So a part uses another Widget's tool without knowing what arguments it takes.
export type ToolCall = { tool: string; args: Record<string, unknown> }

// What the mock assistant says to a Question it does not recognise, with no Widget on.
const defaultReply = 'I have nothing to show you here yet. Try "show me formatting".'

// Replies in markdown, so the formatting can be tried by hand. "show me formatting", in any case, gives a sample of
// every element a Reply formats; "show me html" gives raw HTML with a script tag, which must show as text and never run.
// Each Reply is kept as its lines, joined only when it is said, so a build without the script has none of them.
const scriptedReplies: Record<string, string[]> = {
  'show me formatting': [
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
  ],
  'show me html': ['Here is some HTML: <b>bold</b><script>alert(1)</script>'],
}

// The Engine in which the mock assistant's script writes the Replies, with these parts for the Widgets, and the Dev
// switches of the request being answered: while `assistant.slow` is on, each Event comes the Event pace (300
// milliseconds by default) after the one before, and a Step ends the Step pace (1.5 seconds) after it starts; while
// `assistant.drops` is on, the Reply stops halfway, without message.end. Only this Engine heeds them.
export const scriptEngine =
  ({
    switches,
    paces = devPaces({}),
    scripts = [],
  }: {
    switches: () => DevSwitches
    paces?: Paces
    scripts?: readonly WidgetScript[]
  }): Engine =>
  async ({ question, workspace, tools }) => {
    const now = switches()
    const on = scripts.filter(({ widget }) => tools.some((tool) => tool.widget === widget))
    const has = (name: string) => tools.some((tool) => tool.name === name)
    return paced(
      now['assistant.slow'] && paces,
      scripted(question, on, { workspace, tool: using(tools), has, drops: now['assistant.drops'] }),
    )
  }

// The script's Reply to this Question, made as it is sent: what the first of these parts to recognise it replies, or
// else one of the Replies in markdown, or else what the first part that says anything otherwise says.
function scripted(question: string, scripts: readonly WidgetScript[], reply: ScriptedReply) {
  for (const script of scripts) {
    const events = script.replies(question, reply)
    if (events) return events
  }
  const text = scriptedReplies[question.toLowerCase()]?.join('\n') ?? scripts.find(({ otherwise }) => otherwise)?.otherwise ?? defaultReply
  return replyEvents({ text, drops: reply.drops })
}

// Uses the one of these tools with this name, which the Reply must have.
const using =
  (tools: readonly ReplyTool[]): ScriptedReply['tool'] =>
  (name, args) => {
    const tool = tools.find((one) => one.name === name)
    if (!tool) throw new Error(`The script uses a tool the Reply does not have: ${name}`)
    return tool.use(args)
  }

// How many words each text.delta of the mock assistant's Replies carries.
const wordsPerDelta = 3

// The Reply's Events, made as they are sent: its text a few words at a time, with the Events a tool sent (`sent`), if
// any, after the first words. A Reply that drops ends the stream halfway through its text.
export function* replyEvents({
  text,
  sent: fromTool = [],
  drops,
  started = false,
}: {
  text: string
  sent?: AssistantEvent[]
  drops: boolean
  started?: boolean
}): Generator<AssistantEvent> {
  const pieces = inPieces(text)
  const sent = drops ? pieces.slice(0, Math.ceil(pieces.length / 2)) : pieces
  if (!started) yield { type: 'message.start', id: crypto.randomUUID() }
  for (const [index, piece] of sent.entries()) {
    yield { type: 'text.delta', text: piece }
    if (index === 0) yield* fromTool
  }
  // The stream ends here, without message.end. (Throwing would break the connection instead, but the server may not
  // have sent the Events before it yet.)
  if (drops) return
  yield { type: 'message.end' }
}

// The text, a few words at a time.
function inPieces(text: string): string[] {
  const words = text.match(/\S+\s*/g) ?? []
  return Array.from({ length: Math.ceil(words.length / wordsPerDelta) }, (_, index) =>
    words.slice(index * wordsPerDelta, (index + 1) * wordsPerDelta).join(''),
  )
}

// Says text in the Reply, a few words per text.delta.
export function* say(text: string): Generator<AssistantEvent> {
  for (const piece of inPieces(text)) yield { type: 'text.delta', text: piece }
}

// Thinks in the Reply, a few words per thinking.delta.
export function* think(text: string): Generator<AssistantEvent> {
  for (const piece of inPieces(text)) yield { type: 'thinking.delta', text: piece }
}

// What a tool gives back, run to its end now, and the Events it sent, to pass on later.
export async function ran<Result>(tool: AsyncGenerator<AssistantEvent, Result>): Promise<[Result, AssistantEvent[]]> {
  const events: AssistantEvent[] = []
  for (let next = await tool.next(); ; next = await tool.next()) {
    if (next.done) return [next.value, events]
    events.push(next.value)
  }
}

// These Events, one after the other, each made only when its turn comes, and, while `assistant.slow` is on, sent the
// Event pace after the one before; the end of a Step the Step pace after it, so the Step can be seen running.
async function* paced(
  slow: Paces | false,
  events: Iterable<AssistantEvent> | AsyncIterable<AssistantEvent>,
): AsyncGenerator<AssistantEvent> {
  for await (const event of events) {
    if (slow) await new Promise((resolve) => setTimeout(resolve, event.type === 'step.end' ? slow.step : slow.event))
    yield event
  }
}
