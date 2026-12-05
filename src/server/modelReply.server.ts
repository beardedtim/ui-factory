import { randomUUID } from 'node:crypto'
import type { AssistantEvent } from '../core/assistant'
import type { Engine, EngineEvent, ReplyTools } from './assistantApi.server'
import {
  enough,
  lookedUp,
  type ChatMessage,
  modelInput,
  modelTools,
  refused,
  shownSearch,
  type ToolCall,
  unknownTool,
} from './modelInput'

// The model's answer as it streams: its thinking as Thinking and its text as text, as they come, then the whole
// message once it is complete. It throws if the answer breaks before then.
export type ModelAnswer = AsyncGenerator<AssistantEvent, ChatMessage>

// Asks a model for its answer to these messages, offered these tools, if any. Throws before the answer begins if the
// model cannot answer; stops when the signal aborts.
export type ModelChat = (
  messages: ChatMessage[],
  tools: typeof modelTools | undefined,
  signal: AbortSignal,
) => Promise<ModelAnswer>

// An Engine in which a model, asked through this chat, answers: it is given the model input, and may look documents up
// and show a search, with the tools of the Reply, each call answered and the model asked again, until it answers
// without one; after 8 Steps it is given no more tools. It throws before the Reply begins if the chat does, and breaks
// the Reply if the chat does after it began. Stopping the Reply cancels the chat.
export const modelEngine =
  (chat: ModelChat, systemPrompt?: string): Engine =>
  async ({ question, turns, workspace, tools, signal }) => {
    const given = modelInput(question, turns, workspace, systemPrompt)
    return replyFrom(await chat(given, modelTools, signal), {
      asked: given.at(-1)!,
      askAgain: (said, moreTools) => chat([...given, ...said], moreTools ? modelTools : undefined, signal),
      tools,
    })
  }

// How many Steps a Reply may have. Each other call the model makes counts as one too, except the search it shows, so a
// model that keeps calling tools cannot go on for ever.
const mostSteps = 8

// The Reply's Events, from the model's first answer and each one after it: whenever the model calls tools, each is
// used, and the model is asked again with what they gave back, given tools while the Reply has Steps left. Once it has
// none, the model is told so with the last tool's result, and its next answer ends the Reply, whether it calls tools or
// not. Its text that follows text it wrote before a tool call starts a new paragraph. Before message.end come this
// Turn's messages, from the Question to the answer.
async function* replyFrom(
  first: ModelAnswer,
  {
    asked,
    askAgain,
    tools,
  }: {
    asked: ChatMessage
    askAgain: (said: ChatMessage[], moreTools: boolean) => Promise<ModelAnswer>
    tools: ReplyTools
  },
): AsyncGenerator<EngineEvent> {
  yield { type: 'message.start', id: randomUUID() }
  const said: ChatMessage[] = []
  let steps = 0
  // Whether the Reply's Timeline so far ends in text: the last of its parts to arrive, Thinking, a Step or text, is text.
  let endsInText = false
  const noted = (event: AssistantEvent) => {
    if (timelineEvents.has(event.type)) endsInText = event.type === 'text.delta'
    return event
  }
  for (let answer = first, offered = true; ; offered = steps < mostSteps, answer = await askAgain(said, offered)) {
    const message = yield* passed(answer, paragraphed(() => endsInText, noted))
    said.push(message)
    if (!message.tool_calls) break
    for (const call of message.tool_calls) {
      const { result, counted } =
        steps < mostSteps ? yield* passed(used(call, tools), noted) : { result: refused, counted: false }
      if (counted) steps += 1
      said.push({
        role: 'tool',
        tool_name: call.function.name,
        content: counted && steps === mostSteps ? `${result}\n\n${enough}` : result,
      })
    }
    if (!offered) break
  }
  yield { type: 'model.messages', messages: [asked, ...said] }
  yield { type: 'message.end' }
}

// Notes each Event of one answer, its first text starting a new paragraph if the Reply's text came last when it
// begins (`endsInText`).
function paragraphed(endsInText: () => boolean, note: (event: AssistantEvent) => AssistantEvent) {
  let wrote = false
  return (event: AssistantEvent) => {
    if (event.type !== 'text.delta' || wrote) return note(event)
    wrote = true
    return note(endsInText() ? { ...event, text: `\n\n${event.text}` } : event)
  }
}

// These Events, each noted as it passes, and what they give back.
async function* passed<Result>(
  events: AsyncGenerator<AssistantEvent, Result>,
  note: (event: AssistantEvent) => AssistantEvent,
): AsyncGenerator<AssistantEvent, Result> {
  try {
    for (let next = await events.next(); ; next = await events.next()) {
      if (next.done) return next.value
      yield note(next.value)
    }
  } finally {
    await events.return(undefined as Result)
  }
}

// The Events that add a part to a Reply's Timeline, or more to its last.
const timelineEvents = new Set<AssistantEvent['type']>(['text.delta', 'thinking.delta', 'step.start', 'step.end'])

// What a tool the model called gives back to it, used with the tools of the Reply, and whether the call counts towards
// the Reply's Steps: every call does, but the one that shows a search in the Workspace or proposes it.
async function* used(
  { function: { name, arguments: args } }: ToolCall,
  tools: ReplyTools,
): AsyncGenerator<AssistantEvent, { result: string; counted: boolean }> {
  const query = typeof args?.query === 'string' ? args.query.trim() : ''
  if (query && name === 'search_documents') return { result: lookedUp(yield* tools.lookUp(query)), counted: true }
  if (query && name === 'show_search') {
    const shown = yield* tools.showSearch(query)
    return { result: shownSearch(shown), counted: shown.outcome !== 'shown' && shown.outcome !== 'proposed' }
  }
  return { result: unknownTool(name), counted: true }
}

// The non-empty lines of a stream of text, as they arrive. Stopping early cancels the stream.
export async function* lines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffered = ''
  try {
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      const pieces = (buffered + decoder.decode(read.value, { stream: true })).split('\n')
      buffered = pieces.pop() ?? ''
      yield* pieces.filter((line) => line.trim())
    }
    if (buffered.trim()) yield buffered
  } finally {
    await reader.cancel()
  }
}
