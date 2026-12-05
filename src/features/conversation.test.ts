import { describe, expect, it } from 'vitest'
import type { AssistantEvent, Conversation } from '../core/assistant'
import { ask, canAsk, canRetry, endsReply, kept, receive, replyPending, retry, stop, streamEnded } from './conversation'

const reply = 'I can search the documents for you. Try "search for policy".'

const answered: Conversation = [{ question: 'hello', reply, status: 'answered' }]

// The Events of a complete Reply.
const replyEvents: AssistantEvent[] = [
  { type: 'message.start', id: 'm1' },
  { type: 'text.delta', text: reply },
  { type: 'message.end' },
]

const receiveAll = (conversation: Conversation, events: AssistantEvent[]) => events.reduce(receive, conversation)

describe('asking a question', () => {
  it('adds the Question, with the assistant thinking about it', () => {
    expect(ask([], 'hello')).toEqual([{ question: 'hello', reply: '', status: 'thinking' }])
  })

  it('shows the Reply once it is complete', () => {
    expect(receiveAll(ask([], 'hello'), replyEvents)).toEqual(answered)
  })

  it('keeps the Question without spaces around it', () => {
    expect(ask([], '  hello ')).toEqual([{ question: 'hello', reply: '', status: 'thinking' }])
  })
})

describe('several questions', () => {
  it('keeps every Question and Reply in order', () => {
    const conversation = receiveAll(ask(answered, 'hi again'), replyEvents)

    expect(conversation).toEqual([
      { question: 'hello', reply, status: 'answered' },
      { question: 'hi again', reply, status: 'answered' },
    ])
  })
})

describe('canAsk', () => {
  it('allows a Question when nothing is pending', () => {
    expect(canAsk(answered, 'hi again')).toBe(true)
  })

  it('refuses an empty Question, or one of only spaces', () => {
    expect(canAsk([], '')).toBe(false)
    expect(canAsk([], '   ')).toBe(false)
  })

  it('refuses a Question while the assistant is thinking', () => {
    expect(canAsk(ask([], 'hello'), 'hi again')).toBe(false)
  })

  it('allows a new Question after a failure', () => {
    expect(canAsk([{ question: 'hello', reply: '', status: 'failed' }], 'hi again')).toBe(true)
  })
})

describe('the assistant fails', () => {
  it('fails the Turn on an error Event, keeping the Question', () => {
    const conversation = receive(ask([], 'hello'), { type: 'error', message: 'Overloaded' })

    expect(conversation).toEqual([{ question: 'hello', reply: '', status: 'failed' }])
  })

  it('nothing arrived: fails the Turn when the Events stop before the Reply begins', () => {
    expect(streamEnded(ask([], 'hello'))).toEqual([{ question: 'hello', reply: '', status: 'failed' }])
  })

  it('leaves a complete Reply alone when the Events stop', () => {
    expect(streamEnded(answered)).toEqual(answered)
  })

  it('Retry asks the same Question again, without a second copy of it', () => {
    const failed: Conversation = [{ question: 'hello', reply: 'I can', status: 'failed' }]

    expect(retry(failed)).toEqual([{ question: 'hello', reply: '', status: 'thinking' }])
  })
})

describe('streaming replies', () => {
  const replying = receiveAll(ask([], 'hello'), [
    { type: 'message.start', id: 'm1' },
    { type: 'text.delta', text: 'I can search ' },
  ])

  it('text streams in: shows the Reply so far as each piece arrives, still replying', () => {
    expect(replying).toEqual([{ question: 'hello', reply: 'I can search ', status: 'replying' }])
    expect(receive(replying, { type: 'text.delta', text: 'the documents for ' })).toEqual([
      { question: 'hello', reply: 'I can search the documents for ', status: 'replying' },
    ])
  })

  it('a reply is pending while the assistant thinks and while it replies, and no Question can be asked meanwhile', () => {
    expect(replyPending(ask([], 'hello'))).toBe(true)
    expect(replyPending(replying)).toBe(true)
    expect(replyPending(answered)).toBe(false)
    expect(canAsk(replying, 'hi again')).toBe(false)
  })

  it('stopping a reply: keeps the Reply where it was, marked stopped, and a new Question can be asked', () => {
    const stopped = stop(replying)

    expect(stopped).toEqual([{ question: 'hello', reply: 'I can search ', status: 'stopped' }])
    expect(replyPending(stopped)).toBe(false)
    expect(canAsk(stopped, 'hi again')).toBe(true)
    expect(canRetry(stopped)).toBe(false)
  })

  it('stopping before the Reply begins: marks the Turn stopped', () => {
    expect(stop(ask([], 'hello'))).toEqual([{ question: 'hello', reply: '', status: 'stopped' }])
  })

  it('stopping leaves a complete Reply alone, and the Events stopping after it change nothing', () => {
    expect(stop(answered)).toEqual(answered)
    expect(streamEnded(stop(replying))).toEqual(stop(replying))
  })

  it('the stream drops: keeps the partial Reply, marked interrupted, which Retry asks again', () => {
    const interrupted = streamEnded(replying)

    expect(interrupted).toEqual([{ question: 'hello', reply: 'I can search ', status: 'interrupted' }])
    expect(canRetry(interrupted)).toBe(true)
    expect(retry(interrupted)).toEqual([{ question: 'hello', reply: '', status: 'thinking' }])
  })

  it('an error Event after the Reply began: keeps the partial Reply, marked interrupted', () => {
    expect(receive(replying, { type: 'error', message: 'Overloaded' })).toEqual([
      { question: 'hello', reply: 'I can search ', status: 'interrupted' },
    ])
  })

  it('nothing arrived: Retry is offered for a failed Turn', () => {
    expect(canRetry(streamEnded(ask([], 'hello')))).toBe(true)
    expect(canRetry(answered)).toBe(false)
  })
})

describe('endsReply', () => {
  it('is true for the Event that completes the Reply, and for an error', () => {
    expect(endsReply({ type: 'message.end' })).toBe(true)
    expect(endsReply({ type: 'error', message: 'Overloaded' })).toBe(true)
  })

  it('is false while the Reply is still coming', () => {
    expect(endsReply({ type: 'message.start', id: 'm1' })).toBe(false)
    expect(endsReply({ type: 'text.delta', text: 'I can' })).toBe(false)
  })
})

describe('Workspace Events', () => {
  it('leave the Conversation unchanged', () => {
    const thinking = ask([], 'search for zzzz')
    const update: AssistantEvent = {
      type: 'workspace.update',
      id: 'w1',
      version: 1,
      widget: 'search',
      query: 'zzzz',
      results: [],
    }

    expect(receive(thinking, update)).toEqual(thinking)
  })
})

describe('unknown Events', () => {
  it('ignores an Event type it does not know', () => {
    const thinking = ask([], 'hello')
    const unknown = { type: 'some.future.event' } as unknown as AssistantEvent

    expect(receive(thinking, unknown)).toEqual(thinking)
  })
})

describe('reloading a conversation', () => {
  it('shows each Turn the Assistant API kept, answered, oldest first', () => {
    expect(
      kept([
        { question: 'hello', reply },
        { question: 'search for policy', reply: 'I found 5 documents for "policy".' },
      ]),
    ).toEqual([
      { question: 'hello', reply, status: 'answered' },
      { question: 'search for policy', reply: 'I found 5 documents for "policy".', status: 'answered' },
    ])
  })
})
