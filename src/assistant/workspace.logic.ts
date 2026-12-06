import type { AssistantEvent, OpenWorkspace, Proposal, Workspace, WorkspaceProposal, WorkspaceUpdate } from './assistant.logic'

// The Workspace as the Assistant API kept it, if it holds one of the Widgets declared, by name; or else nothing.
export const declaredWorkspace = (workspace: Workspace, declared: readonly string[]): Workspace =>
  workspace && declared.includes(workspace.widget) ? workspace : undefined

// The Workspace once the assistant sends this Event: an update for one of the Widgets declared, by name, replaces the
// Widget in the Workspace's one spot, with the whole state and at the version the API gives it. An update for a Widget
// that is not declared, and any other Event, change nothing.
export function updateWorkspace(workspace: Workspace, event: AssistantEvent, declared: readonly string[]): Workspace {
  if (event.type !== 'workspace.update' || !declared.includes(event.widget)) return workspace
  return opened(event)
}

// The open Proposal once the assistant sends this Event: a Proposal for one of the Widgets declared, by name, replaces
// any earlier one. A Proposal for a Widget that is not declared, and any other Event, change nothing.
export function receiveProposal(
  proposal: Proposal | undefined,
  event: AssistantEvent,
  declared: readonly string[],
): Proposal | undefined {
  if (event.type !== 'workspace.proposal' || !declared.includes(event.widget)) return proposal
  return carried(event) as Proposal
}

// The Workspace a workspace.update carries: its id, its version, and the Widget's whole state.
export const opened = (event: WorkspaceUpdate) => carried(event) as OpenWorkspace

// What a Workspace Event carries: everything but its type.
const carried = (event: WorkspaceUpdate | WorkspaceProposal) =>
  Object.fromEntries(Object.entries(event).filter(([key]) => key !== 'type'))
