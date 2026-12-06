import { describe, expect, it } from 'vitest'
import type { AssistantEvent, ReplyPart } from './assistant.logic'
import { fromKept, kept, timeline } from './timeline.logic'

const text = (t: string): AssistantEvent => ({ type: 'text.delta', text: t })
const thinking = (t: string): AssistantEvent => ({ type: 'thinking.delta', text: t })
const searching: AssistantEvent = { type: 'step.start', id: 's1', title: 'Searching for "policy"' }
const searched: AssistantEvent = {
  type: 'step.end',
  id: 's1',
  title: 'Searched for "policy" · 2 documents',
  detail: ['Annual Leave Policy', 'Expenses Policy'],
}
const done: ReplyPart = { type: 'step', id: 's1', title: 'Searched for "policy" · 2 documents', detail: ['Annual Leave Policy', 'Expenses Policy'], status: 'done' }

const folded = (events: AssistantEvent[]) => events.reduce(timeline, [])

describe('timeline', () => {
  it.each<[string, AssistantEvent[], ReplyPart[]]>([
    ['text runs into one part', [text('Let me '), text('look.')], [{ type: 'text', text: 'Let me look.' }]],
    ['Thinking runs into one part', [thinking('Hmm, '), thinking('policy.')], [{ type: 'thinking', text: 'Hmm, policy.' }]],
    [
      'text after Thinking is a new part below it',
      [thinking('Hmm.'), text('Here.')],
      [{ type: 'thinking', text: 'Hmm.' }, { type: 'text', text: 'Here.' }],
    ],
    ['a Step runs once it starts', [searching], [{ type: 'step', id: 's1', title: 'Searching for "policy"', status: 'running' }]],
    ['a Step is worded as it ends, where it started', [searching, text('Found.'), searched], [done, { type: 'text', text: 'Found.' }]],
    [
      'a failed Step is failed',
      [searching, { type: 'step.end', id: 's1', title: 'Search for "policy" failed', failed: true }],
      [{ type: 'step', id: 's1', title: 'Search for "policy" failed', status: 'failed' }],
    ],
    ['a Step that ends without starting is added where it ends', [text('Look.'), searched], [{ type: 'text', text: 'Look.' }, done]],
    [
      'text after a Step is a new part, not more of the text before it',
      [text('Let me look.'), searching, searched, text('Found 2.')],
      [{ type: 'text', text: 'Let me look.' }, done, { type: 'text', text: 'Found 2.' }],
    ],
    ['other Events change nothing', [{ type: 'message.start', id: 'm1' }, { type: 'message.end' }], []],
  ])('%s', (_, events, parts) => {
    expect(folded(events)).toEqual(parts)
  })
})

describe('kept', () => {
  it('keeps each Step without its id or status, failed only if it failed, and one still running as it began', () => {
    expect(
      kept([
        done,
        { type: 'step', id: 's2', title: 'Search for "x" failed', status: 'failed' },
        { type: 'step', id: 's3', title: 'Reading "Brand Guidelines"', status: 'running' },
        { type: 'text', text: 'Done.' },
      ]),
    ).toEqual([
      { type: 'step', title: 'Searched for "policy" · 2 documents', detail: ['Annual Leave Policy', 'Expenses Policy'] },
      { type: 'step', title: 'Search for "x" failed', failed: true },
      { type: 'step', title: 'Reading "Brand Guidelines"' },
      { type: 'text', text: 'Done.' },
    ])
  })

  it('a reopened Reply shows as the live one did once it ended: the round trip keeps every part', () => {
    const live = folded([
      thinking('Let me look.'),
      searching,
      searched,
      text('I found 2.'),
      { type: 'step.end', id: 's2', title: 'Search for "x" failed', failed: true },
      thinking('More.'),
    ])

    expect(fromKept(kept(live))).toEqual(
      live.map((part) => (part.type === 'step' ? { ...part, id: expect.any(String) } : part)),
    )
  })
})
