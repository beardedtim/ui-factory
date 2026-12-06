import type { ModelTool } from './askModel.logic'
import type { Widget, WorkspaceEdit } from './assistant.logic'

// What a feature declares to be a Widget, which the assistant can open in the Workspace. The Assistant knows a Widget
// only by its declaration, which the shell hands it: the server's wiring hands the app's own Assistant API each Widget
// as it is served to the user, with only the actions their Manifest lets the assistant take, and the one provider
// hands the Assistant's Sessions each Widget the app has, with what draws it (useAssistant.session.tsx). Adding a
// Widget is writing its declaration and handing it over in those two places.
export type WidgetDeclaration = {
  // The Widget's name: in the Assistant API's Events and Edits, and the feature the Manifest turns on.
  name: string
  // The Workspace's heading while the Widget is open.
  title: string
  // Each action of the Widget's Screen the assistant may take, by the action's name on the Screen. These are all the
  // assistant's tools for the Widget: it can do nothing there a person could not do by hand.
  actions: Record<string, WidgetAction>
  // The Proposal's wording: what the assistant wants to change, given the state it proposes.
  proposes: (proposed: Widget) => string
  // The Edit that makes a proposed state the user's own: the part of the Widget the user sets.
  applies: (proposed: Widget) => WorkspaceEdit
}

// One action of a Widget's Screen, described in words the model reads: the arguments it takes, as a JSON Schema; if
// the assistant may take it in the Workspace, for the user to see, the tool that does; and, if it may take it out of
// sight, the tool that does, a Lookup, which reads what the Widget would show, or the whole of what its state refers
// to. An action has at least one of the two.
export type WidgetAction = { parameters: ModelTool['parameters']; shows?: ToolWords; looksUp?: ToolWords }

// A tool as the model reads it: its name, and what it does.
export type ToolWords = { tool: string; description: string }

// What became of an action the assistant took in the Workspace: the Widget shows the state it gave; the state is
// offered as a Proposal, as the user changed the Widget last; or the action could not be taken. (An action refused
// because the assistant already showed something in the Reply is worded by the Assistant, for every Widget alike.)
export type Shown = { outcome: 'shown' | 'proposed'; state: Widget } | { outcome: 'failed' }

// A Widget as the app's own Assistant API serves it: its declaration, with what each action does and how the model is
// told of it.
export type ServedWidget = WidgetDeclaration & {
  actions: Record<string, ServedAction>
  // How the model is to use the Widget's tools, added to the system prompt while the Widget is on.
  guidance?: string
  // What the Workspace shows while this Widget is open, in words the model reads, from the Context snapshot.
  seen: (snapshot: Partial<Widget>) => string
  // The Widget's state once the user sets this part of it, given the Widget the Workspace holds (`kept`), or nothing if
  // it is no part of the Widget. Fails if the Edit cannot be made.
  edit: (edit: WorkspaceEdit, kept: Widget) => Promise<Widget> | undefined
}

// An action as the app's own Assistant API takes it for the assistant.
export type ServedAction = WidgetAction & {
  // How to take the action with these arguments, as the model gave them, given every state of a Widget the assistant
  // has seen in this Conversation, oldest first (`seen`): each its Workspace showed, whoever changed it, and each the
  // assistant's Lookups found and its Proposals offered; or what the model is told if the action may not be taken with
  // them, such as showing what it may not show yet; or nothing if they are not its arguments. Taken, it gives the
  // Widget's whole state, or fails if it cannot be taken.
  take: (args: Record<string, unknown>, seen: readonly Widget[]) => (() => Promise<Widget>) | string | undefined
  // `told`: what the model is told became of the action.
  shows?: ToolWords & { told: (shown: Shown) => string }
  // The Step a Lookup shows, worded for the UI to show as it is: `running` and `failed` from the action's arguments and
  // every state of a Widget the assistant has seen in the Conversation, `done` from the state it gave, with what it
  // found, one line each. `told`: what the model is told it found, or, without a state, that it failed. `take`, if
  // given, takes the action out of sight in place of the action's own, as the action's does: such as reading the whole
  // text of what the Widget's state only refers to, which the Workspace never holds.
  looksUp?: ToolWords & {
    take?: ServedAction['take']
    running: (args: Record<string, unknown>, seen: readonly Widget[]) => string
    failed: (args: Record<string, unknown>, seen: readonly Widget[]) => string
    done: (state: Widget) => { title: string; detail?: string[] }
    told: (state: Widget | undefined) => string
  }
}
