import {
  NotFound,
  Outdated,
  Refused,
  type AssistantApi,
  type AssistantEvent,
  type ConversationEntry,
  type ConversationRecord,
  type KeptTurn,
  type OpenWorkspace,
  type ReplyPart,
  type Widget,
  type Workspace,
  type WorkspaceEdit,
  type WorkspaceProposal,
  type WorkspaceUpdate,
} from './assistant.logic'
import { briefing, replyTools, type Engine, type EngineEvent, type WorkspaceSnapshot } from './engine.logic'
import type { ModelMessage } from './askModel.logic'
import type { ModelTurn } from './modelInput.logic'
import type { ServedWidget } from './widget.logic'
import { kept, timeline } from './timeline.logic'

// A Conversation as the app's Assistant API keeps it: its answered Turns, each with the model's own messages for it if
// an Engine gave them (never sent to the UI), the id of its Workspace once the assistant opened a Widget there, and
// every state of a Widget the assistant has seen in it, oldest first (`seen`): each its Workspace showed, whoever
// changed it, and each its own Lookups found and its Proposals offered, out of sight.
type KeptConversation = ConversationEntry & { turns: ModelTurn[]; workspaceId?: string; seen: Widget[] }

// Where the app's Assistant API keeps what it made: each Conversation, by its id, oldest first, and each Workspace, by
// its id, with the Widget it shows. The assistant's actions there and the user's Edits both change a Workspace, and
// bump its version.
export type ConversationStore = {
  conversations: Map<string, KeptConversation>
  workspaces: Map<string, OpenWorkspace>
}

// A Conversation store in memory only, so a restart forgets it.
export const inMemoryStore = (): ConversationStore => ({ conversations: new Map(), workspaces: new Map() })

// What the app's own Assistant API is given by the app: the Engine that writes its Replies, the Widgets it serves the
// user whose request is being answered, each as it is served for that request, with the actions their Manifest lets
// the assistant take, and where it keeps Conversations. It knows no Widget but these.
export type AssistantApiNeeds = {
  engine: Engine
  widgets: () => readonly ServedWidget[] | Promise<readonly ServedWidget[]>
  store: ConversationStore
}

// The app's own Assistant API (.docs/adr/0001-assistant-api.md), the same AssistantApi the client offers the Sessions
// on the other side of HTTP, which assistantApiAnswer.logic.ts answers HTTP requests with. It refuses what makes no
// sense (`Refused`) and does not know what it never made (`NotFound`).
export const ownAssistantApi = (needs: AssistantApiNeeds): AssistantApi => ({
  ask: (question, workspace, conversationId, signal) => asked(question, workspace, conversationId, signal, needs),
  editWorkspace: (workspaceId, edit) => workspaceEdit(workspaceId, edit, needs),
  listConversations: async () => [...needs.store.conversations.values()].reverse().map(({ id, title }) => ({ id, title })),
  getConversation: async (conversationId) => record(conversationId, needs.store),
  renameConversation: async (conversationId, title) => rename(conversationId, title, needs.store),
  deleteConversation: async (conversationId) => deletion(conversationId, needs.store),
})

// How long a Conversation's title may be: its first Question, cut to about this many characters.
const titleLength = 40

// A Question's Reply, as Events. A Question without a Conversation makes a new one, which is announced first, and kept
// once the reader goes on past that; one in a Conversation it never made is refused. The Engine writes the Reply, from
// the Question, the Conversation's Turns before it and the Workspace snapshot, with the tools the API gives it for the
// Reply. Each Question whose Reply is sent whole is kept as a Turn of its Conversation, with the Reply's Timeline. If
// the Engine cannot begin the Reply, the first Event throws, and the Question makes no Conversation. Each tool is
// given every state the assistant has seen in the Conversation so far, and adds those it gives.
async function* asked(
  question: string,
  workspace: Workspace,
  conversationId: string | undefined,
  signal: AbortSignal = new AbortController().signal,
  { engine, widgets, store }: AssistantApiNeeds,
): AsyncGenerator<AssistantEvent> {
  const text = question.trim()
  if (!text) throw new Refused('Ask a question')
  if (conversationId !== undefined && !store.conversations.has(conversationId))
    throw new NotFound('No such Conversation')
  const served = await widgets()
  const snapshot: WorkspaceSnapshot = workspace ?? {}
  const conversation = store.conversations.get(conversationId ?? '') ?? newConversation(text)
  const reply = await engine({
    question: text,
    turns: conversation.turns,
    workspace: snapshot,
    briefing: briefing(served, snapshot),
    tools: replyTools(served, (state) => shown(state, snapshot, conversation, store), conversation.seen),
    signal,
  })
  if (conversationId === undefined) {
    yield { type: 'conversation.start', id: conversation.id, title: conversation.title }
    store.conversations.set(conversation.id, conversation)
  }
  yield* keeping(text, (turn) => conversation.turns.push(turn), reply)
}

// The Conversation with this id, with its Turns and its Workspace, or nothing if it never made it.
function record(conversationId: string, store: ConversationStore): ConversationRecord | undefined {
  const conversation = store.conversations.get(conversationId)
  if (!conversation) return undefined
  const { id, title, turns, workspaceId } = conversation
  return {
    id,
    title,
    turns: turns.map(({ question, parts }): KeptTurn => ({ question, parts })),
    workspace: store.workspaces.get(workspaceId ?? ''),
  }
}

// Gives the Conversation the title, trimmed, and gives it back as History lists it. It refuses an empty title.
function rename(conversationId: string, title: string, store: ConversationStore): ConversationEntry {
  const conversation = known(conversationId, store)
  if (!title.trim()) throw new Refused('Name the Conversation')
  conversation.title = title.trim()
  return { id: conversation.id, title: conversation.title }
}

// Forgets the Conversation, its Turns and its Workspace.
function deletion(conversationId: string, store: ConversationStore): void {
  const { workspaceId } = known(conversationId, store)
  store.conversations.delete(conversationId)
  if (workspaceId) store.workspaces.delete(workspaceId)
}

// The Conversation with this id, which it must have made.
function known(conversationId: string, { conversations }: ConversationStore): KeptConversation {
  const conversation = conversations.get(conversationId)
  if (!conversation) throw new NotFound('No such Conversation')
  return conversation
}

// A new Conversation, titled by its first Question. It is kept only once it is announced.
function newConversation(question: string): KeptConversation {
  const title = question.length > titleLength ? `${question.slice(0, titleLength).trimEnd()}…` : question
  return { id: crypto.randomUUID(), title, turns: [], seen: [] }
}

// The user's Edit of the Widget, which names the Widget and the part of it the user sets: the Widget says what its
// state is then, from the state the Workspace holds, which is kept as the Workspace's, and as seen in the Conversation
// whose Workspace it is, and given back whole. It
// refuses an Edit that names no Widget it was given, or no part of that Widget, and one the Workspace changed under
// while the Widget made it (`Outdated`), saving nothing; and fails whenever the Widget cannot make it.
async function workspaceEdit(workspaceId: string, edit: WorkspaceEdit, { widgets, store }: AssistantApiNeeds) {
  const served = await widgets()
  const kept = store.workspaces.get(workspaceId)
  if (!kept) throw new NotFound('No such Workspace')
  const edited = served.find(({ name }) => name === edit?.widget)?.edit(edit, kept)
  if (!edited) throw new Refused('Change the Widget in the Workspace')
  const widget = await edited
  if (changedSince(workspaceId, kept.version, store)) throw new Outdated('The Workspace changed meanwhile')
  const conversation = [...store.conversations.values()].find((one) => one.workspaceId === workspaceId)
  conversation?.seen.push(widget)
  return keep(workspaceId, widget, store)
}

// The one rule of Edits and Proposals, for every Widget: whoever changed the Widget last keeps it. The assistant puts
// this state in the Workspace the Question carries, or else its Conversation's, or in a new Workspace if there is
// none: the Workspace changes, or, if the user changed it since the version the Question carries, it keeps the user's
// state and the assistant's is proposed instead.
function shown(
  state: Widget,
  workspace: WorkspaceSnapshot,
  conversation: KeptConversation,
  store: ConversationStore,
): WorkspaceUpdate | WorkspaceProposal {
  const id = workspace.id ?? conversation.workspaceId ?? crypto.randomUUID()
  if (changedSince(id, workspace.version, store)) return { type: 'workspace.proposal', id, ...state }
  conversation.workspaceId = id
  return { type: 'workspace.update', ...keep(id, state, store) }
}

// Whether the Workspace with this id changed since the version a Question, or the Widget making an Edit, saw.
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
  let messages: ModelMessage[] | undefined
  let parts: ReplyPart[] = []
  for await (const event of events) {
    if (event.type === 'model.messages') {
      messages = event.messages
      continue
    }
    if (event.type === 'message.end') keep({ question, parts: kept(parts), ...(messages && { messages }) })
    parts = timeline(parts, event)
    yield event
  }
}
