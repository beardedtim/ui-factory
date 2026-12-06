import type { KeptTurn } from './assistant.logic'
import type { ModelMessage } from './askModel.logic'
// The system prompt's wording, in a file of its own so it can be edited without touching code.
import systemPrompt from './assistantSystemPrompt.logic.md?raw'

// An earlier Turn as the model is given it: kept, with the model's own messages for it, if it kept them.
export type ModelTurn = KeptTurn & { messages?: ModelMessage[] }

// What the model is given to answer a Question: the system prompt, with the Reply's briefing after it (how to use each
// Widget that is on, and what the user is looking at in the Workspace, if it shows one), then each earlier Turn as chat
// history, then the Question. An earlier Turn is replayed as the model's own messages, its tool calls and their
// results, without its thinking; or, if it kept none, as its Question and its Reply's text.
export function modelInput(
  question: string,
  turns: readonly ModelTurn[],
  briefing: readonly string[] = [],
  prompt = systemPrompt,
): ModelMessage[] {
  return [
    { role: 'system', content: [prompt.trim(), ...briefing].filter(Boolean).join('\n\n') },
    ...turns.flatMap(replayed),
    { role: 'user', content: question },
  ]
}

// An earlier Turn as chat history.
const replayed = ({ question, parts, messages }: ModelTurn): ModelMessage[] =>
  messages?.map(withoutThinking) ?? [
    { role: 'user', content: question },
    { role: 'assistant', content: parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n\n') },
  ]

// A message as it is replayed: what the model said, without its thinking.
function withoutThinking(message: ModelMessage): ModelMessage {
  if (message.role !== 'assistant') return message
  const { content, toolCalls } = message
  return { role: 'assistant', content, ...(toolCalls && { toolCalls }) }
}

// The model is told this with the result of its last lookup in a Reply, and is given no more tools.
export const enough = 'That was your last lookup for this answer: answer now with what you have.'

// What the model is told when it uses a tool after its last lookup.
export const refused = `Not done: ${enough}`
