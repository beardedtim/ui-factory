import type { AssistantEvent, Conversation, KeptTurn, ReplyPart, Turn } from './assistant.logic'
import { fromKept, timeline } from './timeline.logic'

// The Conversation as the Assistant API kept it: each of its Turns answered, its Reply's Timeline as it was kept, each
// Step done or failed, as it ended.
export const kept = (turns: KeptTurn[]): Conversation =>
  turns.map(({ question, parts }) => ({ question, parts: fromKept(parts), status: 'answered' }))

// Whether the last Question is still waiting for its Reply, or the Reply is still arriving.
export const replyPending = (conversation: Conversation): boolean => {
  const status = conversation.at(-1)?.status
  return status === 'waiting' || status === 'replying'
}

// Whether the user may ask this Question now: it has some text, and no Reply is pending.
export const canAsk = (conversation: Conversation, question: string): boolean =>
  question.trim() !== '' && !replyPending(conversation)

// Whether the user may ask the last Question again: no Reply came, or the stream broke during it.
export const canRetry = (conversation: Conversation): boolean => {
  const status = conversation.at(-1)?.status
  return status === 'failed' || status === 'interrupted'
}

// The Conversation with a new Turn for the Question, waiting for its Reply.
export const ask = (conversation: Conversation, question: string): Conversation => [
  ...conversation,
  { question: question.trim(), parts: [], status: 'waiting' },
]

// The Conversation with its last Question asked again, in place, its earlier Reply forgotten.
export const retry = (conversation: Conversation): Conversation =>
  updateLast(conversation, () => ({ parts: [], status: 'waiting' }))

// The Conversation once the last Turn gets this Event, as it arrives. An Event type it does not know changes nothing.
export const receive = (conversation: Conversation, event: AssistantEvent): Conversation => {
  switch (event.type) {
    case 'message.start':
      return updateLast(conversation, () => ({ status: 'replying' }))
    case 'text.delta':
    case 'thinking.delta':
    case 'step.start':
    case 'step.end':
      return updateLast(conversation, ({ parts }) => ({ parts: timeline(parts, event) }))
    case 'message.end':
      return updateLast(conversation, () => ({ status: 'answered' }))
    case 'error':
      return streamEnded(conversation)
    default:
      return conversation
  }
}

// Whether this Event is the last of its Reply: no Event after it belongs to the Reply.
export const endsReply = (event: AssistantEvent): boolean => event.type === 'message.end' || event.type === 'error'

// The Conversation once the Events stop: a Reply that never began failed; one that began keeps what came, interrupted.
// A Step still running is left unfinished.
export const streamEnded = (conversation: Conversation): Conversation =>
  updateLast(conversation, ({ status, parts }) => ({
    status: status === 'waiting' ? 'failed' : status === 'replying' ? 'interrupted' : status,
    parts: unfinished(parts),
  }))

// The Conversation once the user stops the pending Reply: it stays where it was, a Step still running left unfinished.
export const stop = (conversation: Conversation): Conversation =>
  replyPending(conversation)
    ? updateLast(conversation, ({ parts }) => ({ status: 'stopped', parts: unfinished(parts) }))
    : conversation

// The parts with each Step still running left unfinished.
const unfinished = (parts: ReplyPart[]): ReplyPart[] =>
  parts.map((part) => (part.type === 'step' && part.status === 'running' ? { ...part, status: 'unfinished' } : part))

const updateLast = (conversation: Conversation, change: (turn: Turn) => Partial<Turn>): Conversation =>
  conversation.map((turn, index) => (index === conversation.length - 1 ? { ...turn, ...change(turn) } : turn))
