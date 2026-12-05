import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { onTestFinished } from 'vitest'
import type { ModelSaid } from '../server/askModel'
import type { ModelScript } from '../server/askModel.contract'

// A request as the fake was sent it: its path, its authorization, and its body.
export type ChatRequest = {
  path: string
  authorization?: string
  model: string
  stream: boolean
  max_tokens?: number
  messages: { role: string; content: string; tool_calls?: unknown[]; tool_call_id?: string }[]
  tools?: { type: string; function: { name: string } }[]
}

// How the fake answers one request.
export type Answer = (response: ServerResponse, request: IncomingMessage, body: ChatRequest) => void

// A stand-in for an API that speaks the OpenAI chat format, such as Ollama's under `/v1`, or Together's, on a free
// port, stopped when the test finishes: it answers the first `POST <url>/chat/completions` with the first answer, the
// second with the second, and so on, the last answering every request after it, and keeps every request it was sent.
// Its `url` is the address the API is under.
export async function fakeOpenAiChat(...answers: Answer[]) {
  const requests: ChatRequest[] = []
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      const sent = { ...JSON.parse(body), path: request.url, authorization: request.headers.authorization }
      requests.push(sent)
      answers[Math.min(requests.length, answers.length) - 1](response, request, sent)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const stop = () => {
    server.closeAllConnections()
    server.close()
  }
  onTestFinished(stop)
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, requests, stop }
}

// One event of a streamed chat completion: more of the model's answer, its reasoning, or a piece of a tool call, and
// why it finished, if it did.
export const chunk = (delta: Record<string, unknown>, finish_reason: string | null = null) =>
  `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'test-model', choices: [{ index: 0, delta, finish_reason }] })}\n\n`

// A tool call, in two pieces, as it streams.
export const toolCall = (id: string, name: string, args: Record<string, unknown>, index = 0) => {
  const json = JSON.stringify(args)
  return [
    chunk({ tool_calls: [{ index, id, type: 'function', function: { name, arguments: json.slice(0, 5) } }] }),
    chunk({ tool_calls: [{ index, function: { arguments: json.slice(5) } }] }),
  ]
}

// Why the model finished.
export const finished = (reason: string) => chunk({}, reason)

// The end of the stream.
export const done = 'data: [DONE]\n\n'

// Streaming these events, then the end of the stream.
export const streaming =
  (...events: string[]) =>
  (response: ServerResponse) => {
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const event of events) response.write(event)
    response.end(done)
  }

// Beginning to stream these events, then keeping the request open, as a model writing a long answer does. Resolves
// `cancelled` with whether the request was cancelled, once it closes.
export function answering(...events: string[]) {
  let closed: (cancelled: boolean) => void = () => {}
  const cancelled = new Promise<boolean>((resolve) => (closed = resolve))
  const answer: Answer = (response, request) => {
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    response.flushHeaders()
    for (const event of events) response.write(event)
    response.on('close', () => closed(request.destroyed))
  }
  return { answer, cancelled }
}

// Streaming these events, then breaking the connection.
export const breaking =
  (...events: string[]): Answer =>
  (response) => {
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    response.write(events.join(''), () => setTimeout(() => response.destroy(), 50))
  }

// Refusing with this status and error message, as Ollama does for a model that is not pulled, or Together for a bad
// key.
export const refusing =
  (status: number, message: string): Answer =>
  (response) => {
    response.writeHead(status, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ error: { message, type: 'invalid_request_error' } }))
  }

// Answering as the script of the contract of asking a model says, in the OpenAI chat format.
export function scripted(script: ModelScript): Answer {
  if ('refuses' in script) return refusing(404, script.refuses)
  const calls = script.says.filter(({ type }) => type === 'tool call')
  const events = script.says.flatMap((said) => streamed(said, calls.indexOf(said)))
  switch (script.then ?? 'ends') {
    case 'ends':
      return streaming(...events, finished(calls.length > 0 ? 'tool_calls' : 'stop'))
    case 'breaks':
      return breaking(...events)
    case 'waits':
      return answering(...events).answer
  }
}

// What the model says, as it streams: thinking as reasoning, text as content, and a tool call in pieces, at its index
// among the answer's tool calls.
function streamed(said: ModelSaid, index: number): string[] {
  switch (said.type) {
    case 'thinking':
      return [chunk({ reasoning: said.text })]
    case 'text':
      return [chunk({ content: said.text })]
    case 'tool call':
      return toolCall(said.id, said.name, said.arguments, index)
  }
}
