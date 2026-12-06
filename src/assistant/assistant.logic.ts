// What the Assistant API sends back for a Question, one Event at a time (see .docs/adr/0001-assistant-api.md).
export type AssistantEvent =
  // The API made a new Conversation for this Question, the first in it; sent before anything else.
  | ConversationStart
  // A Reply begins.
  | { type: 'message.start'; id: string }
  // More text for the Reply that began.
  | { type: 'text.delta'; text: string }
  // More of the assistant's Thinking, before or between the other parts of the Reply.
  | { type: 'thinking.delta'; text: string }
  // The assistant begins a Step of the Reply, such as a lookup, worded by the Assistant API.
  | StepStart
  // The Step with this id is done, or failed, worded afresh, with what it found, if anything.
  | StepEnd
  // The Reply is complete.
  | { type: 'message.end' }
  // The assistant could not answer; no more Events follow.
  | { type: 'error'; message: string }
  // The assistant opens or changes the Widget in the Workspace, sending the Workspace's whole state.
  | WorkspaceUpdate
  // The assistant wants to change the Widget, but the user changed it while the assistant was replying, so the API
  // kept the user's state and sends the assistant's change as a Proposal instead.
  | WorkspaceProposal

// Every type of Event the Assistant API sends.
export const assistantEventTypes: readonly AssistantEvent['type'][] = [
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
]

// The whole state of the Widget in the Workspace, as the Assistant API holds it: the Widget's name, as its declaration
// gives it (widget.logic.ts), and the rest, which only that Widget reads.
export type Widget = { widget: string } & Record<string, unknown>

// A Workspace with a Widget in it, as the Assistant API holds it: the id the API gave the Workspace when the assistant
// first opened a Widget there, its version, which every change of the Widget bumps, and the Widget's whole state.
export type OpenWorkspace = { id: string; version: number } & Widget

// The assistant opens or changes the Widget in the Workspace.
export type WorkspaceUpdate = { type: 'workspace.update' } & OpenWorkspace

// What the assistant wants the Widget in the Workspace with this id to be, while the user's own state stays: the
// Widget's whole state. The user applies it as their own Edit, or dismisses it.
export type Proposal = { id: string } & Widget

// The assistant proposes a change to the Widget in the Workspace.
export type WorkspaceProposal = { type: 'workspace.proposal' } & Proposal

// The Workspace has one spot for a Widget; it is empty, and has no id, until the assistant opens one.
export type Workspace = OpenWorkspace | undefined

// The user's own change to the Widget in the Workspace: the Widget's name, and the part of its state the user sets,
// which only that Widget reads.
export type WorkspaceEdit = { widget: string } & Record<string, unknown>

// Asks the Assistant API a Question, with a snapshot of the Workspace as the API last sent it, in the Conversation with
// this id, or in a new one, which the API makes, if there is none yet. Gives back its Events as they arrive. Throws if
// the request fails. Aborting `signal` cancels the request, wherever it is.
export type Ask = (
  question: string,
  workspace: Workspace,
  conversationId?: string,
  signal?: AbortSignal,
) => AsyncIterable<AssistantEvent>

// Sends the user's change of the Widget to the Assistant API, for the Workspace with this id, which applies it, keeps
// it as the Widget's state, and gives back the Workspace's whole state. Throws if the request fails.
export type EditWorkspace = (workspaceId: string, edit: WorkspaceEdit) => Promise<OpenWorkspace>

// The assistant begins a Step: its id, and what it is doing, in words.
export type StepStart = { type: 'step.start'; id: string; title: string }

// The Step with this id ends: what it did, in words, and what it found, one line each, if it says; `failed` if it could
// not be done.
export type StepEnd = { type: 'step.end'; id: string; title: string; detail?: string[]; failed?: boolean }

// One thing the assistant did to answer, such as a lookup, as the Assistant API words it, shown in the Reply where it
// happened. running: it has begun. done: it ended, with what it found, if it says. failed: it could not be done.
// unfinished: the Reply ended while it was still running.
export type Step = {
  type: 'step'
  id: string
  title: string
  detail?: string[]
  status: 'running' | 'done' | 'failed' | 'unfinished'
}

// One part of a Reply's Timeline: some of its markdown text, a Step, or some of the assistant's Thinking, as plain text.
export type ReplyPart = { type: 'text'; text: string } | Step | Thinking

// What the assistant thinks before or between the other parts of a Reply, as plain text, as far as it was written.
export type Thinking = { type: 'thinking'; text: string }

// A Question the user asked and the assistant's Reply to it, so far: its Timeline, the parts in the order they
// arrived.
export type Turn = {
  question: string
  parts: ReplyPart[]
  // waiting: the Reply has not begun yet. replying: the Reply is arriving, `parts` so far. answered: the Reply is
  // complete. stopped: the user stopped the Reply where it was. interrupted: the stream broke after the Reply began,
  // `parts` as far as they came. failed: no Reply came.
  status: 'waiting' | 'replying' | 'answered' | 'stopped' | 'interrupted' | 'failed'
}

// The Turns between the user and the assistant, oldest first.
export type Conversation = Turn[]

// A Conversation as History lists it: the id the Assistant API gave it when its first Question was sent, and its title,
// that Question cut to about 40 characters.
export type ConversationEntry = { id: string; title: string }

// The API made a new Conversation for the Question being answered.
export type ConversationStart = { type: 'conversation.start' } & ConversationEntry

// A Conversation as the Assistant API keeps it: its answered Turns, oldest first, and its Workspace.
export type ConversationRecord = ConversationEntry & {
  turns: KeptTurn[]
  workspace: Workspace
}

// An answered Turn as the Assistant API keeps it: the Question, and its Reply's Timeline, the parts in order.
export type KeptTurn = { question: string; parts: KeptPart[] }

// One part of a kept Reply's Timeline: some of its markdown text, some of the assistant's Thinking, or a Step as it
// ended, worded as the Assistant API sent it, with what it found, if it says, or `failed`.
export type KeptPart =
  | { type: 'text'; text: string }
  | Thinking
  | { type: 'step'; title: string; detail?: string[]; failed?: boolean }

// The user's Conversations, as the Assistant API keeps them, newest first. Throws if the request fails.
export type ListConversations = () => Promise<ConversationEntry[]>

// The Conversation with this id, as the Assistant API keeps it, or nothing if the API does not know it. Throws if the
// request fails.
export type GetConversation = (conversationId: string) => Promise<ConversationRecord | undefined>

// Gives the Conversation with this id a new title, through the Assistant API, and gives back the Conversation as the
// API lists it now. Throws if the request fails.
export type RenameConversation = (conversationId: string, title: string) => Promise<ConversationEntry>

// Deletes the Conversation with this id, its Turns and its Workspace, through the Assistant API. Throws if the request
// fails.
export type DeleteConversation = (conversationId: string) => Promise<void>

// The Assistant API refuses what it was asked, as it was asked: a Question with no text, an empty title, an Edit that
// names no Widget it has. Over HTTP, a `400`.
export class Refused extends Error {}

// The Assistant API does not know the Conversation or the Workspace it was asked about. Over HTTP, a `404`.
export class NotFound extends Error {}

// The Assistant API refuses an Edit because the Workspace changed while it was being made, so it was made on a state
// that is out of date. Over HTTP, a `409`.
export class Outdated extends Error {}

// Everything the Assistant asks of the Assistant API.
export type AssistantApi = {
  ask: Ask
  editWorkspace: EditWorkspace
  listConversations: ListConversations
  getConversation: GetConversation
  renameConversation: RenameConversation
  deleteConversation: DeleteConversation
}
