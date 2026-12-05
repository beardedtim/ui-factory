import type { AssistantEvent } from '../core/assistant'
import { devPaces, type DevSwitches, type Paces } from '../server/devSwitches.server'
import { counted, type Engine, type ReplyTools, type ShownSearch, type WorkspaceSnapshot } from './engine.logic'

// The mock assistant's script. It is not an LLM: it is only there to prove the Assistant API.
// "search for X" or "find X", in any case, shows Search for the Query X in the Workspace.
const searchQuestion = /^(?:search\s+for|find)\s+(.+)$/i
// "research X", in any case, looks X up in steps the Reply shows, and answers from what it found, leaving the
// Workspace alone.
const researchQuestion = /^research\s+(.+)$/i
// "think first", in any case, thinks, looks up "policy" in a step, says what it found, thinks again, and answers, so
// Thinking can be seen before and between the other parts of a Reply.
const thinkFirstQuestion = /^think\s+first$/i
// "what am I looking at?", in any case, says what the Workspace shows, from the snapshot that comes with the Question.
const lookingAtQuestion = /^what\s+am\s+i\s+looking\s+at\??$/i

// What the mock assistant says to a Question it does not recognise.
const defaultReply = 'I can search the documents for you. Try "search for policy".'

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

// The Engine in which the mock assistant's script writes the Replies, with the Dev switches of the request being
// answered: while `assistant.slow` is on, each Event comes the Event pace (300 milliseconds by default) after the one
// before, and a Step ends the Step pace (1.5 seconds) after it starts; while `assistant.drops` is on, the Reply stops
// halfway, without message.end. Only this Engine heeds them.
export const scriptEngine =
  ({ switches, paces = devPaces({}) }: { switches: () => DevSwitches; paces?: Paces }): Engine =>
  async ({ question, workspace, tools }) => {
    const now = switches()
    return paced(now['assistant.slow'] && paces, scripted(question, workspace, tools, now['assistant.drops']))
  }

// The script's Reply to this Question, made as it is sent.
function scripted(question: string, workspace: WorkspaceSnapshot, tools: ReplyTools, drops: boolean) {
  const researched = researchQuestion.exec(question)?.[1]
  if (researched) return research(researched, { drops, tools })
  if (thinkFirstQuestion.test(question)) return thinkFirst(tools)
  const query = searchQuestion.exec(question)?.[1]
  if (query) return searchFor(query, { drops, tools })
  const scripted = scriptedReplies[question.toLowerCase()]
  return replyEvents({ text: lookingAtQuestion.test(question) ? lookingAt(workspace) : (scripted?.join('\n') ?? defaultReply), drops })
}

// The Reply to "search for X": it shows Search for the Query, deciding whether the Workspace changes or the search is
// proposed once the Reply has begun, and says how many documents it found, with the Workspace Event after the first
// words; or says the search failed.
async function* searchFor(query: string, { drops, tools }: { drops: boolean; tools: ReplyTools }): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  const [shown, shows] = await ran(tools.showSearch(query))
  yield* replyEvents({ text: foundFor(query, shown), shown: shows, drops, started: true })
}

// What the script says once it showed a search.
function foundFor(query: string, shown: ShownSearch): string {
  if (shown.outcome === 'failed') return `I could not search for "${query}": the search failed.`
  const count = shown.search.results.length
  return count === 0 ? `I found no documents for "${query}".` : `I found ${counted(shown.search.results)} for "${query}".`
}

// What the user is looking at, from the Workspace snapshot that came with their Question.
function lookingAt({ widget, query, results = [] }: WorkspaceSnapshot): string {
  if (widget !== 'search') return defaultReply
  if (!query) return "You're not searching for anything yet."
  if (results.length === 0) return `You're looking at no results for "${query}".`
  return `You're looking at ${results.length} ${results.length === 1 ? 'result' : 'results'} for "${query}".`
}

// How many words each text.delta of the mock assistant's Replies carries.
const wordsPerDelta = 3

// The Reply's Events, made as they are sent: its text a few words at a time, with the Events that show a search, if
// any, after the first words. A Reply that drops ends the stream halfway through its text.
function* replyEvents({
  text,
  shown = [],
  drops,
  started = false,
}: {
  text: string
  shown?: AssistantEvent[]
  drops: boolean
  started?: boolean
}): Generator<AssistantEvent> {
  const pieces = inPieces(text)
  const sent = drops ? pieces.slice(0, Math.ceil(pieces.length / 2)) : pieces
  if (!started) yield { type: 'message.start', id: crypto.randomUUID() }
  for (const [index, piece] of sent.entries()) {
    yield { type: 'text.delta', text: piece }
    if (index === 0) yield* shown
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

// The Reply to "research X", made as it is sent: it says it will look, looks the Query up in one Step, and, if it found
// any, reads the first in a second, then answers from what it found, each Step worded for the UI to show as it is. A
// failed lookup fails its Step, and the Reply carries on to say so. A Reply that drops ends the stream while its first
// Step runs.
async function* research(query: string, { drops, tools }: { drops: boolean; tools: ReplyTools }): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  yield* say('Let me look that up.')
  if (drops) {
    yield { type: 'step.start', id: crypto.randomUUID(), title: `Searching for "${query}"` }
    return
  }
  const found = yield* tools.lookUp(query)
  if (!found) yield* say(`I could not look up "${query}": the search failed.`)
  else {
    const [closest] = found
    if (!closest) yield* say(`I found no documents about "${query}".`)
    else {
      const reading = crypto.randomUUID()
      yield { type: 'step.start', id: reading, title: `Reading "${closest.title}"` }
      yield { type: 'step.end', id: reading, title: `Read "${closest.title}"`, detail: [closest.snippet] }
      yield* say(
        `I found ${counted(found)} about "${query}". The closest is **${closest.title}**, which says: "${closest.snippet}"`,
      )
    }
  }
  yield { type: 'message.end' }
}

// The Reply to "think first", made as it is sent: Thinking, a Step that looks up "policy", text saying what it found,
// more Thinking, and more text, so every place Thinking can take in a Reply shows.
async function* thinkFirst(tools: ReplyTools): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  yield* think(
    'The user wants me to think before I answer. I should look up the policies first, then say which matters most.',
  )
  const found = yield* tools.lookUp('policy')
  const [closest] = found ?? []
  if (!found || !closest) yield* say('I could not find any policies.')
  else {
    yield* say(`I found ${counted(found)} about "policy".`)
    yield* think(`Which of them is closest? ${closest.title} comes first, so I will name that one.`)
    yield* say(`The closest is **${closest.title}**.`)
  }
  yield { type: 'message.end' }
}

// Says text in the Reply, a few words per text.delta.
function* say(text: string): Generator<AssistantEvent> {
  for (const piece of inPieces(text)) yield { type: 'text.delta', text: piece }
}

// Thinks in the Reply, a few words per thinking.delta.
function* think(text: string): Generator<AssistantEvent> {
  for (const piece of inPieces(text)) yield { type: 'thinking.delta', text: piece }
}

// What a tool gives back, run to its end now, and the Events it sent, to pass on later.
async function ran<Result>(tool: AsyncGenerator<AssistantEvent, Result>): Promise<[Result, AssistantEvent[]]> {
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
