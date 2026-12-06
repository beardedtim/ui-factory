import {
  NotFound,
  Refused,
  type AssistantApi,
  type AssistantEvent,
  type ConversationEntry,
  type ConversationRecord,
  type KeptPart,
  type KeptTurn,
  type OpenWorkspace,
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

// A Conversation as the app's Assistant API keeps it: its answered Turns, each with the model's own messages for it if
// an Engine gave them (never sent to the UI), and the id of its Workspace once the assistant opened a Widget there.
type KeptConversation = ConversationEntry & { turns: ModelTurn[]; workspaceId?: string }

// Where the app's Assistant API keeps what it made: each Conversation, by its id, oldest first, and each Workspace, by
// its id, with the Widget it shows. The assistant's actions there and the user's Edits both change a Workspace, and
// bump its version.
export type ConversationStore = {
  conversations: Map<string, KeptConversation>
  workspaces: Map<string, OpenWorkspace>
}

// A Conversation store in memory only, so a restart forgets it.
export const inMemoryStore = (): ConversationStore => ({ conversations: new Map(), workspaces: new Map() })

// What the app's own Assistant API is given by the app: the Engine that writes its Replies, the Widgets the Manifest
// turns on for the user whose request is being answered, each as it is served for that request, and where it keeps
// Conversations. It knows no Widget but these.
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
// the Engine cannot begin the Reply, the first Event throws, and the Question makes no Conversation.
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
    tools: replyTools(served, (state) => shown(state, snapshot, conversation, store)),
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
  return { id: crypto.randomUUID(), title, turns: [] }
}

// The user's Edit of the Widget, which names the Widget and the part of it the user sets: the Widget says what its
// state is then, which is kept as the Workspace's, and given back whole. It refuses an Edit that names no Widget it was
// given, or no part of that Widget, and fails whenever the Widget cannot make it.
async function workspaceEdit(workspaceId: string, edit: WorkspaceEdit, { widgets, store }: AssistantApiNeeds) {
  const served = await widgets()
  if (!store.workspaces.has(workspaceId)) throw new NotFound('No such Workspace')
  const edited = served.find(({ name }) => name === edit?.widget)?.edit(edit)
  if (!edited) throw new Refused('Change the Widget in the Workspace')
  return keep(workspaceId, await edited, store)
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
