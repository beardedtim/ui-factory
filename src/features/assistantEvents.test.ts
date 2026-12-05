import { describe, expect, it } from 'vitest'
import type { AssistantEvent } from '../core/assistant'
import { eventStream, readEvents } from './assistantEvents'

const events: AssistantEvent[] = [
  { type: 'message.start', id: 'm1' },
  { type: 'text.delta', text: 'Hello, "you".\nTwo lines.' },
  { type: 'message.end' },
]

// A response body that arrives in these pieces of text.
const body = (...chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
      controller.close()
    },
  })

const text = (stream: ReadableStream<Uint8Array>) => new Response(stream).text()

const all = async (stream: AsyncIterable<AssistantEvent>) => {
  const received: AssistantEvent[] = []
  for await (const event of stream) received.push(event)
  return received
}

describe('eventStream', () => {
  it('writes each Event as a server-sent event named after its type, with its data as JSON', async () => {
    expect(await text(eventStream(events.slice(0, 2)))).toBe(
      'event: message.start\ndata: {"id":"m1"}\n\n' +
        'event: text.delta\ndata: {"text":"Hello, \\"you\\".\\nTwo lines."}\n\n',
    )
  })
})

describe('readEvents', () => {
  it('reads back the Events that eventStream writes', async () => {
    expect(await all(readEvents(eventStream(events)))).toEqual(events)
  })

  it('reads Events split across pieces of the response', async () => {
    const received = await all(
      readEvents(body('event: message.st', 'art\ndata: {"id":', '"m1"}\n', '\nevent: message.end\ndata: {}\n\n')),
    )

    expect(received).toEqual([{ type: 'message.start', id: 'm1' }, { type: 'message.end' }])
  })

  it('reads Events whose lines end in CRLF', async () => {
    expect(await all(readEvents(body('event: message.end\r\ndata: {}\r\n\r\n')))).toEqual([{ type: 'message.end' }])
  })

  it('reads Events whose CRLF line ends are split across pieces', async () => {
    const received = await all(readEvents(body('event: text.delta\r', '\ndata: {"text":"Hi"}\r\n\r', '\n')))

    expect(received).toEqual([{ type: 'text.delta', text: 'Hi' }])
  })

  it('reads Workspace Events, with the whole state of their widget', async () => {
    const received = await all(
      readEvents(
        body('event: workspace.update\ndata: {"id":"w1","version":1,"widget":"search","query":"zzzz","results":[]}\n\n'),
      ),
    )

    expect(received).toEqual([
      { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'zzzz', results: [] },
    ])
  })

  it("reads the assistant's Proposals, with the whole state of their widget", async () => {
    const received = await all(
      readEvents(body('event: workspace.proposal\ndata: {"id":"w1","widget":"search","query":"report","results":[]}\n\n')),
    )

    expect(received).toEqual([{ type: 'workspace.proposal', id: 'w1', widget: 'search', query: 'report', results: [] }])
  })

  it('reads the steps the assistant takes: their start, and their end, with what they found or that they failed', async () => {
    const received = await all(
      readEvents(
        body(
          'event: step.start\ndata: {"id":"s1","title":"Searching for \\"policy\\""}\n\n',
          'event: step.end\ndata: {"id":"s1","title":"Searched for \\"policy\\" · 1 document","detail":["Expenses Policy"]}\n\n',
          'event: step.end\ndata: {"id":"s2","title":"Search for \\"x\\" failed","failed":true}\n\n',
        ),
      ),
    )

    expect(received).toEqual([
      { type: 'step.start', id: 's1', title: 'Searching for "policy"' },
      { type: 'step.end', id: 's1', title: 'Searched for "policy" · 1 document', detail: ['Expenses Policy'] },
      { type: 'step.end', id: 's2', title: 'Search for "x" failed', failed: true },
    ])
  })

  it("reads the assistant's thinking, as it is written", async () => {
    const received = await all(readEvents(body('event: thinking.delta\ndata: {"text":"I should look "}\n\n')))

    expect(received).toEqual([{ type: 'thinking.delta', text: 'I should look ' }])
  })

  it('ignores Event types it does not know, and comments', async () => {
    const received = await all(
      readEvents(
        body(
          ': keep-alive\n\n',
          'event: some.future.event\ndata: {"anything":true}\n\n',
          'event: message.end\ndata: {}\n\n',
        ),
      ),
    )

    expect(received).toEqual([{ type: 'message.end' }])
  })

  it('stops reading the response once no more Events are wanted', async () => {
    let cancelled = false
    const openBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('event: message.end\ndata: {}\n\n'))
      },
      cancel: () => void (cancelled = true),
    })

    const events = readEvents(openBody)[Symbol.asyncIterator]()
    await events.next()

    await events.return?.()

    expect(cancelled).toBe(true)
  })
})
