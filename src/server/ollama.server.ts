import type { AssistantEvent } from '../core/assistant'
import type { Engine } from './assistantApi.server'
import type { ChatMessage, modelTools, ToolCall } from './modelInput'
import { lines, modelEngine, type ModelAnswer } from './modelReply.server'

// Where Ollama is and which model it runs, from the OLLAMA_URL and OLLAMA_MODEL settings. The default model won the
// comparison in .docs/adr/0004-default-model.md (`task compare-models`).
export const ollamaSettings = (env: Record<string, string | undefined> = process.env) => ({
  url: env.OLLAMA_URL || 'http://localhost:11434',
  model: env.OLLAMA_MODEL || 'ministral-3:14b',
})

// The Engine that asks a model running in Ollama, at this address, to answer: its thinking streams as Thinking and its
// answer as the Reply's text, with the tools and Steps of every model Engine. It throws before the Reply begins if
// Ollama is not reachable or refuses, such as for a model that is not pulled, and breaks the Reply if Ollama does after
// it began. Stopping the Reply cancels the request.
export const ollamaEngine = ({ url, model, systemPrompt }: { url: string; model: string; systemPrompt?: string }): Engine =>
  modelEngine(ollamaChat({ url, model }), systemPrompt)

// Asks Ollama, at this address, for the model's streamed answer to these messages, with these tools, if any. Throws
// if Ollama is not reachable or refuses; stops when the signal aborts.
const ollamaChat =
  ({ url, model }: { url: string; model: string }) =>
  async (messages: ChatMessage[], tools: typeof modelTools | undefined, signal: AbortSignal): Promise<ModelAnswer> => {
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
    return answered(response.body!)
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

// The model's answer from Ollama's streamed chat, its thinking as Thinking and its content as text as they come, and
// as a message once it is complete. If the stream breaks, or Ollama sends an error before the end, so does the Reply.
async function* answered(body: ReadableStream<Uint8Array>): AsyncGenerator<AssistantEvent, ChatMessage> {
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
        content += message.content
        yield { type: 'text.delta', text: message.content }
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
