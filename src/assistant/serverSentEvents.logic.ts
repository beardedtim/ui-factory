// The server-sent event format both ends of an event stream share, such as the Assistant API's (see
// .docs/adr/0001-assistant-api.md): each event is named after its type, with the rest of it as JSON data.

type SentEvent = { type: string }

// A response body that sends these events, one server-sent event each, as they come. It takes each event only once the
// one before is read, so the events are made as they are sent; if they throw, the body breaks there, after the events
// before; if the reader cancels the body, no more events are taken.
export function eventStream(events: Iterable<SentEvent> | AsyncIterable<SentEvent>): ReadableStream<Uint8Array> {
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

// The events of these types in a response body, as they arrive. Events of other types are skipped, so the sender can
// add new ones.
export async function* readEvents<E extends SentEvent>(
  body: ReadableStream<Uint8Array>,
  types: readonly E['type'][],
): AsyncIterable<E> {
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
        const event = parseEvent<E>(block, types)
        if (event) yield event
      }
    }
  } finally {
    // Closes the response if the reader stops before it ends.
    await reader.cancel()
  }
}

// One server-sent event, or nothing if it is a comment or of a type not asked for.
function parseEvent<E extends SentEvent>(block: string, types: readonly E['type'][]): E | undefined {
  const fields = block.split('\n').map((line) => /^([^:]*): ?(.*)$/.exec(line) ?? [])
  const type = fields.find(([, name]) => name === 'event')?.[2]
  const data = fields.filter(([, name]) => name === 'data').map(([, , value]) => value)
  if (!type || !types.includes(type)) return undefined
  return { ...JSON.parse(data.join('\n') || '{}'), type }
}
