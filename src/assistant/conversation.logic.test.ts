import { describe, expect, it } from 'vitest'
import type { AssistantEvent, Conversation, ReplyPart } from './assistant.logic'
import { ask, canAsk, canRetry, endsReply, kept, receive, replyPending, retry, stop, streamEnded } from './conversation.logic'

const reply = 'I can search the documents for you. Try "search for policy".'

// A part of a Reply that is text.
const said = (text: string): ReplyPart => ({ type: 'text', text })

const answered: Conversation = [{ question: 'hello', parts: [said(reply)], status: 'answered' }]

// The Events of a complete Reply.
const replyEvents: AssistantEvent[] = [
  { type: 'message.start', id: 'm1' },
  { type: 'text.delta', text: reply },
  { type: 'message.end' },
]

const receiveAll = (conversation: Conversation, events: AssistantEvent[]) => events.reduce(receive, conversation)

describe('asking a question', () => {
  it('adds the Question, with the assistant thinking about it', () => {
    expect(ask([], 'hello')).toEqual([{ question: 'hello', parts: [], status: 'waiting' }])
  })

  it('shows the Reply once it is complete', () => {
    expect(receiveAll(ask([], 'hello'), replyEvents)).toEqual(answered)
  })

  it('keeps the Question without spaces around it', () => {
    expect(ask([], '  hello ')).toEqual([{ question: 'hello', parts: [], status: 'waiting' }])
  })
})

describe('several questions', () => {
  it('keeps every Question and Reply in order', () => {
    const conversation = receiveAll(ask(answered, 'hi again'), replyEvents)

    expect(conversation).toEqual([
      { question: 'hello', parts: [said(reply)], status: 'answered' },
      { question: 'hi again', parts: [said(reply)], status: 'answered' },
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
    expect(canAsk([{ question: 'hello', parts: [], status: 'failed' }], 'hi again')).toBe(true)
  })
})

describe('the assistant fails', () => {
  it('fails the Turn on an error Event, keeping the Question', () => {
    const conversation = receive(ask([], 'hello'), { type: 'error', message: 'Overloaded' })

    expect(conversation).toEqual([{ question: 'hello', parts: [], status: 'failed' }])
  })

  it('nothing arrived: fails the Turn when the Events stop before the Reply begins', () => {
    expect(streamEnded(ask([], 'hello'))).toEqual([{ question: 'hello', parts: [], status: 'failed' }])
  })

  it('leaves a complete Reply alone when the Events stop', () => {
    expect(streamEnded(answered)).toEqual(answered)
  })

  it('Retry asks the same Question again, without a second copy of it', () => {
    const failed: Conversation = [{ question: 'hello', parts: [said('I can')], status: 'failed' }]

    expect(retry(failed)).toEqual([{ question: 'hello', parts: [], status: 'waiting' }])
  })
})

describe('streaming replies', () => {
  const replying = receiveAll(ask([], 'hello'), [
    { type: 'message.start', id: 'm1' },
    { type: 'text.delta', text: 'I can search ' },
  ])

  it('text streams in: shows the Reply so far as each piece arrives, still replying', () => {
    expect(replying).toEqual([{ question: 'hello', parts: [said('I can search ')], status: 'replying' }])
    expect(receive(replying, { type: 'text.delta', text: 'the documents for ' })).toEqual([
      { question: 'hello', parts: [said('I can search the documents for ')], status: 'replying' },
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

    expect(stopped).toEqual([{ question: 'hello', parts: [said('I can search ')], status: 'stopped' }])
    expect(replyPending(stopped)).toBe(false)
    expect(canAsk(stopped, 'hi again')).toBe(true)
    expect(canRetry(stopped)).toBe(false)
  })

  it('stopping before the Reply begins: marks the Turn stopped', () => {
    expect(stop(ask([], 'hello'))).toEqual([{ question: 'hello', parts: [], status: 'stopped' }])
  })

  it('stopping leaves a complete Reply alone, and the Events stopping after it change nothing', () => {
    expect(stop(answered)).toEqual(answered)
    expect(streamEnded(stop(replying))).toEqual(stop(replying))
  })

  it('the stream drops: keeps the partial Reply, marked interrupted, which Retry asks again', () => {
    const interrupted = streamEnded(replying)

    expect(interrupted).toEqual([{ question: 'hello', parts: [said('I can search ')], status: 'interrupted' }])
    expect(canRetry(interrupted)).toBe(true)
    expect(retry(interrupted)).toEqual([{ question: 'hello', parts: [], status: 'waiting' }])
  })

  it('an error Event after the Reply began: keeps the partial Reply, marked interrupted', () => {
    expect(receive(replying, { type: 'error', message: 'Overloaded' })).toEqual([
      { question: 'hello', parts: [said('I can search ')], status: 'interrupted' },
    ])
  })

  it('nothing arrived: Retry is offered for a failed Turn', () => {
    expect(canRetry(streamEnded(ask([], 'hello')))).toBe(true)
    expect(canRetry(answered)).toBe(false)
  })
})

describe('steps', () => {
  const searching: AssistantEvent = { type: 'step.start', id: 's1', title: 'Searching for "policy"' }
  const searched: AssistantEvent = {
    type: 'step.end',
    id: 's1',
    title: 'Searched for "policy" · 5 documents',
    detail: ['Annual Leave Policy', 'Remote Working Policy', 'Expenses Policy', 'Travel Guidelines', 'Data Protection Policy'],
  }
  const lookingItUp = receiveAll(ask([], 'research policy'), [{ type: 'message.start', id: 'm1' }, searching])

  it('a step appears while it runs, and turns into what it did, with what it found, when it is done', () => {
    expect(lookingItUp).toEqual([
      {
        question: 'research policy',
        parts: [{ type: 'step', id: 's1', title: 'Searching for "policy"', status: 'running' }],
        status: 'replying',
      },
    ])
    expect(receive(lookingItUp, searched)).toEqual([
      {
        question: 'research policy',
        parts: [
          {
            type: 'step',
            id: 's1',
            title: 'Searched for "policy" · 5 documents',
            detail: ['Annual Leave Policy', 'Remote Working Policy', 'Expenses Policy', 'Travel Guidelines', 'Data Protection Policy'],
            status: 'done',
          },
        ],
        status: 'replying',
      },
    ])
  })

  it('steps and text come in the order they happen: text after a step is a new part below it', () => {
    const conversation = receiveAll(ask([], 'research policy'), [
      { type: 'message.start', id: 'm1' },
      { type: 'text.delta', text: 'Let me ' },
      { type: 'text.delta', text: 'look.' },
      searching,
      searched,
      { type: 'step.start', id: 's2', title: 'Reading "Annual Leave Policy"' },
      { type: 'step.end', id: 's2', title: 'Read "Annual Leave Policy"' },
      { type: 'text.delta', text: 'I found ' },
      { type: 'text.delta', text: '5.' },
      { type: 'message.end' },
    ])

    expect(conversation[0].parts).toEqual([
      said('Let me look.'),
      {
        type: 'step',
        id: 's1',
        title: 'Searched for "policy" · 5 documents',
        detail: ['Annual Leave Policy', 'Remote Working Policy', 'Expenses Policy', 'Travel Guidelines', 'Data Protection Policy'],
        status: 'done',
      },
      { type: 'step', id: 's2', title: 'Read "Annual Leave Policy"', status: 'done' },
      said('I found 5.'),
    ])
    expect(conversation[0].status).toBe('answered')
  })

  it('a step fails: it is marked failed, and the Reply carries on', () => {
    const conversation = receiveAll(lookingItUp, [
      { type: 'step.end', id: 's1', title: 'Search for "policy" failed', failed: true },
      { type: 'text.delta', text: 'I could not look that up.' },
    ])

    expect(conversation[0].parts).toEqual([
      { type: 'step', id: 's1', title: 'Search for "policy" failed', status: 'failed' },
      { type: 'text', text: 'I could not look that up.' },
    ])
    expect(conversation[0].status).toBe('replying')
  })

  it('stopped mid-step: the step left running is unfinished, so it no longer runs', () => {
    expect(stop(lookingItUp)[0]).toEqual({
      question: 'research policy',
      parts: [{ type: 'step', id: 's1', title: 'Searching for "policy"', status: 'unfinished' }],
      status: 'stopped',
    })
  })

  it('the stream drops mid-step: the step left running is unfinished, and the Reply interrupted', () => {
    expect(streamEnded(lookingItUp)[0]).toEqual({
      question: 'research policy',
      parts: [{ type: 'step', id: 's1', title: 'Searching for "policy"', status: 'unfinished' }],
      status: 'interrupted',
    })
  })
})

describe('thinking', () => {
  const thinking = receiveAll(ask([], 'think first'), [
    { type: 'message.start', id: 'm1' },
    { type: 'thinking.delta', text: 'I should ' },
  ])

  it('thinking streams: a thinking part appears in the Reply, its text growing as it is written', () => {
    expect(receive(thinking, { type: 'thinking.delta', text: 'look first.' })).toEqual([
      { question: 'think first', parts: [{ type: 'thinking', text: 'I should look first.' }], status: 'replying' },
    ])
  })

  it('thinking anywhere in the timeline: thinking, a step, text, more thinking and more text, each in the order it came', () => {
    const conversation = receiveAll(thinking, [
      { type: 'thinking.delta', text: 'look first.' },
      { type: 'step.start', id: 's1', title: 'Searching for "policy"' },
      { type: 'step.end', id: 's1', title: 'Searched for "policy" · 5 documents' },
      { type: 'text.delta', text: 'I found 5.' },
      { type: 'thinking.delta', text: 'Which is ' },
      { type: 'thinking.delta', text: 'closest?' },
      { type: 'text.delta', text: 'Annual Leave.' },
      { type: 'message.end' },
    ])

    expect(conversation[0].parts).toEqual([
      { type: 'thinking', text: 'I should look first.' },
      { type: 'step', id: 's1', title: 'Searched for "policy" · 5 documents', status: 'done' },
      said('I found 5.'),
      { type: 'thinking', text: 'Which is closest?' },
      said('Annual Leave.'),
    ])
    expect(conversation[0].status).toBe('answered')
  })

  it('stopped while thinking: the Reply is stopped, and keeps the thinking that came', () => {
    expect(stop(thinking)).toEqual([
      { question: 'think first', parts: [{ type: 'thinking', text: 'I should ' }], status: 'stopped' },
    ])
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
        { question: 'hello', parts: [said(reply)] },
        { question: 'search for policy', parts: [said('I found 5 documents for "policy".')] },
      ]),
    ).toEqual([
      { question: 'hello', parts: [said(reply)], status: 'answered' },
      { question: 'search for policy', parts: [said('I found 5 documents for "policy".')], status: 'answered' },
    ])
  })

  it("reopening from History: shows each Reply's thinking, steps and text in the order they were kept, each step done", () => {
    expect(
      kept([
        {
          question: 'think first',
          parts: [
            { type: 'thinking', text: 'Let me look.' },
            {
              type: 'step',
              title: 'Searched for "policy" · 2 documents',
              detail: ['Annual Leave Policy', 'Expenses Policy'],
            },
            said('I found 2 documents.'),
          ],
        },
      ]),
    ).toEqual([
      {
        question: 'think first',
        parts: [
          { type: 'thinking', text: 'Let me look.' },
          {
            type: 'step',
            id: expect.any(String),
            title: 'Searched for "policy" · 2 documents',
            detail: ['Annual Leave Policy', 'Expenses Policy'],
            status: 'done',
          },
          said('I found 2 documents.'),
        ],
        status: 'answered',
      },
    ])
  })

  it('a failed step stays failed, with the same wording', () => {
    expect(
      kept([
        { question: 'research policy', parts: [{ type: 'step', title: 'Search for "policy" failed', failed: true }] },
      ]),
    ).toEqual([
      {
        question: 'research policy',
        parts: [{ type: 'step', id: expect.any(String), title: 'Search for "policy" failed', status: 'failed' }],
        status: 'answered',
      },
    ])
  })
})
