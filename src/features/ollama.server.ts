import { randomUUID } from 'node:crypto'
import type { AssistantEvent } from '../core/assistant'
import type { Engine, EngineEvent, ReplyTools } from './assistant.server'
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

// Where Ollama is and which model it runs, from the OLLAMA_URL and OLLAMA_MODEL settings. The default model won the
// comparison in .docs/adr/0004-default-model.md (`task compare-models`).
export const ollamaSettings = (env: Record<string, string | undefined> = process.env) => ({
  url: env.OLLAMA_URL || 'http://localhost:11434',
  model: env.OLLAMA_MODEL || 'ministral-3:14b',
})

// The Engine that writes the assistant's Replies, if the ASSISTANT_ENGINE setting names one: `ollama` for a model
// running in Ollama. Without it, the scripted mock writes them.
export const assistantEngine = (env: Record<string, string | undefined> = process.env): Engine | undefined =>
  env.ASSISTANT_ENGINE === 'ollama' ? ollamaEngine(ollamaSettings(env)) : undefined

// The Engine that asks a model running in Ollama, at this address, to answer: its thinking streams as Thinking and its
// answer as the Reply's text. It may look documents up and show a search, with the tools of the Reply, each call
// answered and the model asked again, until it answers without one; after 8 Steps it is given no more tools. It
// throws before the Reply begins if Ollama is not reachable or refuses, such as for a model that is not pulled, and
// breaks the Reply if Ollama does after it began. Stopping the Reply cancels the request.
export const ollamaEngine =
  ({ url, model, systemPrompt }: { url: string; model: string; systemPrompt?: string }): Engine =>
  async ({ question, turns, workspace, tools, signal }) => {
    const chat = ollamaChat({ url, model, signal })
    const given = modelInput(question, turns, workspace, systemPrompt)
    return replyFrom(await chat(given, modelTools), {
      asked: given.at(-1)!,
      askAgain: (said, moreTools) => chat([...given, ...said], moreTools ? modelTools : undefined),
      tools,
    })
  }

// How many Steps a Reply may have. Each other call the model makes counts as one too, except the search it shows, so a
// model that keeps calling tools cannot go on for ever.
const mostSteps = 8

// Asks Ollama, at this address, for the model's streamed answer to these messages, with these tools, if any. Throws
// if Ollama is not reachable or refuses; stops when the signal aborts.
const ollamaChat =
  ({ url, model, signal }: { url: string; model: string; signal: AbortSignal }) =>
  async (messages: ChatMessage[], tools?: typeof modelTools): Promise<ReadableStream<Uint8Array>> => {
    const body = { model, messages, ...(tools && { tools }), stream: true }
    const response = await fetch(new URL('/api/chat', url), {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }).catch((error) => {
      if (signal.aborted) throw error
      throw new Error(`Ollama is not reachable at ${url}`, { cause: error })
    })
    if (!response.ok) throw new Error(`Ollama refused model "${model}": ${await refusal(response)}`)
    return response.body!
  }

// Why Ollama refused: its error, e.g. "model 'x' not found", or its status.
async function refusal(response: Response): Promise<string> {
  const text = await response.text()
  try {
    return JSON.parse(text).error ?? text
  } catch {
    return text || `${response.status} ${response.statusText}`
  }
}

// One line of Ollama's streamed chat: more of the model's message, the tools it calls, the end of it, or an error.
type ChatLine = {
  message?: { content?: string; thinking?: string; tool_calls?: ToolCall[] }
  done?: boolean
  error?: string
}

// The Reply's Events, from the model's first answer and each one after it: whenever the model calls tools, each is
// used, and the model is asked again with what they gave back, given tools while the Reply has Steps left. Once it has
// none, the model is told so with the last tool's result, and its next answer ends the Reply, whether it calls tools or
// not. Its text that follows text it wrote before a tool call starts a new paragraph. Before message.end come this
// Turn's messages, from the Question to the answer.
async function* replyFrom(
  first: ReadableStream<Uint8Array>,
  {
    asked,
    askAgain,
    tools,
  }: {
    asked: ChatMessage
    askAgain: (said: ChatMessage[], moreTools: boolean) => Promise<ReadableStream<Uint8Array>>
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
  for (let body = first, offered = true; ; offered = steps < mostSteps, body = await askAgain(said, offered)) {
    const answer = yield* passed(answered(body, () => endsInText), noted)
    said.push(answer)
    if (!answer.tool_calls) break
    for (const call of answer.tool_calls) {
      const { result, counted } = steps < mostSteps ? yield* passed(used(call, tools), noted) : { result: refused, counted: false }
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

// The model's answer from Ollama's streamed chat, its thinking as Thinking and its content as text as they come, and
// as a message once it is complete; if the Reply's text came last when its text begins (`endsInText`), it starts a
// new paragraph. If the stream breaks, or Ollama sends an error before the end, so does the Reply.
async function* answered(
  body: ReadableStream<Uint8Array>,
  endsInText: () => boolean,
): AsyncGenerator<AssistantEvent, ChatMessage> {
  const broke = (cause: unknown) =>
    new Error(`Ollama stopped before the Reply was complete (${cause instanceof Error ? cause.message : cause})`)
  let content = ''
  let thinking = ''
  const toolCalls: ToolCall[] = []
  try {
    for await (const line of lines(body)) {
      const { message, done, error }: ChatLine = JSON.parse(line)
      if (error) throw new Error(error)
      if (message?.thinking) {
        thinking += message.thinking
        yield { type: 'thinking.delta', text: message.thinking }
      }
      if (message?.content) {
        yield { type: 'text.delta', text: (!content && endsInText() ? '\n\n' : '') + message.content }
        content += message.content
      }
      toolCalls.push(...(message?.tool_calls ?? []))
      if (done)
        return {
          role: 'assistant',
          content,
          ...(thinking && { thinking }),
          ...(toolCalls.length > 0 && { tool_calls: toolCalls }),
        }
    }
  } catch (cause) {
    throw broke(cause)
  }
  throw broke('its stream ended')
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
async function* lines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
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
