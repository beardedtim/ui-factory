import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import type { AssistantEvent, ConversationEntry, ConversationRecord, OpenWorkspace, Widget } from '../core/assistant'
import { eventStream } from './assistantEvents'
import { searchFixture, slowDown } from './search.server'

// Where the Assistant API is: the ASSISTANT_API_URL setting, or by default this app's mock assistant.
export const assistantApiUrl = (env: Record<string, string | undefined> = process.env): string =>
  env.ASSISTANT_API_URL || '/api/assistant'

// The mock assistant's script. It is not an LLM: it is only there to prove the Assistant API.
// "search for X" or "find X", in any case, opens Search with the Query X, searching the same documents as /search.
const searchQuestion = /^(?:search\s+for|find)\s+(.+)$/i
// "what am I looking at?", in any case, says what the Workspace shows, from the snapshot that comes with the Question.
const lookingAtQuestion = /^what\s+am\s+i\s+looking\s+at\??$/i

// What the mock assistant says to a Question it does not recognise.
const defaultReply = 'I can search the documents for you. Try "search for policy".'

// Replies in markdown, so the formatting can be tried by hand. "show me formatting", in any case, gives a sample of
// every element a Reply formats; "show me html" gives raw HTML with a script tag, which must show as text and never run.
const scriptedReplies: Record<string, string> = {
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
  ].join('\n'),
  'show me html': 'Here is some HTML: <b>bold</b><script>alert(1)</script>',
}

// What a Workspace snapshot looks like on the wire: nothing until the assistant opens a Widget, then the Workspace's
// id, the version the user saw, and the Widget's whole state.
type WorkspaceSnapshot = Partial<OpenWorkspace>

// Each Workspace the mock assistant made, by its id, with the Widget it shows: the assistant's searches and the user's
// edits both change it, and bump its version. In memory only, so a restart forgets it.
const workspaces = new Map<string, OpenWorkspace>()

// A Conversation as the mock assistant keeps it: its answered Turns, and the id of its Workspace once the assistant
// opened a Widget there.
type KeptConversation = ConversationEntry & { turns: ConversationRecord['turns']; workspaceId?: string }

// Each Conversation the mock assistant made, by its id, oldest first. In memory only, so a restart forgets it.
const conversations = new Map<string, KeptConversation>()

// How long a Conversation's title may be: its first Question, cut to about this many characters.
const titleLength = 40

// The mock assistant's answer to `POST <Assistant API>/questions` with
// `{ "question": string, "conversation"?: id, "workspace"?: snapshot }`: a stream of the Reply's Events. A Question
// without a Conversation makes a new one, which the stream announces first; one in a Conversation it never made is
// refused. Each Question whose Reply is sent whole is kept as a Turn of its Conversation.
// While a flag file exists in the repo root (the working directory) every request fails (`.assistant-fails`), each
// Event comes 300 milliseconds after the one before (`.assistant-slow`), or the stream ends halfway through the
// Reply's text, without message.end (`.assistant-drops`), so each can be tried by hand: create it, delete it, no
// restart needed.
export async function mockAssistant(
  request: Request,
  flags = { fails: '.assistant-fails', slow: '.assistant-slow', drops: '.assistant-drops' },
): Promise<Response> {
  if (existsSync(flags.fails)) return new Response(`Assistant failed: ${flags.fails} exists`, { status: 500 })
  const { question, conversation: conversationId, workspace = {} } = await request.json().catch(() => ({}))
  if (typeof question !== 'string' || !question.trim()) return new Response('Ask a question', { status: 400 })
  if (conversationId !== undefined && !conversations.has(conversationId))
    return new Response('No such Conversation', { status: 404 })
  const conversation = conversations.get(conversationId) ?? newConversation(question.trim())
  const started = conversationId === undefined ? announced(conversation) : []
  const reply = replyEvents({ ...answer(question.trim(), workspace, conversation), drops: existsSync(flags.drops) })
  return new Response(eventStream(paced(flags.slow, started, reply)), {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
  })
}

// The mock assistant's answer to `GET <Assistant API>/conversations`: the Conversations it made, newest first, each
// with its id and title, as JSON. Fails while `.assistant-fails` exists.
export function mockConversations(flags = { fails: '.assistant-fails' }): Response {
  if (existsSync(flags.fails)) return new Response(`Assistant failed: ${flags.fails} exists`, { status: 500 })
  return Response.json([...conversations.values()].reverse().map(({ id, title }) => ({ id, title })))
}

// The mock assistant's answer to `GET <Assistant API>/conversations/<id>`: the Conversation, with its Turns and its
// Workspace (`null` until the assistant opens a Widget there), as JSON. It does not know a Conversation it never made.
// Fails while `.assistant-fails` exists.
export function mockConversation(conversationId: string, flags = { fails: '.assistant-fails' }): Response {
  if (existsSync(flags.fails)) return new Response(`Assistant failed: ${flags.fails} exists`, { status: 500 })
  const conversation = conversations.get(conversationId)
  if (!conversation) return new Response('No such Conversation', { status: 404 })
  const { id, title, turns, workspaceId } = conversation
  return Response.json({ id, title, turns, workspace: workspaces.get(workspaceId ?? '') ?? null })
}

// The mock assistant's answer to `PATCH <Assistant API>/conversations/<id>` with `{ "title": string }`: it gives the
// Conversation the title, trimmed, and answers with the Conversation as History lists it, as JSON. It refuses an empty
// title, and does not know a Conversation it never made. Fails while `.assistant-fails` exists.
export async function mockConversationRename(
  request: Request,
  conversationId: string,
  flags = { fails: '.assistant-fails' },
): Promise<Response> {
  if (existsSync(flags.fails)) return new Response(`Assistant failed: ${flags.fails} exists`, { status: 500 })
  const conversation = conversations.get(conversationId)
  if (!conversation) return new Response('No such Conversation', { status: 404 })
  const { title } = await request.json().catch(() => ({}))
  if (typeof title !== 'string' || !title.trim()) return new Response('Name the Conversation', { status: 400 })
  conversation.title = title.trim()
  return Response.json({ id: conversation.id, title: conversation.title })
}

// The mock assistant's answer to `DELETE <Assistant API>/conversations/<id>`: it forgets the Conversation, its Turns
// and its Workspace, and answers `204`. It does not know a Conversation it never made. Fails while `.assistant-fails`
// exists.
export function mockConversationDelete(conversationId: string, flags = { fails: '.assistant-fails' }): Response {
  if (existsSync(flags.fails)) return new Response(`Assistant failed: ${flags.fails} exists`, { status: 500 })
  const conversation = conversations.get(conversationId)
  if (!conversation) return new Response('No such Conversation', { status: 404 })
  conversations.delete(conversationId)
  if (conversation.workspaceId) workspaces.delete(conversation.workspaceId)
  return new Response(null, { status: 204 })
}

// A new Conversation, titled by its first Question. It is kept only once it is announced.
function newConversation(question: string): KeptConversation {
  const title = question.length > titleLength ? `${question.slice(0, titleLength).trimEnd()}…` : question
  return { id: randomUUID(), title, turns: [] }
}

// The Event that announces a new Conversation, which is kept as it is sent: a Question stopped before it makes none.
function* announced(conversation: KeptConversation): Generator<AssistantEvent> {
  conversations.set(conversation.id, conversation)
  yield { type: 'conversation.start', id: conversation.id, title: conversation.title }
}

// The mock assistant's answer to `PUT <Assistant API>/workspaces/<id>` with the user's edit of the Widget,
// `{ "widget": "search", "query": string }`: it searches for the Query, keeps the result as the Widget's state, and
// answers with the Workspace's whole state as JSON. It does not know a Workspace it never made.
// Every edit fails while `.assistant-fails` exists, and, as on /search, its search fails while `.search-fails` exists
// and takes 2 seconds while `.search-slow` exists.
export async function mockWorkspaceEdit(
  request: Request,
  workspaceId: string,
  flags = { fails: '.assistant-fails', searchFails: '.search-fails', searchSlow: '.search-slow' },
): Promise<Response> {
  if (existsSync(flags.fails)) return new Response(`Assistant failed: ${flags.fails} exists`, { status: 500 })
  if (!workspaces.has(workspaceId)) return new Response('No such Workspace', { status: 404 })
  const { widget, query } = await request.json().catch(() => ({}))
  if (widget !== 'search' || typeof query !== 'string') return new Response('Change the Search widget', { status: 400 })
  await slowDown(flags.searchSlow)
  try {
    return Response.json(keep(workspaceId, search(query, flags.searchFails)))
  } catch {
    return new Response(`Search failed: ${flags.searchFails} exists`, { status: 500 })
  }
}

// What the mock assistant says to a Question, and does once it reaches its Workspace Event, if any: its search opens
// Search in the Workspace the Question carries, or else its Conversation's, or in a new Workspace if there is none. If
// the user changed that Workspace since the version the Question carries, it keeps the user's state and proposes its
// search instead. The Reply is kept as a Turn of the Conversation once it is sent whole.
type Script = { text: string; workspace?: () => AssistantEvent; keep: () => void }

function answer(question: string, workspace: WorkspaceSnapshot, conversation: KeptConversation): Script {
  const say = (text: string, workspaceEvent?: () => AssistantEvent): Script => ({
    text,
    workspace: workspaceEvent,
    keep: () => conversation.turns.push({ question, reply: text }),
  })
  if (lookingAtQuestion.test(question)) return say(lookingAt(workspace))
  const scripted = scriptedReplies[question.toLowerCase()]
  if (scripted) return say(scripted)
  const query = searchQuestion.exec(question)?.[1]
  if (!query) return say(defaultReply)
  const id = workspace.id ?? conversation.workspaceId ?? randomUUID()
  const found = search(query)
  const count = found.results.length
  return say(
    count === 0
      ? `I found no documents for "${query}".`
      : `I found ${count} ${count === 1 ? 'document' : 'documents'} for "${query}".`,
    () => {
      if (changedSince(id, workspace.version)) return { type: 'workspace.proposal', id, ...found }
      conversation.workspaceId = id
      return { type: 'workspace.update', ...keep(id, found) }
    },
  )
}

// Whether the user changed the Workspace with this id since the version a Question saw.
const changedSince = (id: string, version: number | undefined): boolean => {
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
const search = (query: string, failFlag?: string): Widget => ({
  widget: 'search',
  query,
  results: query ? searchFixture(query, failFlag).documents : [],
})

// Keeps the Widget as the Workspace's with this id, in its next version, and gives the Workspace back.
const keep = (id: string, widget: Widget): OpenWorkspace => {
  const workspace = { id, version: (workspaces.get(id)?.version ?? 0) + 1, ...widget }
  workspaces.set(id, workspace)
  return workspace
}

// How many words each text.delta of the mock assistant's Replies carries.
const wordsPerDelta = 3

// The Reply's Events, made as they are sent: its text a few words at a time, with its Workspace Event, if any, after
// the first words, and the Turn kept as message.end is sent, so a Reply the user saw complete is kept even if the
// stream is cancelled right after. A Reply that drops ends the stream halfway through its
// text.
function* replyEvents({ text, workspace, keep, drops }: Script & { drops: boolean }): Generator<AssistantEvent> {
  const words = text.match(/\S+\s*/g) ?? []
  const pieces = Array.from({ length: Math.ceil(words.length / wordsPerDelta) }, (_, index) =>
    words.slice(index * wordsPerDelta, (index + 1) * wordsPerDelta).join(''),
  )
  const sent = drops ? pieces.slice(0, Math.ceil(pieces.length / 2)) : pieces
  yield { type: 'message.start', id: randomUUID() }
  for (const [index, piece] of sent.entries()) {
    yield { type: 'text.delta', text: piece }
    if (index === 0 && workspace) yield workspace()
  }
  // The stream ends here, without message.end. (Throwing would break the connection instead, but the server may not
  // have sent the Events before it yet.)
  if (drops) return
  keep()
  yield { type: 'message.end' }
}

// These Events, one after the other, each made only when its turn comes, and sent 300 milliseconds after the one before
// while the slow flag file exists.
async function* paced(slowFlag: string, ...parts: Iterable<AssistantEvent>[]): AsyncGenerator<AssistantEvent> {
  for (const events of parts)
    for (const event of events) {
      if (existsSync(slowFlag)) await new Promise((resolve) => setTimeout(resolve, 300))
      yield event
    }
}
