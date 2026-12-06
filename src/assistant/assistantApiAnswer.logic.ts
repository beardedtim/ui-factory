import { NotFound, Outdated, Refused, type AssistantApi, type AssistantEvent, type Workspace, type WorkspaceEdit } from './assistant.logic'
import { eventStream } from './serverSentEvents.logic'
import type { DevSwitches } from '../shell/devSwitches.logic'

// What answering the Assistant API over HTTP is given: where it is, its base URL's path, and the Dev switches of the
// request being answered.
export type AnswerNeeds = { base: string; switches: () => DevSwitches }

// The Assistant API's answer to each HTTP request of it (.docs/adr/0001-assistant-api.md), the other end of
// assistantApiClient.edge.ts: it reads the request, asks `api`, and says what came of it as HTTP does. Refused is a
// `400`, NotFound a `404`, Outdated a `409`, any other failure a `500` naming its cause. Every request fails while the
// Dev switch `assistant.fails` is on:
// - `POST <base>/questions` with `{ "question": string, "conversation"?: id, "workspace"?: snapshot }`: the Reply's
//   Events, as a stream, once the first is ready, so a Question that fails before its Reply begins fails the request;
// - `PUT <base>/workspaces/<id>` with the user's Edit: the Workspace's whole state;
// - `GET <base>/conversations`: the Conversations, newest first;
// - `GET <base>/conversations/<id>`: the Conversation, its Workspace `null` while it has none;
// - `PATCH <base>/conversations/<id>` with `{ "title": string }`: the Conversation as History lists it;
// - `DELETE <base>/conversations/<id>`: `204`.
export const assistantApiAnswer =
  (api: AssistantApi, { base, switches }: AnswerNeeds) =>
  async (request: Request): Promise<Response> => {
    if (switches()['assistant.fails']) return failed(new Error('the Dev switch assistant.fails is on'))
    try {
      return await answer(api, request, new URL(request.url).pathname.slice(base.length))
    } catch (error) {
      return failed(error, request.signal)
    }
  }

async function answer(api: AssistantApi, request: Request, path: string): Promise<Response> {
  const [collection, id, ...more] = path.split('/').filter(Boolean).map(decodeURIComponent)
  const route = `${request.method} ${collection}${id === undefined ? '' : '/:id'}${more.length ? '/…' : ''}`
  switch (route) {
    case 'POST questions':
      return question(api, request)
    case 'PUT workspaces/:id':
      return Response.json(await api.editWorkspace(id!, (await body(request)) as WorkspaceEdit))
    case 'GET conversations':
      return Response.json(await api.listConversations())
    case 'GET conversations/:id': {
      const conversation = await api.getConversation(id!)
      if (!conversation) throw new NotFound('No such Conversation')
      return Response.json({ ...conversation, workspace: conversation.workspace ?? null })
    }
    case 'PATCH conversations/:id': {
      const { title } = await body(request)
      return Response.json(await api.renameConversation(id!, typeof title === 'string' ? title : ''))
    }
    case 'DELETE conversations/:id':
      await api.deleteConversation(id!)
      return new Response(null, { status: 204 })
    default:
      throw new NotFound(`The Assistant API does not answer ${request.method} ${path}`)
  }
}

// The Reply to the Question the request asks, as a stream of Events, once its first Event is ready. The user stopping
// the request stops the Reply. (The request, not only its signal, is held while the Reply is sent: a request's signal
// stops following the user's once nothing holds the request.)
async function question(api: AssistantApi, request: Request): Promise<Response> {
  const { question, conversation, workspace } = await body(request)
  if (typeof question !== 'string') throw new Refused('Ask a question')
  const asked = api.ask(question, workspace as Workspace, conversation as string | undefined, request.signal)
  const events = asked[Symbol.asyncIterator]()
  const first = await events.next()
  async function* reply(): AsyncGenerator<AssistantEvent> {
    if (first.done) return
    yield first.value
    try {
      for (let next = await events.next(); !next.done; next = await events.next()) yield next.value
    } catch (error) {
      if (!request.signal.aborted) console.error(`Assistant broke mid-Reply: ${cause(error)}`)
      throw error
    } finally {
      await events.return?.()
    }
  }
  return new Response(eventStream(reply()), {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
  })
}

// The request's JSON body, or nothing if it has none.
const body = (request: Request): Promise<Record<string, unknown>> =>
  request.json().catch(() => ({}))

// What the Assistant API answers when it failed: what HTTP calls the failure, and its cause. The server log names the
// cause of a `500` too, unless the user stopped the request.
function failed(error: unknown, stopped?: AbortSignal): Response {
  if (error instanceof Refused) return new Response(error.message, { status: 400 })
  if (error instanceof NotFound) return new Response(error.message, { status: 404 })
  if (error instanceof Outdated) return new Response(error.message, { status: 409 })
  const message = `Assistant failed: ${cause(error)}`
  if (stopped && !stopped.aborted) console.error(message)
  return new Response(message, { status: 500 })
}

const cause = (error: unknown) => (error instanceof Error ? error.message : String(error))
