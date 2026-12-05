import type { AssistantEvent } from '../core/assistant'

// The Assistant API's wire format (see .docs/adr/0001-assistant-api.md): Server-Sent Events, each named after its
// Event's type, with the rest of the Event as JSON data.

const knownTypes: ReadonlySet<string> = new Set<AssistantEvent['type']>([
  'conversation.start',
  'message.start',
  'text.delta',
  'thinking.delta',
  'step.start',
  'step.end',
  'message.end',
  'error',
  'workspace.update',
  'workspace.proposal',
])

// A response body that sends these Events, one server-sent event each, as they come. It takes each Event only once the
// one before is read, so the Events are made as they are sent; if they throw, the body breaks there, after the Events
// before; if the reader cancels the body, no more Events are taken.
export function eventStream(
  events: Iterable<AssistantEvent> | AsyncIterable<AssistantEvent>,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const iterator = (async function* () {
    yield* events
  })()
  return new ReadableStream(
    {
      async pull(controller) {
        const next = await iterator.next()
        if (next.done) return controller.close()
        const { type, ...data } = next.value
        controller.enqueue(encoder.encode(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`))
      },
      cancel() {
        void iterator.return(undefined)
      },
    },
    { highWaterMark: 0 },
  )
}

// The Events in a response body, as they arrive. Event types it does not know are skipped, so the API can add new ones.
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncIterable<AssistantEvent> {
  // Read by hand: not every browser can iterate a stream with for await.
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffered = ''
  try {
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      const text = buffered + decoder.decode(read.value, { stream: true })
      // A CR at the end may be the first half of a CRLF, so it waits for the next piece.
      const heldBack = text.endsWith('\r') ? '\r' : ''
      const blocks = text.slice(0, text.length - heldBack.length).replace(/\r\n?/g, '\n').split('\n\n')
      buffered = (blocks.pop() ?? '') + heldBack
      for (const block of blocks) {
        const event = parseEvent(block)
        if (event) yield event
      }
    }
  } finally {
    // Closes the response if the reader stops before it ends.
    await reader.cancel()
  }
}

// One server-sent event as an Event, or nothing if it is a comment or of a type we do not know.
function parseEvent(block: string): AssistantEvent | undefined {
  const fields = block.split('\n').map((line) => /^([^:]*): ?(.*)$/.exec(line) ?? [])
  const type = fields.find(([, name]) => name === 'event')?.[2]
  const data = fields.filter(([, name]) => name === 'data').map(([, , value]) => value)
  if (!type || !knownTypes.has(type)) return undefined
  return { ...JSON.parse(data.join('\n') || '{}'), type } as AssistantEvent
}
