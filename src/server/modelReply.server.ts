import { randomUUID } from 'node:crypto'
import type { AssistantEvent } from '../core/assistant'
import type { Engine, EngineEvent, ReplyTools } from './assistantApi.server'
import type { AskModel, ModelAnswer, ModelMessage, ToolCall } from './askModel'
import { enough, lookedUp, modelInput, modelTools, refused, shownSearch, unknownTool } from './modelInput'

// An Engine in which a model, asked through this Adapter, answers: it is given the model input, and may look documents
// up and show a search, with the tools of the Reply, each call answered and the model asked again, until it answers
// without one; after 8 Steps it is given no more tools. It throws before the Reply begins if asking does, and breaks
// the Reply if the answer does after it began. Stopping the Reply stops the model.
export const modelEngine =
  (ask: AskModel, systemPrompt?: string): Engine =>
  async ({ question, turns, workspace, tools, signal }) => {
    const given = modelInput(question, turns, workspace, systemPrompt)
    const asking = (said: ModelMessage[], moreTools: boolean) =>
      ask({ messages: [...given, ...said], ...(moreTools && { tools: modelTools }), signal })
    return replyFrom(await asking([], true), { asked: given.at(-1)!, askAgain: asking, tools })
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
    asked: ModelMessage
    askAgain: (said: ModelMessage[], moreTools: boolean) => Promise<ModelAnswer>
    tools: ReplyTools
  },
): AsyncGenerator<EngineEvent> {
  yield { type: 'message.start', id: randomUUID() }
  const said: ModelMessage[] = []
  let steps = 0
  // Whether the Reply's Timeline so far ends in text: the last of its parts to arrive, Thinking, a Step or text, is text.
  let endsInText = false
  const noted = (event: AssistantEvent) => {
    if (timelineEvents.has(event.type)) endsInText = event.type === 'text.delta'
    return event
  }
  for (let answer = first, offered = true; ; offered = steps < mostSteps, answer = await askAgain(said, offered)) {
    const message = yield* passed(answered(answer), paragraphed(() => endsInText, noted))
    said.push(message)
    if (!message.toolCalls) break
    for (const call of message.toolCalls) {
      const { result, counted } =
        steps < mostSteps ? yield* passed(used(call, tools), noted) : { result: refused, counted: false }
      if (counted) steps += 1
      said.push({
        role: 'tool',
        callId: call.id,
        content: counted && steps === mostSteps ? `${result}\n\n${enough}` : result,
      })
    }
    if (!offered) break
  }
  yield { type: 'model.messages', messages: [asked, ...said] }
  yield { type: 'message.end' }
}

// The model's answer as the Reply's Events: its thinking as Thinking and its text as text, as they come; then the
// whole message it said, with the tools it called.
async function* answered(answer: ModelAnswer): AsyncGenerator<AssistantEvent, Extract<ModelMessage, { role: 'assistant' }>> {
  let content = ''
  let thinking = ''
  const toolCalls: ToolCall[] = []
  for await (const piece of answer) {
    if (piece.type === 'tool call') toolCalls.push({ id: piece.id, name: piece.name, arguments: piece.arguments })
    else if (piece.type === 'thinking') {
      thinking += piece.text
      yield { type: 'thinking.delta', text: piece.text }
    } else {
      content += piece.text
      yield { type: 'text.delta', text: piece.text }
    }
  }
  return { role: 'assistant', content, ...(thinking && { thinking }), ...(toolCalls.length > 0 && { toolCalls }) }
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
  { name, arguments: args }: ToolCall,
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
