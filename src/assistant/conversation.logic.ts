import type { AssistantEvent, Conversation, KeptPart, KeptTurn, ReplyPart, Step, StepEnd, Turn } from './assistant.logic'

// The Conversation as the Assistant API kept it: each of its Turns answered, its Reply's Timeline as it was kept, each
// Step done or failed, as it ended.
export const kept = (turns: KeptTurn[]): Conversation =>
  turns.map(({ question, parts }) => ({ question, parts: parts.map(keptPart), status: 'answered' }))

// A kept part of a Reply's Timeline, as the Reply shows it. A Step gets its place in the Timeline as its id.
const keptPart = (part: KeptPart, index: number): ReplyPart =>
  part.type === 'step'
    ? {
        type: 'step',
        id: String(index),
        title: part.title,
        ...(part.detail && { detail: part.detail }),
        status: part.failed ? 'failed' : 'done',
      }
    : part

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
      return updateLast(conversation, ({ parts }) => ({ parts: written(parts, 'text', event.text) }))
    case 'thinking.delta':
      return updateLast(conversation, ({ parts }) => ({ parts: written(parts, 'thinking', event.text) }))
    case 'step.start':
      return updateLast(conversation, ({ parts }) => ({
        parts: [...parts, { type: 'step', id: event.id, title: event.title, status: 'running' }],
      }))
    case 'step.end':
      return updateLast(conversation, ({ parts }) => ({ parts: ended(parts, event) }))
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

// The parts with this text or Thinking after them: more of the last part if it is of the same kind, or else a new part
// below them.
const written = (parts: ReplyPart[], type: 'text' | 'thinking', text: string): ReplyPart[] => {
  const last = parts.at(-1)
  return last?.type === type
    ? [...parts.slice(0, -1), { type, text: last.text + text }]
    : [...parts, { type, text }]
}

// The parts with the Step this Event names ended, as the Event words it: done, or failed. A Step that never began is
// added where it ended.
const ended = (parts: ReplyPart[], { id, title, detail, failed }: StepEnd): ReplyPart[] => {
  const step: Step = { type: 'step', id, title, ...(detail && { detail }), status: failed ? 'failed' : 'done' }
  return parts.some((part) => part.type === 'step' && part.id === id)
    ? parts.map((part) => (part.type === 'step' && part.id === id ? step : part))
    : [...parts, step]
}

// The parts with each Step still running left unfinished.
const unfinished = (parts: ReplyPart[]): ReplyPart[] =>
  parts.map((part) => (part.type === 'step' && part.status === 'running' ? { ...part, status: 'unfinished' } : part))

const updateLast = (conversation: Conversation, change: (turn: Turn) => Partial<Turn>): Conversation =>
  conversation.map((turn, index) => (index === conversation.length - 1 ? { ...turn, ...change(turn) } : turn))
