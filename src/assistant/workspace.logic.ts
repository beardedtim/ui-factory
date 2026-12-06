import type { AssistantEvent, Proposal, Widget, Workspace, WorkspaceEdit } from './assistant.logic'

// The Widgets the Workspace has, by name, each taking the whole state the Assistant API sends for it. Add a Widget
// here; nothing else needs to change for its Events to reach it.
const widgets: Record<string, (state: Widget) => Widget> = {
  search: ({ query, results }) => ({ widget: 'search', query, results }),
}

const isKnown = (widget: string): boolean => Object.hasOwn(widgets, widget)

// The Workspace once the assistant sends this Event: an update for a Widget we have replaces the Widget in the
// Workspace's one spot, at the version the API gives it. An update for a Widget we do not have, and any other Event,
// change nothing.
export function updateWorkspace(workspace: Workspace, event: AssistantEvent): Workspace {
  if (event.type !== 'workspace.update' || !isKnown(event.widget)) return workspace
  return { id: event.id, version: event.version, ...widgets[event.widget](event) }
}

// The open Proposal once the assistant sends this Event: a Proposal for a Widget we have replaces any earlier one. A
// Proposal for a Widget we do not have, and any other Event, change nothing.
export function receiveProposal(proposal: Proposal | undefined, event: AssistantEvent): Proposal | undefined {
  if (event.type !== 'workspace.proposal' || !isKnown(event.widget)) return proposal
  return { id: event.id, ...widgets[event.widget](event) }
}

// The Edit that applies a Proposal as the user's own change: the part of the Widget the user sets. Search: its Query.
export const appliedEdit = ({ widget, query }: Proposal): WorkspaceEdit => ({ widget, query })
