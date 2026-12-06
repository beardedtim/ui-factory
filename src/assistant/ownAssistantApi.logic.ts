import type {
  AssistantEvent,
  ConversationEntry,
  KeptPart,
  KeptTurn,
  OpenWorkspace,
  Widget,
  WorkspaceProposal,
  WorkspaceUpdate,
} from './assistant.logic'
import type { Document } from '../search/search.logic'
import { eventStream } from './serverSentEvents.logic'
import { devPaces, type DevSwitches, type Paces } from '../shell/devSwitches.logic'
import { replyTools, type Engine, type EngineEvent, type WorkspaceSnapshot } from './engine.logic'
import type { ModelMessage } from './askModel.logic'
import type { ModelTurn } from './modelInput.logic'
import type { FindDocuments } from '../search/findDocuments.logic'
import { documentsFor, searchAnswer } from '../search/searchAnswer.logic'

// A Conversation as the app's Assistant API keeps it: its answered Turns, each with the model's own messages for it if
// an Engine gave them (never sent to the UI), and the id of its Workspace once the assistant opened a Widget there.
type KeptConversation = ConversationEntry & { turns: ModelTurn[]; workspaceId?: string }

// Where the app's Assistant API keeps what it made: each Conversation, by its id, oldest first, and each Workspace, by
// its id, with the Widget it shows. The assistant's searches and the user's edits both change a Workspace, and bump its
// version.
export type ConversationStore = {
  conversations: Map<string, KeptConversation>
  workspaces: Map<string, OpenWorkspace>
}

// A Conversation store in memory only, so a restart forgets it.
export const inMemoryStore = (): ConversationStore => ({ conversations: new Map(), workspaces: new Map() })

// What the app's own Assistant API is given by the app: the Engine that writes its Replies, how to find documents, the
// Dev switches of the request being answered, how slow the slow search switch makes it (by default 2 seconds per
// search), and where it keeps Conversations.
export type AssistantApiNeeds = {
  engine: Engine
  find: FindDocuments
  switches: () => DevSwitches
  paces?: Paces
  store: ConversationStore
}

// The app's own Assistant API: its HTTP answer, a Response, to each request of the Assistant API
// (.docs/adr/0001-assistant-api.md), as the app's routes pass them on. Not the `AssistantApi` of
// assistant.logic.ts, which is what its client offers the Sessions on the other side of HTTP.
export type OwnAssistantApi = ReturnType<typeof ownAssistantApi>

export const ownAssistantApi = (needs: AssistantApiNeeds) => ({
  ask: (request: Request) => question(request, needs),
  listConversations: () => conversationList(needs),
  getConversation: (conversationId: string) => conversation(conversationId, needs),
  renameConversation: (request: Request, conversationId: string) => rename(request, conversationId, needs),
  deleteConversation: (conversationId: string) => deletion(conversationId, needs),
  editWorkspace: (request: Request, workspaceId: string) => workspaceEdit(request, workspaceId, needs),
})

// A search for documents, with the Dev switches of this request: the documents found for the Query. It throws if the
// search failed.
type Find = (query: string) => Promise<Document[]>

// What one request uses of what the Assistant API was given: the Dev switches as they are for it, their paces, a search
// with them, and the store.
type RequestNeeds = { switches: DevSwitches; paces: Paces; find: Find; store: ConversationStore }

const forRequest = ({ find, switches, paces = devPaces({}), store }: AssistantApiNeeds): RequestNeeds => {
  const now = switches()
  return { switches: now, paces, find: (query) => documentsFor(query, { find, switches: now }), store }
}

// How long a Conversation's title may be: its first Question, cut to about this many characters.
const titleLength = 40

// What the Assistant API answers to any request while the Dev switch `assistant.fails` is on.
const assistantFailed = () => new Response('Assistant failed: the Dev switch assistant.fails is on', { status: 500 })

// The Assistant API's answer to `POST <Assistant API>/questions` with
// `{ "question": string, "conversation"?: id, "workspace"?: snapshot }`: a stream of the Reply's Events. A Question
// without a Conversation makes a new one, which the stream announces first; one in a Conversation it never made is
// refused. The Engine writes the Reply, from the Question, the Conversation's Turns before it and the Workspace
// snapshot, with the tools the API gives it for the Reply. Each Question whose Reply is sent whole is kept as a Turn of
// its Conversation, with the Reply's Timeline. If the Engine fails before the Reply begins, the request fails, naming
// the cause, which the server log names too, unless the user stopped it. Every request fails while the Dev switch
// `assistant.fails` is on, and a lookup fails while `search.fails` is on, as on /search. (The request, not only its
// signal, is held while the Reply is sent: a request's signal stops following the user's once nothing holds the
// request.)
async function question(request: Request, needs: AssistantApiNeeds): Promise<Response> {
  const kept = forRequest(needs)
  const { switches, store } = kept
  if (switches['assistant.fails']) return assistantFailed()
  const { question: asked, conversation: conversationId, workspace = {} } = await request.json().catch(() => ({}))
  if (typeof asked !== 'string' || !asked.trim()) return new Response('Ask a question', { status: 400 })
  if (conversationId !== undefined && !store.conversations.has(conversationId))
    return new Response('No such Conversation', { status: 404 })
  const question = asked.trim()
  const conversation = store.conversations.get(conversationId) ?? newConversation(question)
  const started = conversationId === undefined ? announced(conversation, store) : []
  try {
    const reply = await needs.engine({
      question,
      turns: conversation.turns,
      workspace,
      tools: toolsFor(workspace, conversation, kept),
      signal: request.signal,
    })
    const keep = (turn: ModelTurn) => conversation.turns.push(turn)
    return eventResponse(keeping(question, keep, inOrder(started, reply, request.signal)))
  } catch (error) {
    const cause = `Assistant failed: ${error instanceof Error ? error.message : String(error)}`
    if (!request.signal.aborted) console.error(cause)
    return new Response(cause, { status: 500 })
  }
}

// The tools of one Reply to a Question carrying this Workspace snapshot: they search the documents with the Dev
// switches of the request, and show a search in the Workspace the Question carries, or else its Conversation's.
const toolsFor = (workspace: WorkspaceSnapshot, conversation: KeptConversation, { find, store }: RequestNeeds) =>
  replyTools({ find, show: (found) => searchShown(found, workspace, conversation, store) })

// A response that streams these Events to the UI.
const eventResponse = (events: AsyncIterable<AssistantEvent>) =>
  new Response(eventStream(events), {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
  })

// These Events, then the Engine's. If the Engine fails partway, and not because the user stopped the Reply, the server
// log names the cause before the stream breaks.
async function* inOrder(
  first: Iterable<AssistantEvent>,
  then: AsyncIterable<EngineEvent>,
  stopped: AbortSignal,
): AsyncGenerator<EngineEvent> {
  yield* first
  try {
    yield* then
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error)
    if (!stopped.aborted) console.error(`Assistant broke mid-Reply: ${cause}`)
    throw error
  }
}

// The Assistant API's answer to `GET <Assistant API>/conversations`: the Conversations it made, newest first, each
// with its id and title, as JSON. Fails while `assistant.fails` is on.
function conversationList(needs: AssistantApiNeeds): Response {
  const { switches, store } = forRequest(needs)
  if (switches['assistant.fails']) return assistantFailed()
  return Response.json([...store.conversations.values()].reverse().map(({ id, title }) => ({ id, title })))
}

// The Assistant API's answer to `GET <Assistant API>/conversations/<id>`: the Conversation, with its Turns and its
// Workspace (`null` until the assistant opens a Widget there), as JSON. It does not know a Conversation it never made.
// Fails while `assistant.fails` is on.
function conversation(conversationId: string, needs: AssistantApiNeeds): Response {
  const { switches, store } = forRequest(needs)
  if (switches['assistant.fails']) return assistantFailed()
  const conversation = store.conversations.get(conversationId)
  if (!conversation) return new Response('No such Conversation', { status: 404 })
  const { id, title, turns, workspaceId } = conversation
  return Response.json({
    id,
    title,
    turns: turns.map(({ question, parts }): KeptTurn => ({ question, parts })),
    workspace: store.workspaces.get(workspaceId ?? '') ?? null,
  })
}

// The Assistant API's answer to `PATCH <Assistant API>/conversations/<id>` with `{ "title": string }`: it gives the
// Conversation the title, trimmed, and answers with the Conversation as History lists it, as JSON. It refuses an empty
// title, and does not know a Conversation it never made. Fails while `assistant.fails` is on.
async function rename(request: Request, conversationId: string, needs: AssistantApiNeeds): Promise<Response> {
  const { switches, store } = forRequest(needs)
  if (switches['assistant.fails']) return assistantFailed()
  const conversation = store.conversations.get(conversationId)
  if (!conversation) return new Response('No such Conversation', { status: 404 })
  const { title } = await request.json().catch(() => ({}))
  if (typeof title !== 'string' || !title.trim()) return new Response('Name the Conversation', { status: 400 })
  conversation.title = title.trim()
  return Response.json({ id: conversation.id, title: conversation.title })
}

// The Assistant API's answer to `DELETE <Assistant API>/conversations/<id>`: it forgets the Conversation, its Turns
// and its Workspace, and answers `204`. It does not know a Conversation it never made. Fails while `assistant.fails`
// is on.
function deletion(conversationId: string, needs: AssistantApiNeeds): Response {
  const { switches, store } = forRequest(needs)
  if (switches['assistant.fails']) return assistantFailed()
  const conversation = store.conversations.get(conversationId)
  if (!conversation) return new Response('No such Conversation', { status: 404 })
  store.conversations.delete(conversationId)
  if (conversation.workspaceId) store.workspaces.delete(conversation.workspaceId)
  return new Response(null, { status: 204 })
}

// A new Conversation, titled by its first Question. It is kept only once it is announced.
function newConversation(question: string): KeptConversation {
  const title = question.length > titleLength ? `${question.slice(0, titleLength).trimEnd()}…` : question
  return { id: crypto.randomUUID(), title, turns: [] }
}

// The Event that announces a new Conversation, which is kept as it is sent: a Question stopped before it makes none.
function* announced(conversation: KeptConversation, store: ConversationStore): Generator<AssistantEvent> {
  store.conversations.set(conversation.id, conversation)
  yield { type: 'conversation.start', id: conversation.id, title: conversation.title }
}

// The Assistant API's answer to `PUT <Assistant API>/workspaces/<id>` with the user's edit of the Widget,
// `{ "widget": "search", "query": string }`: it searches for the Query, keeps the result as the Widget's state, and
// answers with the Workspace's whole state as JSON. It does not know a Workspace it never made.
// Every edit fails while `assistant.fails` is on, and, as on /search, its search fails while `search.fails` is on and
// takes its pace (2 seconds by default) while `search.slow` is on. An empty Query searches nothing, so it neither fails
// nor takes time.
async function workspaceEdit(request: Request, workspaceId: string, needs: AssistantApiNeeds): Promise<Response> {
  const { switches, paces, store } = forRequest(needs)
  if (switches['assistant.fails']) return assistantFailed()
  if (!store.workspaces.has(workspaceId)) return new Response('No such Workspace', { status: 404 })
  const { widget, query } = await request.json().catch(() => ({}))
  if (widget !== 'search' || typeof query !== 'string') return new Response('Change the Search widget', { status: 400 })
  try {
    const results = query ? (await searchAnswer(query, { find: needs.find, switches, paces })).documents : []
    return Response.json(keep(workspaceId, { widget: 'search', query, results }, store))
  } catch {
    return new Response('Search failed: the Dev switch search.fails is on', { status: 500 })
  }
}

// The assistant shows this search in the Workspace the Question carries, or else its Conversation's, or in a new
// Workspace if there is none: the Workspace changes, or, if the user changed it since the version the Question
// carries, it keeps the user's state and the search is proposed instead.
function searchShown(
  found: Widget,
  workspace: WorkspaceSnapshot,
  conversation: KeptConversation,
  store: ConversationStore,
): WorkspaceUpdate | WorkspaceProposal {
  const id = workspace.id ?? conversation.workspaceId ?? crypto.randomUUID()
  if (changedSince(id, workspace.version, store)) return { type: 'workspace.proposal', id, ...found }
  conversation.workspaceId = id
  return { type: 'workspace.update', ...keep(id, found, store) }
}

// Whether the user changed the Workspace with this id since the version a Question saw.
const changedSince = (id: string, version: number | undefined, { workspaces }: ConversationStore): boolean => {
  const kept = workspaces.get(id)
  return kept !== undefined && kept.version !== version
}

// Keeps the Widget as the Workspace's with this id, in its next version, and gives the Workspace back.
const keep = (id: string, widget: Widget, { workspaces }: ConversationStore): OpenWorkspace => {
  const workspace = { id, version: (workspaces.get(id)?.version ?? 0) + 1, ...widget }
  workspaces.set(id, workspace)
  return workspace
}

// The Events of a Reply, from whichever engine made them, passed on as they are sent, with its Turn kept by `keep` as
// message.end is sent: the Question, the Reply's Timeline, and the model's messages, if the Engine gave them, which
// are not passed on. A Reply the user saw complete is kept even if the stream is cancelled right after; one stopped or
// interrupted before is not.
async function* keeping(
  question: string,
  keep: (turn: ModelTurn) => void,
  events: AsyncIterable<EngineEvent>,
): AsyncGenerator<AssistantEvent> {
  let timeline: KeptTimeline = []
  let messages: ModelMessage[] | undefined
  for await (const event of events) {
    if (event.type === 'model.messages') {
      messages = event.messages
      continue
    }
    if (event.type === 'message.end') keep({ question, parts: timeline.map(({ part }) => part), ...(messages && { messages }) })
    timeline = kept(timeline, event)
    yield event
  }
}

// A Reply's Timeline as the Assistant API keeps it while the Reply arrives: its parts in order, each Step with the id
// its Events name it by.
type KeptTimeline = { part: KeptPart; stepId?: string }[]

// The Timeline once this Event arrives: text or Thinking adds to the last part while it is of the same kind, or starts
// a new part; a Step is kept where it starts, worded as it ends. Any other Event changes nothing.
function kept(timeline: KeptTimeline, event: AssistantEvent): KeptTimeline {
  switch (event.type) {
    case 'text.delta':
      return written(timeline, 'text', event.text)
    case 'thinking.delta':
      return written(timeline, 'thinking', event.text)
    case 'step.start':
      return [...timeline, { part: { type: 'step', title: event.title }, stepId: event.id }]
    case 'step.end': {
      const { id, title, detail, failed } = event
      const step: KeptPart = { type: 'step', title, ...(detail && { detail }), ...(failed && { failed }) }
      return timeline.map((entry) => (entry.stepId === id ? { part: step, stepId: id } : entry))
    }
    default:
      return timeline
  }
}

// The Timeline with this text or Thinking after it: more of the last part if it is of the same kind, or else a new part.
function written(timeline: KeptTimeline, type: 'text' | 'thinking', text: string): KeptTimeline {
  const last = timeline.at(-1)?.part
  return last?.type === type
    ? [...timeline.slice(0, -1), { part: { type, text: last.text + text } }]
    : [...timeline, { part: { type, text } }]
}
