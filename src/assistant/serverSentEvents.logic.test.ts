import { describe, expect, it } from 'vitest'
import { eventStream, readEvents } from './serverSentEvents.logic'

type Greeting = { type: 'hello'; name: string } | { type: 'bye' }
const greetings = ['hello', 'bye'] as const

const events: Greeting[] = [{ type: 'hello', name: 'Ada, "you".\nTwo lines.' }, { type: 'bye' }]

// A response body that arrives in these pieces of text.
const body = (...chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
      controller.close()
    },
  })

const text = (stream: ReadableStream<Uint8Array>) => new Response(stream).text()

const all = async <E,>(stream: AsyncIterable<E>) => {
  const received: E[] = []
  for await (const event of stream) received.push(event)
  return received
}

describe('eventStream', () => {
  it('writes each event as a server-sent event named after its type, with its data as JSON', async () => {
    expect(await text(eventStream(events))).toBe(
      'event: hello\ndata: {"name":"Ada, \\"you\\".\\nTwo lines."}\n\n' + 'event: bye\ndata: {}\n\n',
    )
  })

  it('makes each event only once the one before is read, and breaks where they throw', async () => {
    async function* throwsAfterOne() {
      yield { type: 'hello', name: 'Ada' } as Greeting
      throw new Error('engine failed')
    }
    const reader = eventStream(throwsAfterOne()).getReader()

    expect(new TextDecoder().decode((await reader.read()).value)).toBe('event: hello\ndata: {"name":"Ada"}\n\n')
    await expect(reader.read()).rejects.toThrow('engine failed')
  })
})

describe('readEvents', () => {
  it('reads back the events that eventStream writes', async () => {
    expect(await all(readEvents<Greeting>(eventStream(events), greetings))).toEqual(events)
  })

  it('reads events split across pieces of the response', async () => {
    const received = await all(
      readEvents<Greeting>(body('event: hel', 'lo\ndata: {"name":', '"Ada"}\n', '\nevent: bye\ndata: {}\n\n'), greetings),
    )

    expect(received).toEqual([{ type: 'hello', name: 'Ada' }, { type: 'bye' }])
  })

  it('reads events whose lines end in CRLF', async () => {
    expect(await all(readEvents<Greeting>(body('event: bye\r\ndata: {}\r\n\r\n'), greetings))).toEqual([{ type: 'bye' }])
  })

  it('reads events whose CRLF line ends are split across pieces', async () => {
    const received = await all(readEvents<Greeting>(body('event: hello\r', '\ndata: {"name":"Hi"}\r\n\r', '\n'), greetings))

    expect(received).toEqual([{ type: 'hello', name: 'Hi' }])
  })

  it('skips events of types it is not given, and comments', async () => {
    const received = await all(
      readEvents<Greeting>(
        body(': keep-alive\n\n', 'event: some.future.event\ndata: {"anything":true}\n\n', 'event: bye\ndata: {}\n\n'),
        greetings,
      ),
    )

    expect(received).toEqual([{ type: 'bye' }])
  })

  it('stops reading the response once no more events are wanted', async () => {
    let cancelled = false
    const openBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('event: bye\ndata: {}\n\n'))
      },
      cancel: () => void (cancelled = true),
    })

    const read = readEvents<Greeting>(openBody, greetings)[Symbol.asyncIterator]()
    await read.next()

    await read.return?.()

    expect(cancelled).toBe(true)
  })
})
