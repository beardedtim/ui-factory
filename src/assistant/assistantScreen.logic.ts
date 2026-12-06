import type { Conversation, Widget, WorkspaceEdit } from './assistant.logic'

// The Workspace as the Assistant Screen shows it: the heading its Widget's declaration gives it, and what the Widget's
// own Session and View need to show the Widget there, as on a page of its own: its whole `state`, as the assistant
// sent it or the user applied its Proposal, and `edit`, the user's own Edit of it, which goes to the Assistant API and
// gives the Widget's state as the API holds it then. `sent` numbers the Widget each time it starts afresh, because the
// assistant opened or changed it or the user applied its Proposal, so whoever shows the Widget starts afresh with it;
// `opened` counts the times the assistant did, so whoever shows the Workspace can bring it into view each time.
// Nothing until the assistant opens a Widget.
export type WorkspaceScreen =
  | { title: string; state: Widget; edit: (edit: WorkspaceEdit) => Promise<Widget>; sent: number; opened: number }
  | undefined

// The Assistant Screen: one Conversation with the assistant, its Reply shown as it arrives, the Workspace beside it,
// and the assistant's open Proposal, if any, the latest one since the last Question, worded as its Widget's
// declaration words it; and the actions a person can take on them.
export type AssistantScreen = {
  conversation: Conversation
  workspace: WorkspaceScreen
  proposal: string | undefined
  ask: (question: string) => void
  stop: () => void
  retry: () => void
  apply: () => Promise<void>
  dismiss: () => void
}

// What each action of the Assistant Screen does, in words, for whoever acts on the Screen without seeing it.
export const assistantActions = {
  ask: 'Asks the assistant a Question, which starts a Turn and closes the open Proposal. Sends nothing for an empty Question, or while a Reply is pending.',
  stop: 'Stops the pending Reply, which stays where it was.',
  retry: 'Asks the last Question again, in place, if no Reply came or its stream broke.',
  apply: "Makes the open Proposal the user's own Edit of the Widget. The Proposal goes once the Assistant API has applied it, and stays if that fails.",
  dismiss: 'Drops the open Proposal, leaving the Widget as it is.',
} satisfies Record<Exclude<keyof AssistantScreen, 'conversation' | 'workspace' | 'proposal'>, string>

// One Conversation in History: its title, its Address, and whether it is the one on screen.
export type HistoryLink = { id: string; title: string; href: string; current: boolean }

// The history's Screen: the user's Conversations as the Assistant API lists them, newest first, or that they are
// loading or failed to load; the Address of a new Conversation; whether the last rename or delete failed, until the
// next one is saved; and the actions a person can take on them.
export type HistoryScreen = {
  state: { kind: 'loading' } | { kind: 'failed' } | { kind: 'loaded'; conversations: HistoryLink[] }
  newHref: string
  changeFailed: boolean
  retry: () => void
  open: (conversationId?: string) => void
  rename: (conversationId: string, title: string) => Promise<void>
  delete: (conversationId: string) => Promise<void>
}

// What each action of the history's Screen does, in words, for whoever acts on the Screen without seeing it.
export const historyActions = {
  retry: 'Lists the Conversations again, after they failed to load.',
  open: 'Goes to the Conversation with this id, or to a new, empty Conversation without one.',
  rename: 'Gives the Conversation with this id a new title, shown once the Assistant API confirms it. An empty title keeps the old one.',
  delete: 'Deletes the Conversation with this id, its Turns and its Workspace, for good. Deleting the one on screen goes to a new Conversation.',
} satisfies Record<Exclude<keyof HistoryScreen, 'state' | 'newHref' | 'changeFailed'>, string>
