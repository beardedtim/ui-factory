import type { AssistantEvent } from '../core/assistant'
import type { Engine } from './assistantApi.server'
import type { ChatMessage, modelTools, ToolCall } from './modelInput'
import { lines, modelEngine, type ModelAnswer } from './modelReply.server'

// Where Together's API is, which model it runs, the key that pays for it, and how many tokens one call to the model may
// write, thinking included, from the TOGETHER_URL, TOGETHER_MODEL, TOGETHER_API_KEY and TOGETHER_MAX_TOKENS settings;
// a cap that is not a positive whole number is the default. Only `task dev:together` sets the key (.docs/adr/0005-together-engine.md).
export const togetherSettings = (env: Record<string, string | undefined> = process.env) => ({
  url: env.TOGETHER_URL || 'https://api.together.xyz/v1',
  model: env.TOGETHER_MODEL || 'zai-org/GLM-5.3-Flash',
  key: env.TOGETHER_API_KEY || undefined,
  maxTokens: /^[1-9]\d*$/.test(env.TOGETHER_MAX_TOKENS ?? '') ? Number(env.TOGETHER_MAX_TOKENS) : 16384,
})

// The Engine that asks a model on Together AI, with this key, to answer: its reasoning streams as Thinking and its
// answer as the Reply's text, with the tools and Steps of every model Engine. It throws before the Reply begins if the
// key is not set, or Together is not reachable or refuses, and breaks the Reply if Together does after it began. A call
// that reaches the token cap ends the Reply with what it has. Stopping the Reply cancels the request. The key never
// appears in what it says.
export const togetherEngine = ({
  systemPrompt,
  ...settings
}: ReturnType<typeof togetherSettings> & { systemPrompt?: string }): Engine =>
  modelEngine(togetherChat(settings), systemPrompt)

// Asks Together for the model's streamed answer to these messages, with these tools, if any, as an OpenAI-compatible
// chat completion. Throws if the key is not set, or Together is not reachable or refuses; stops when the signal aborts.
const togetherChat =
  ({ url, model, key, maxTokens }: ReturnType<typeof togetherSettings>) =>
  async (messages: ChatMessage[], tools: typeof modelTools | undefined, signal: AbortSignal): Promise<ModelAnswer> => {
    if (!key) throw new Error('TOGETHER_API_KEY is not set')
    const body = { model, messages: openAiMessages(messages), ...(tools && { tools }), max_tokens: maxTokens, stream: true }
    const response = await fetch(`${url.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    }).catch((error) => {
      if (signal.aborted) throw error
      throw new Error(`Together is not reachable at ${url}`, { cause: error })
    })
    if (!response.ok)
      throw new Error(
        `Together refused model "${model}": ${response.status} ${response.statusText}: ${await refusal(response)}`.replaceAll(
          key,
          '[key]',
        ),
      )
    return answered(response.body!, () =>
      console.warn(`Together hit the token cap (${maxTokens} tokens) for model "${model}": the Reply ends here`),
    )
  }

// Why Together refused: its error message, or what it said.
async function refusal(response: Response): Promise<string> {
  const text = await response.text()
  try {
    const { error, message } = JSON.parse(text)
    return said(error ?? message ?? text)
  } catch {
    return text
  }
}

// What Together said in an error: its message, or the whole error, as JSON, if it has none.
function said(error: unknown): string {
  if (typeof error === 'string') return error
  const { message } = (error ?? {}) as { message?: unknown }
  return typeof message === 'string' ? message : JSON.stringify(error)
}

// The messages as an OpenAI-compatible chat takes them: tool calls with their arguments as JSON and an id, and each
// tool's result naming the call it answers, in the order the model made them. The model's thinking is left out.
function openAiMessages(messages: ChatMessage[]) {
  let unanswered: string[] = []
  return messages.map(({ role, content, tool_calls }) => {
    if (role === 'tool') return { role, content, tool_call_id: unanswered.shift() }
    if (role !== 'assistant' || !tool_calls) return { role, content }
    unanswered = tool_calls.map(({ id }, index) => id ?? `call_${index}`)
    return {
      role,
      content,
      tool_calls: tool_calls.map(({ function: { name, arguments: args } }, index) => ({
        id: unanswered[index],
        type: 'function',
        function: { name, arguments: JSON.stringify(args) },
      })),
    }
  })
}

// One event of Together's streamed chat completion: more of the model's message, its reasoning, pieces of the tools it
// calls, and why it finished, or an error.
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

// The model's answer from Together's streamed chat completion, its reasoning as Thinking and its content as text as
// they come, and as a message once it is complete. Its tool calls arrive in pieces, a piece with no index belonging to
// the first, and are whole at the end. If it stopped at the token cap, its tool calls are dropped, so the Reply ends
// with what it has, and `capped` is told. If
// the stream breaks, or Together sends an error before the end, so does the Reply.
async function* answered(body: ReadableStream<Uint8Array>, capped: () => void): AsyncGenerator<AssistantEvent, ChatMessage> {
  const broke = (cause: unknown) =>
    new Error(`Together stopped before the Reply was complete (${cause instanceof Error ? cause.message : cause})`)
  let content = ''
  let thinking = ''
  let finished: string | null | undefined
  const calls: { id?: string; name: string; arguments: string }[] = []
  try {
    for await (const line of lines(body)) {
      if (!line.startsWith('data:')) continue
      const data = line.slice('data:'.length).trim()
      if (data === '[DONE]') {
        if (finished === 'length') capped()
        return {
          role: 'assistant',
          content,
          ...(thinking && { thinking }),
          ...(calls.length > 0 && finished !== 'length' && { tool_calls: calls.map(toolCall) }),
        }
      }
      const { choices, error }: ChatChunk = JSON.parse(data)
      if (error) throw new Error(said(error))
      const [{ delta, finish_reason } = {}] = choices ?? []
      finished = finish_reason ?? finished
      const reasoning = delta?.reasoning_content || delta?.reasoning
      if (reasoning) {
        thinking += reasoning
        yield { type: 'thinking.delta', text: reasoning }
      }
      if (delta?.content) {
        content += delta.content
        yield { type: 'text.delta', text: delta.content }
      }
      for (const piece of delta?.tool_calls ?? []) {
        const call = (calls[piece.index ?? 0] ??= { name: '', arguments: '' })
        call.id ??= piece.id
        call.name += piece.function?.name ?? ''
        call.arguments += piece.function?.arguments ?? ''
      }
    }
  } catch (cause) {
    throw broke(cause)
  }
  throw broke('its stream ended')
}

// A tool call the model made, whole: its arguments as an object, or none if they are not JSON.
function toolCall({ id, name, arguments: json }: { id?: string; name: string; arguments: string }): ToolCall {
  try {
    return { id, function: { name, arguments: JSON.parse(json) } }
  } catch {
    return { id, function: { name, arguments: {} } }
  }
}
