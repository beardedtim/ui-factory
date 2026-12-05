import type { Document } from './search'

// What the Assistant API sends back for a Question, one Event at a time (see .docs/adr/0001-assistant-api.md).
export type AssistantEvent =
  // The API made a new Conversation for this Question, the first in it; sent before anything else.
  | ConversationStart
  // A Reply begins.
  | { type: 'message.start'; id: string }
  // More text for the Reply that began.
  | { type: 'text.delta'; text: string }
  // The Reply is complete.
  | { type: 'message.end' }
  // The assistant could not answer; no more Events follow.
  | { type: 'error'; message: string }
  // The assistant opens or changes the Widget in the Workspace, sending the Workspace's whole state.
  | WorkspaceUpdate
  // The assistant wants to change the Widget, but the user changed it while the assistant was replying, so the API
  // kept the user's state and sends the assistant's change as a Proposal instead.
  | WorkspaceProposal

// The whole state of the Widget in the Workspace, as the Assistant API holds it, named by `widget`. Search: its Query
// and the documents the Query found.
export type Widget = { widget: 'search'; query: string; results: Document[] }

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

// The user's own change to the Widget in the Workspace, named by `widget`. Search: a new Query.
export type WorkspaceEdit = { widget: 'search'; query: string }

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

// A Question the user asked and the assistant's Reply to it, so far.
export type Turn = {
  question: string
  reply: string
  // thinking: the Reply has not begun yet. replying: the Reply is arriving, `reply` so far. answered: the Reply is
  // complete. stopped: the user stopped the Reply where it was. interrupted: the stream broke after the Reply began,
  // `reply` as far as it came. failed: no Reply came.
  status: 'thinking' | 'replying' | 'answered' | 'stopped' | 'interrupted' | 'failed'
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
  turns: { question: string; reply: string }[]
  workspace: Workspace
}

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

// Everything the Assistant asks of the Assistant API.
export type AssistantApi = {
  ask: Ask
  editWorkspace: EditWorkspace
  listConversations: ListConversations
  getConversation: GetConversation
  renameConversation: RenameConversation
  deleteConversation: DeleteConversation
}
