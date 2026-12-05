// A stand-in for Together's OpenAI-compatible chat completions API on localhost, for the verification scripts: it
// never calls Together, and spends nothing. Point the app at it with TOGETHER_URL=http://localhost:<port>/v1.
//
// It answers by the Question, as a model would, streaming Server-Sent Events:
// - "...haiku...": reasoning (as `reasoning_content`), then a haiku.
// - "...travel policy...": calls search_documents("travel"), then, given the result, names what it found.
// - "show me the reports": calls show_search("report"), then says so.
// - "...newest...": names the newest report from the earlier search's result, which it must have been given.
// - "...500 words...": writes slowly until the request is cancelled.
// - "...break...": writes a little, then breaks the connection.
// - with max_tokens under 100: writes a little, then stops at the cap (finish_reason "length").
// - for the model "not-a-model": refuses with 404, quoting the key it was sent, as a careless API might.
import { createServer } from 'node:http'

const event = (delta, finish_reason = null) =>
  `data: ${JSON.stringify({ id: 'fake', object: 'chat.completion.chunk', model: 'fake', choices: [{ index: 0, delta, finish_reason }] })}\n\n`
const toolCall = (name, query) =>
  event({ tool_calls: [{ index: 0, id: `call_${name}`, type: 'function', function: { name, arguments: JSON.stringify({ query }) } }] })
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function fakeTogether(port) {
  // Every request it was sent: its authorization, model, cap and messages; and whether it was cancelled.
  const requests = []
  const server = createServer((incoming, outgoing) => {
    let body = ''
    incoming.on('data', (chunk) => (body += chunk))
    incoming.on('end', async () => {
      const asked = JSON.parse(body)
      const request = { authorization: incoming.headers.authorization ?? null, ...asked, cancelled: false }
      requests.push(request)
      outgoing.on('close', () => (request.cancelled = !outgoing.writableFinished))
      if (asked.model === 'not-a-model') {
        outgoing.writeHead(404, { 'content-type': 'application/json' })
        const key = (incoming.headers.authorization ?? '').replace('Bearer ', '')
        return outgoing.end(JSON.stringify({ error: { message: `Unable to access model not-a-model with key ${key}`, type: 'invalid_request_error' } }))
      }
      outgoing.writeHead(200, { 'content-type': 'text/event-stream' })
      const write = async (...events) => {
        for (const piece of events) {
          if (outgoing.destroyed) return
          outgoing.write(piece)
          await pause(120)
        }
      }
      const question = asked.messages.findLast((m) => m.role === 'user').content
      const toolResult = asked.messages.at(-1).role === 'tool' ? asked.messages.at(-1).content : undefined
      if (asked.max_tokens < 100) {
        await write(event({ content: 'Filing is the quiet ' }), event({ content: 'art of' }), event({}, 'length'))
      } else if (/haiku/.test(question)) {
        await write(
          event({ role: 'assistant', reasoning_content: 'A haiku: five, seven, five syllables. ' }),
          event({ reasoning_content: 'Documents: pages, folders, ink. ' }),
          event({ reasoning_content: 'Something quiet and filed away.' }),
          event({ content: 'Pages rest in folders, ' }),
          event({ content: 'ink keeps what the hands forgot, ' }),
          event({ content: 'the archive breathes slow.' }),
          event({}, 'stop'),
        )
      } else if (/travel policy/.test(question)) {
        await write(
          ...(toolResult
            ? [event({ content: `The Travel Guidelines say to book trains and hotels in line with the travel policy.` })]
            : [toolCall('search_documents', 'travel')]),
          event({}, toolResult ? 'stop' : 'tool_calls'),
        )
      } else if (/show me the reports/.test(question)) {
        await write(
          ...(toolResult ? [event({ content: 'The Workspace now shows the reports.' })] : [toolCall('show_search', 'report')]),
          event({}, toolResult ? 'stop' : 'tool_calls'),
        )
      } else if (/newest/.test(question)) {
        const earlier = asked.messages.some((m) => m.role === 'tool' && m.content.includes('Annual Report 2025'))
        await write(
          event({ content: earlier ? 'The newest is the Annual Report 2025.' : 'I was not given the earlier search.' }),
          event({}, 'stop'),
        )
      } else if (/500 words/.test(question)) {
        await write(event({ content: 'Filing is ' }))
        while (!outgoing.destroyed) await write(event({ content: 'more filing, ' }))
        return
      } else if (/break/.test(question)) {
        await write(event({ content: 'Pages ' }), event({ content: 'rest in ' }))
        return outgoing.destroy()
      } else {
        await write(event({ content: 'Hello from the fake Together.' }), event({}, 'stop'))
      }
      outgoing.end('data: [DONE]\n\n')
    })
  })
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${port}/v1`, requests, stop: () => (server.closeAllConnections(), server.close()) }
}
