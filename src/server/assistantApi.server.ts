import { randomUUID } from 'node:crypto'
import type {
  AssistantEvent,
  ConversationEntry,
  KeptPart,
  KeptTurn,
  OpenWorkspace,
  Widget,
  WorkspaceProposal,
  WorkspaceUpdate,
} from '../core/assistant'
import type { Document } from '../core/search'
import { eventStream } from '../shared/serverSentEvents'
import { devPaces, type DevSwitches, type Paces } from './devSwitches.server'
import type { ModelMessage } from './askModel'
import type { ModelTurn } from './modelInput'
import { findDocuments, searchAnswer } from './search.server'

// The mock assistant's script. It is not an LLM: it is only there to prove the Assistant API.
// "search for X" or "find X", in any case, opens Search with the Query X, searching the same documents as /search.
const searchQuestion = /^(?:search\s+for|find)\s+(.+)$/i
// "research X", in any case, looks X up in the same documents as /search, in steps the Reply shows, and answers from
// what it found, leaving the Workspace alone.
const researchQuestion = /^research\s+(.+)$/i
// "think first", in any case, thinks, looks up "policy" in a step, says what it found, thinks again, and answers, so
// Thinking can be seen before and between the other parts of a Reply.
const thinkFirstQuestion = /^think\s+first$/i
// "what am I looking at?", in any case, says what the Workspace shows, from the snapshot that comes with the Question.
const lookingAtQuestion = /^what\s+am\s+i\s+looking\s+at\??$/i

// What the mock assistant says to a Question it does not recognise.
const defaultReply = 'I can search the documents for you. Try "search for policy".'

// Replies in markdown, so the formatting can be tried by hand. "show me formatting", in any case, gives a sample of
// every element a Reply formats; "show me html" gives raw HTML with a script tag, which must show as text and never run.
// Each Reply is kept as its lines, joined only when it is said, so a build without the script has none of them.
const scriptedReplies: Record<string, string[]> = {
  'show me formatting': [
    '# Formatting sample',
    '',
    'Here is **bold text** and *italic text*, with `inline code`.',
    '',
    '- First bullet',
    '- Second bullet',
    '',
    '1. First step',
    '2. Second step',
    '',
    '```ts',
    "const greeting = 'hello'",
    '```',
    '',
    '| Element | Written as |',
    '| --- | --- |',
    '| Bold | Two asterisks |',
    '| Code | Backticks |',
    '',
    'Read more in the [CommonMark help](https://commonmark.org/help/).',
  ],
  'show me html': ['Here is some HTML: <b>bold</b><script>alert(1)</script>'],
}

// What a Workspace snapshot looks like on the wire: nothing until the assistant opens a Widget, then the Workspace's
// id, the version the user saw, and the Widget's whole state.
type WorkspaceSnapshot = Partial<OpenWorkspace>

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

// What the app's own Assistant API is given by the app: the Engine that writes its Replies (without one, the mock
// assistant's script writes them), the documents it searches, the Dev switches of the request being answered, how slow
// the slow switches make it (by default 300 milliseconds per Event, 1.5 seconds per Step, 2 seconds per search), and
// where it keeps Conversations.
export type AssistantApiNeeds = {
  engine?: Engine
  documents: Document[]
  switches: () => DevSwitches
  paces?: Paces
  store: ConversationStore
}

// The app's own Assistant API: its HTTP answer, a Response, to each request of the Assistant API
// (.docs/adr/0001-assistant-api.md), as the app's routes pass them on. Not core's `AssistantApi`, which is what the
// client offers the UI on the other side of HTTP.
export type OwnAssistantApi = ReturnType<typeof ownAssistantApi>

export const ownAssistantApi = (needs: AssistantApiNeeds) =>
  assistantApi(needs, needs.engine ? engineReply(needs.engine) : scriptedReply)

// The app's own Assistant API without the mock assistant's script, so a build that uses only this has none of it: its
// Replies always come from the Engine, which it must be given.
export const unscriptedAssistantApi = (needs: AssistantApiNeeds & { engine: Engine }): OwnAssistantApi =>
  assistantApi(needs, engineReply(needs.engine))

const assistantApi = (needs: AssistantApiNeeds, reply: Replier) => ({
  ask: (request: Request) => question(request, needs, reply),
  listConversations: () => conversationList(needs),
  getConversation: (conversationId: string) => conversation(conversationId, needs),
  renameConversation: (request: Request, conversationId: string) => rename(request, conversationId, needs),
  deleteConversation: (conversationId: string) => deletion(conversationId, needs),
  editWorkspace: (request: Request, workspaceId: string) => workspaceEdit(request, workspaceId, needs),
})

// A search of the documents the Assistant API was given, with the Dev switches of this request: the documents that
// match the Query. It throws if the search failed.
type Find = (query: string) => Document[]

// What one request uses of what the Assistant API was given: the Dev switches as they are for it, their paces, a search
// with them, and the store.
type RequestNeeds = { switches: DevSwitches; paces: Paces; find: Find; store: ConversationStore }

const forRequest = ({ documents, switches, paces = devPaces({}), store }: AssistantApiNeeds): RequestNeeds => {
  const now = switches()
  return { switches: now, paces, find: (query) => findDocuments(query, { documents, switches: now }).documents, store }
}

// How long a Conversation's title may be: its first Question, cut to about this many characters.
const titleLength = 40

// What the Assistant API answers to any request while the Dev switch `assistant.fails` is on.
const assistantFailed = () => new Response('Assistant failed: the Dev switch assistant.fails is on', { status: 500 })

// The Assistant API's answer to `POST <Assistant API>/questions` with
// `{ "question": string, "conversation"?: id, "workspace"?: snapshot }`: a stream of the Reply's Events. A Question
// without a Conversation makes a new one, which the stream announces first; one in a Conversation it never made is
// refused. Each Question whose Reply is sent whole is kept as a Turn of its Conversation, with the Reply's Timeline.
// While a Dev switch is on, every request fails (`assistant.fails`), each Event comes the Event pace (300 milliseconds
// by default) after the one before and a Step ends the Step pace (1.5 seconds) after it starts (`assistant.slow`), or
// the stream ends halfway through the Reply's text, without message.end (`assistant.drops`), so each can be tried by
// hand. A lookup fails while `search.fails` is on, as on /search.
// With an Engine, the Engine writes the Reply instead of the script, from the Question, the Conversation's Turns
// before it and the Workspace snapshot, with the tools the API gives it for the Reply, and the slow and drops switches
// do not apply; if it fails before the Reply begins, the request fails, naming
// the cause, which the server log names too, unless the user stopped it.
async function question(request: Request, needs: AssistantApiNeeds, reply: Replier): Promise<Response> {
  const kept = forRequest(needs)
  const { switches, store } = kept
  if (switches['assistant.fails']) return assistantFailed()
  const { question, conversation: conversationId, workspace = {} } = await request.json().catch(() => ({}))
  if (typeof question !== 'string' || !question.trim()) return new Response('Ask a question', { status: 400 })
  if (conversationId !== undefined && !store.conversations.has(conversationId))
    return new Response('No such Conversation', { status: 404 })
  const conversation = store.conversations.get(conversationId) ?? newConversation(question.trim())
  const started = conversationId === undefined ? announced(conversation, store) : []
  return reply({ question: question.trim(), workspace, conversation, kept, started, request })
}

// What writes the Reply to a Question, once the Assistant API took it: the Engine, or the mock assistant's script. It
// is given the Question, the Workspace snapshot it carries, its Conversation, what this request uses, the Events to
// send before the Reply's, and the request, whose signal aborts when the user stops the Reply. (The request, not only
// its signal: a request's signal stops following the user's once nothing holds the request.)
type Replier = (reply: {
  question: string
  workspace: WorkspaceSnapshot
  conversation: KeptConversation
  kept: RequestNeeds
  started: Iterable<AssistantEvent>
  request: Request
}) => Promise<Response> | Response

// The Engine writes the Reply, keeping the Turn when the Reply ends.
const engineReply =
  (engine: Engine): Replier =>
  async ({ question, workspace, conversation, kept, started, request }) => {
    try {
      const reply = await engine({
        question,
        turns: conversation.turns,
        workspace,
        tools: replyTools(workspace, conversation, kept),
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

// The mock assistant's script writes the Reply, keeping the Turn when the Reply ends.
const scriptedReply: Replier = ({ question, workspace, conversation, kept, started }) => {
  const { switches, paces, find } = kept
  const drops = switches['assistant.drops']
  const researched = researchQuestion.exec(question)?.[1]
  const reply = researched
    ? research(researched, { drops, find })
    : thinkFirstQuestion.test(question)
      ? thinkFirst(find)
      : replyEvents({ ...answer(question, workspace, conversation, kept), drops })
  const keep = (turn: ModelTurn) => conversation.turns.push(turn)
  return eventResponse(keeping(question, keep, paced(switches['assistant.slow'] && paces, started, reply)))
}

// What writes the assistant's Replies in place of the script, such as a model: given a Question, the Turns before it
// in its Conversation, each with the messages the Engine kept for it, the Workspace snapshot the Question carries, the
// tools of this Reply, and a signal that aborts when the user stops the Reply, it gives the Reply's Events as they are
// made, and, before message.end, the messages to keep with the Turn. It throws if it cannot begin the Reply.
export type Engine = (reply: {
  question: string
  turns: readonly ModelTurn[]
  workspace: WorkspaceSnapshot
  tools: ReplyTools
  signal: AbortSignal
}) => Promise<AsyncIterable<EngineEvent>>

// What an Engine sends: the Reply's Events, and the model's own messages for the Turn, which the API keeps with it,
// privately, to give back to the Engine with the Turns after it; they never reach the UI.
export type EngineEvent = AssistantEvent | { type: 'model.messages'; messages: ModelMessage[] }

// What an Engine can do in a Reply, as the script does: look a Query up, as a Step, without changing the Workspace,
// giving back what it found, or nothing if the search failed; or show Search for a Query in the Workspace, giving back
// what happened.
export type ReplyTools = {
  lookUp: (query: string) => Generator<AssistantEvent, Document[] | undefined>
  showSearch: (query: string) => Generator<AssistantEvent, ShownSearch>
}

// What happened when the assistant showed a search: it was shown in the Workspace, offered as a Proposal, refused
// because it already showed one in this Reply, or the search failed.
export type ShownSearch =
  | { outcome: 'shown' | 'proposed' | 'already shown'; search: { query: string; results: Document[] } }
  | { outcome: 'failed' }

// The tools of one Reply to a Question carrying this Workspace snapshot. A search is shown in the Workspace as the
// script's "search for X" shows it, at most once per Reply: a second is refused, and the Workspace keeps the first.
function replyTools(
  workspace: WorkspaceSnapshot,
  conversation: KeptConversation,
  { find, store }: RequestNeeds,
): ReplyTools {
  let shown: Widget | undefined
  return {
    lookUp: (query) => searchStep(query, find),
    *showSearch(query) {
      if (shown) return { outcome: 'already shown', search: shown }
      let found: Widget
      try {
        found = search(query, find)
      } catch {
        return { outcome: 'failed' }
      }
      shown = found
      const event = searchShown(found, workspace, conversation, store)
      yield event
      return { outcome: event.type === 'workspace.update' ? 'shown' : 'proposed', search: found }
    },
  }
}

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
  return { id: randomUUID(), title, turns: [] }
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
    const results = query ? (await searchAnswer(query, { documents: needs.documents, switches, paces })).documents : []
    return Response.json(keep(workspaceId, { widget: 'search', query, results }, store))
  } catch {
    return new Response('Search failed: the Dev switch search.fails is on', { status: 500 })
  }
}

// What the mock assistant says to a Question, and does once it reaches its Workspace Event, if any: its search opens
// Search in the Workspace the Question carries, or else its Conversation's, or in a new Workspace if there is none. If
// the user changed that Workspace since the version the Question carries, it keeps the user's state and proposes its
// search instead.
type Script = { text: string; workspace?: () => AssistantEvent }

function answer(
  question: string,
  workspace: WorkspaceSnapshot,
  conversation: KeptConversation,
  { find, store }: RequestNeeds,
): Script {
  const say = (text: string, workspaceEvent?: () => AssistantEvent): Script => ({ text, workspace: workspaceEvent })
  if (lookingAtQuestion.test(question)) return say(lookingAt(workspace))
  const scripted = scriptedReplies[question.toLowerCase()]
  if (scripted) return say(scripted.join('\n'))
  const query = searchQuestion.exec(question)?.[1]
  if (!query) return say(defaultReply)
  const found = search(query, find)
  const count = found.results.length
  return say(
    count === 0
      ? `I found no documents for "${query}".`
      : `I found ${count} ${count === 1 ? 'document' : 'documents'} for "${query}".`,
    () => searchShown(found, workspace, conversation, store),
  )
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
  const id = workspace.id ?? conversation.workspaceId ?? randomUUID()
  if (changedSince(id, workspace.version, store)) return { type: 'workspace.proposal', id, ...found }
  conversation.workspaceId = id
  return { type: 'workspace.update', ...keep(id, found, store) }
}

// Whether the user changed the Workspace with this id since the version a Question saw.
const changedSince = (id: string, version: number | undefined, { workspaces }: ConversationStore): boolean => {
  const kept = workspaces.get(id)
  return kept !== undefined && kept.version !== version
}

// What the user is looking at, from the Workspace snapshot that came with their Question.
function lookingAt({ widget, query, results = [] }: WorkspaceSnapshot): string {
  if (widget !== 'search') return defaultReply
  if (!query) return "You're not searching for anything yet."
  if (results.length === 0) return `You're looking at no results for "${query}".`
  return `You're looking at ${results.length} ${results.length === 1 ? 'result' : 'results'} for "${query}".`
}

// The Search widget for the Query, searching the same documents as /search. An empty Query searches nothing.
const search = (query: string, find: Find): Widget => ({ widget: 'search', query, results: query ? find(query) : [] })

// Keeps the Widget as the Workspace's with this id, in its next version, and gives the Workspace back.
const keep = (id: string, widget: Widget, { workspaces }: ConversationStore): OpenWorkspace => {
  const workspace = { id, version: (workspaces.get(id)?.version ?? 0) + 1, ...widget }
  workspaces.set(id, workspace)
  return workspace
}

// How many words each text.delta of the mock assistant's Replies carries.
const wordsPerDelta = 3

// The Reply's Events, made as they are sent: its text a few words at a time, with its Workspace Event, if any, after
// the first words. A Reply that drops ends the stream halfway through its text.
function* replyEvents({ text, workspace, drops }: Script & { drops: boolean }): Generator<AssistantEvent> {
  const pieces = inPieces(text)
  const sent = drops ? pieces.slice(0, Math.ceil(pieces.length / 2)) : pieces
  yield { type: 'message.start', id: randomUUID() }
  for (const [index, piece] of sent.entries()) {
    yield { type: 'text.delta', text: piece }
    if (index === 0 && workspace) yield workspace()
  }
  // The stream ends here, without message.end. (Throwing would break the connection instead, but the server may not
  // have sent the Events before it yet.)
  if (drops) return
  yield { type: 'message.end' }
}

// The text, a few words at a time.
function inPieces(text: string): string[] {
  const words = text.match(/\S+\s*/g) ?? []
  return Array.from({ length: Math.ceil(words.length / wordsPerDelta) }, (_, index) =>
    words.slice(index * wordsPerDelta, (index + 1) * wordsPerDelta).join(''),
  )
}

// The Reply to "research X", made as it is sent: it says it will look, searches the documents for the Query in one
// Step, and, if it found any, reads the first in a second, then answers from what it found, each Step worded for the
// UI to show as it is. A failed search fails its Step, and the Reply carries on to say so. A Reply that drops ends the
// stream while its first Step runs.
function* research(
  query: string,
  { drops, find }: { drops: boolean; find: Find },
): Generator<AssistantEvent> {
  yield { type: 'message.start', id: randomUUID() }
  yield* say('Let me look that up.')
  if (drops) {
    yield { type: 'step.start', id: randomUUID(), title: `Searching for "${query}"` }
    return
  }
  const found = yield* searchStep(query, find)
  if (!found) yield* say(`I could not look up "${query}": the search failed.`)
  else {
    const [closest] = found
    if (!closest) yield* say(`I found no documents about "${query}".`)
    else {
      const reading = randomUUID()
      yield { type: 'step.start', id: reading, title: `Reading "${closest.title}"` }
      yield { type: 'step.end', id: reading, title: `Read "${closest.title}"`, detail: [closest.snippet] }
      yield* say(
        `I found ${counted(found)} about "${query}". The closest is **${closest.title}**, which says: "${closest.snippet}"`,
      )
    }
  }
  yield { type: 'message.end' }
}

// The Reply to "think first", made as it is sent: Thinking, a Step that searches for "policy", text saying what it
// found, more Thinking, and more text, so every place Thinking can take in a Reply shows.
function* thinkFirst(find: Find): Generator<AssistantEvent> {
  yield { type: 'message.start', id: randomUUID() }
  yield* think(
    'The user wants me to think before I answer. I should look up the policies first, then say which matters most.',
  )
  const found = yield* searchStep('policy', find)
  const [closest] = found ?? []
  if (!found || !closest) yield* say('I could not find any policies.')
  else {
    yield* say(`I found ${counted(found)} about "policy".`)
    yield* think(`Which of them is closest? ${closest.title} comes first, so I will name that one.`)
    yield* say(`The closest is **${closest.title}**.`)
  }
  yield { type: 'message.end' }
}

// Says text in the Reply, a few words per text.delta.
function* say(text: string): Generator<AssistantEvent> {
  for (const piece of inPieces(text)) yield { type: 'text.delta', text: piece }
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

// Thinks in the Reply, a few words per thinking.delta.
function* think(text: string): Generator<AssistantEvent> {
  for (const piece of inPieces(text)) yield { type: 'thinking.delta', text: piece }
}

// A Step that searches the documents for the Query, worded for the UI to show as it is: it ends with how many it
// found and their titles, or failed. Gives back the documents it found, or nothing if the search failed.
function* searchStep(query: string, find: Find): Generator<AssistantEvent, Document[] | undefined> {
  const id = randomUUID()
  yield { type: 'step.start', id, title: `Searching for "${query}"` }
  const found = lookUp(query, find)
  if (!found) yield { type: 'step.end', id, title: `Search for "${query}" failed`, failed: true }
  else
    yield {
      type: 'step.end',
      id,
      title: `Searched for "${query}" · ${counted(found)}`,
      detail: found.map(({ title }) => title),
    }
  return found
}

// How many documents these are, in words: "no documents", "1 document", "5 documents".
const counted = (documents: Document[]): string =>
  documents.length === 0 ? 'no documents' : documents.length === 1 ? '1 document' : `${documents.length} documents`

// The documents that match the Query, the same as /search finds, or nothing if the search failed.
function lookUp(query: string, find: Find): Document[] | undefined {
  try {
    return find(query)
  } catch {
    return undefined
  }
}

// These Events, one after the other, each made only when its turn comes, and, while `assistant.slow` is on, sent the
// Event pace after the one before; the end of a Step the Step pace after it, so the Step can be seen running.
async function* paced(slow: Paces | false, ...parts: Iterable<AssistantEvent>[]): AsyncGenerator<AssistantEvent> {
  for (const events of parts)
    for (const event of events) {
      if (slow) await new Promise((resolve) => setTimeout(resolve, event.type === 'step.end' ? slow.step : slow.event))
      yield event
    }
}
