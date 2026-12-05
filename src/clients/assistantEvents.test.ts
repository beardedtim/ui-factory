import { describe, expect, it } from 'vitest'
import type { AssistantEvent } from '../core/assistant'
import { eventStream } from '../assistant/serverSentEvents.logic'
import { readAssistantEvents } from './assistantEvents'

// A response body that arrives in these pieces of text.
const body = (...chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
      controller.close()
    },
  })

const all = async (stream: AsyncIterable<AssistantEvent>) => {
  const received: AssistantEvent[] = []
  for await (const event of stream) received.push(event)
  return received
}

describe('reading the Events of the Assistant API', () => {
  it('reads every Event the server writes with the shared event format, as it was sent', async () => {
    const sent: AssistantEvent[] = [
      { type: 'conversation.start', id: 'c1', title: 'search for report' },
      { type: 'message.start', id: 'm1' },
      { type: 'thinking.delta', text: 'I should look ' },
      { type: 'step.start', id: 's1', title: 'Searching for "report"' },
      { type: 'step.end', id: 's1', title: 'Searched for "report" · 1 document', detail: ['Annual Report 2025'] },
      { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'report', results: [] },
      { type: 'workspace.proposal', id: 'w1', widget: 'search', query: 'policy', results: [] },
      { type: 'text.delta', text: 'Hello, "you".\nTwo lines.' },
      { type: 'error', message: 'Engine failed' },
      { type: 'message.end' },
    ]

    expect(await all(readAssistantEvents(eventStream(sent)))).toEqual(sent)
  })

  it('reads Workspace Events, with the whole state of their widget', async () => {
    const received = await all(
      readAssistantEvents(
        body('event: workspace.update\ndata: {"id":"w1","version":1,"widget":"search","query":"zzzz","results":[]}\n\n'),
      ),
    )

    expect(received).toEqual([
      { type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'zzzz', results: [] },
    ])
  })

  it("reads the assistant's Proposals, with the whole state of their widget", async () => {
    const received = await all(
      readAssistantEvents(
        body('event: workspace.proposal\ndata: {"id":"w1","widget":"search","query":"report","results":[]}\n\n'),
      ),
    )

    expect(received).toEqual([{ type: 'workspace.proposal', id: 'w1', widget: 'search', query: 'report', results: [] }])
  })

  it('reads the steps the assistant takes: their start, and their end, with what they found or that they failed', async () => {
    const received = await all(
      readAssistantEvents(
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
    const received = await all(readAssistantEvents(body('event: thinking.delta\ndata: {"text":"I should look "}\n\n')))

    expect(received).toEqual([{ type: 'thinking.delta', text: 'I should look ' }])
  })

  it('ignores Event types it does not know, and comments', async () => {
    const received = await all(
      readAssistantEvents(
        body(
          ': keep-alive\n\n',
          'event: some.future.event\ndata: {"anything":true}\n\n',
          'event: message.end\ndata: {}\n\n',
        ),
      ),
    )

    expect(received).toEqual([{ type: 'message.end' }])
  })
})
