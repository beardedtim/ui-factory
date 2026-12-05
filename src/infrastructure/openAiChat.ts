import type { AskModel, ModelMessage, ModelSaid, ModelTool, ToolCall } from '../server/askModel'

// Where a model runs that speaks the OpenAI chat format: the system's name, for errors and the server log, the address
// its API is under (`/chat/completions` is asked under it), the model, and, if the system wants them, the key that pays
// for it and how many tokens one answer may write, thinking included.
export type OpenAiChatSettings = { name: string; url: string; model: string; key?: string; maxTokens?: number }

// The Adapter that asks a model through the OpenAI chat format, as Ollama (under `/v1`) and Together do, streaming its
// answer. It throws before the answer begins if the system is not reachable or refuses, naming the system, and breaks
// the answer if the system does after it began. An answer that reaches the token cap ends with what it has, without
// the tools it was calling, and the server log says so. Stopping the answer, or its signal, cancels the request. The
// key never appears in what it says.
export const openAiChat =
  ({ name, url, model, key, maxTokens }: OpenAiChatSettings): AskModel =>
  async ({ messages, tools, signal }) => {
    const body = {
      model,
      messages: messages.map(openAiMessage),
      ...(tools && { tools: tools.map(openAiTool) }),
      ...(maxTokens && { max_tokens: maxTokens }),
      stream: true,
    }
    const response = await fetch(`${url.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key}` }) },
      body: JSON.stringify(body),
      signal,
    }).catch((error) => {
      if (signal.aborted) throw error
      throw new Error(`${name} is not reachable at ${url}`, { cause: error })
    })
    if (!response.ok) {
      const refused = `${name} refused model "${model}": ${response.status} ${response.statusText}: ${await refusal(response)}`
      throw new Error(key ? refused.replaceAll(key, '[key]') : refused)
    }
    return answered(response.body!, {
      broke: (cause) => new Error(`${name} stopped before the Reply was complete (${cause})`),
      capped: () => console.warn(`${name} hit the token cap (${maxTokens} tokens) for model "${model}": the Reply ends here`),
    })
  }

// A message as the OpenAI chat format takes it: a tool call with its arguments as JSON, and a tool's result naming the
// call it answers. The model's thinking is left out.
function openAiMessage(message: ModelMessage) {
  switch (message.role) {
    case 'tool':
      return { role: 'tool', tool_call_id: message.callId, content: message.content }
    case 'assistant':
      return {
        role: 'assistant',
        content: message.content,
        ...(message.toolCalls && {
          tool_calls: message.toolCalls.map(({ id, name, arguments: args }) => ({
            id,
            type: 'function',
            function: { name, arguments: JSON.stringify(args) },
          })),
        }),
      }
    default:
      return { role: message.role, content: message.content }
  }
}

// A tool as the OpenAI chat format offers it.
const openAiTool = (tool: ModelTool) => ({ type: 'function', function: tool })

// Why the system refused: its error message, or what it said.
async function refusal(response: Response): Promise<string> {
  const text = await response.text()
  try {
    const { error, message } = JSON.parse(text)
    return said(error ?? message ?? text)
  } catch {
    return text
  }
}

// What the system said in an error: its message, or the whole error, as JSON, if it has none.
function said(error: unknown): string {
  if (typeof error === 'string') return error
  const { message } = (error ?? {}) as { message?: unknown }
  return typeof message === 'string' ? message : JSON.stringify(error)
}

// One event of a streamed chat completion: more of the model's message, its reasoning, pieces of the tools it calls,
// and why it finished, or an error.
type ChatChunk = {
  choices?: {
    delta?: {
      content?: string | null
      reasoning_content?: string | null
      reasoning?: string | null
      tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[]
    }
    finish_reason?: string | null
  }[]
  error?: unknown
}

// What the model says in a streamed chat completion: its reasoning (`reasoning_content` on Together, `reasoning` on
// Ollama) as thinking and its content as text, as they come, then the tools it called, whole, at the end. A tool
// call's pieces belong to the call at their index, the first if they have none. If it stopped at the token cap, its
// tool calls are dropped, and `capped` is told. If the stream breaks, or the system sends an error, before the end,
// so does the answer.
async function* answered(
  body: ReadableStream<Uint8Array>,
  { broke, capped }: { broke: (cause: string) => Error; capped: () => void },
): AsyncGenerator<ModelSaid> {
  let finished: string | null | undefined
  const calls: { id?: string; name: string; arguments: string }[] = []
  try {
    for await (const line of lines(body)) {
      if (!line.startsWith('data:')) continue
      const data = line.slice('data:'.length).trim()
      if (data === '[DONE]') {
        if (finished === 'length') capped()
        else yield* calls.map(toolCall)
        return
      }
      const { choices, error }: ChatChunk = JSON.parse(data)
      if (error) throw new Error(said(error))
      const [{ delta, finish_reason } = {}] = choices ?? []
      finished = finish_reason ?? finished
      const reasoning = delta?.reasoning_content || delta?.reasoning
      if (reasoning) yield { type: 'thinking', text: reasoning }
      if (delta?.content) yield { type: 'text', text: delta.content }
      for (const piece of delta?.tool_calls ?? []) {
        const call = (calls[piece.index ?? 0] ??= { name: '', arguments: '' })
        call.id ??= piece.id
        call.name += piece.function?.name ?? ''
        call.arguments += piece.function?.arguments ?? ''
      }
    }
  } catch (cause) {
    throw broke(cause instanceof Error ? cause.message : String(cause))
  }
  throw broke('its stream ended')
}

// A tool call the model made, whole: with the id it was given, or one by its place in the answer, and its arguments as
// an object, or none if they are not JSON.
function toolCall(
  { id, name, arguments: json }: { id?: string; name: string; arguments: string },
  index: number,
): ModelSaid & ToolCall {
  const call = { type: 'tool call' as const, id: id ?? `call_${index}`, name }
  try {
    return { ...call, arguments: JSON.parse(json) }
  } catch {
    return { ...call, arguments: {} }
  }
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
