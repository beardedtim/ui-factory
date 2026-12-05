import type { AssistantEvent, Conversation, ConversationRecord, Turn } from '../core/assistant'

// The Conversation as the Assistant API kept it: each of its Turns answered.
export const kept = (turns: ConversationRecord['turns']): Conversation =>
  turns.map(({ question, reply }) => ({ question, reply, status: 'answered' }))

// Whether the assistant is still thinking about, or replying to, the last Question.
export const replyPending = (conversation: Conversation): boolean => {
  const status = conversation.at(-1)?.status
  return status === 'thinking' || status === 'replying'
}

// Whether the user may ask this Question now: it has some text, and no Reply is pending.
export const canAsk = (conversation: Conversation, question: string): boolean =>
  question.trim() !== '' && !replyPending(conversation)

// Whether the user may ask the last Question again: no Reply came, or the stream broke during it.
export const canRetry = (conversation: Conversation): boolean => {
  const status = conversation.at(-1)?.status
  return status === 'failed' || status === 'interrupted'
}

// The Conversation with a new Turn for the Question, the assistant thinking about it.
export const ask = (conversation: Conversation, question: string): Conversation => [
  ...conversation,
  { question: question.trim(), reply: '', status: 'thinking' },
]

// The Conversation with its last Question asked again, in place, its earlier Reply forgotten.
export const retry = (conversation: Conversation): Conversation =>
  updateLast(conversation, () => ({ reply: '', status: 'thinking' }))

// The Conversation once the last Turn gets this Event, as it arrives. An Event type it does not know changes nothing.
export const receive = (conversation: Conversation, event: AssistantEvent): Conversation => {
  switch (event.type) {
    case 'message.start':
      return updateLast(conversation, () => ({ status: 'replying' }))
    case 'text.delta':
      return updateLast(conversation, ({ reply }) => ({ reply: reply + event.text }))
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
export const streamEnded = (conversation: Conversation): Conversation =>
  updateLast(conversation, ({ status }) => ({
    status: status === 'thinking' ? 'failed' : status === 'replying' ? 'interrupted' : status,
  }))

// The Conversation once the user stops the pending Reply: it stays where it was.
export const stop = (conversation: Conversation): Conversation =>
  replyPending(conversation) ? updateLast(conversation, () => ({ status: 'stopped' })) : conversation

const updateLast = (conversation: Conversation, change: (turn: Turn) => Partial<Turn>): Conversation =>
  conversation.map((turn, index) => (index === conversation.length - 1 ? { ...turn, ...change(turn) } : turn))
