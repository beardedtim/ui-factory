import type { AssistantEvent, OpenWorkspace, Widget, WorkspaceProposal, WorkspaceUpdate } from './assistant.logic'
import type { ModelMessage, ModelTool } from './askModel.logic'
import type { ModelTurn } from './modelInput.logic'
import type { ServedAction, ServedWidget } from './widget.logic'

// What writes the assistant's Replies, such as the mock assistant's script or a model: given a Question, the Turns
// before it in its Conversation, each with the messages the Engine kept for it, the Workspace snapshot the Question
// carries, what a model is told besides (`briefing`: how to use each Widget that is on, and what the Workspace shows),
// the tools of this Reply, and a signal that aborts when the user stops the Reply, it gives the Reply's Events as they
// are made, from message.start to message.end, and, before message.end, any messages to keep with the Turn. It acts on
// a Widget only with the tools it is given. It throws if it cannot begin the Reply. Every Engine keeps the Contract in
// engine.logic.contract.ts.
export type Engine = (reply: {
  question: string
  turns: readonly ModelTurn[]
  workspace: WorkspaceSnapshot
  briefing: readonly string[]
  tools: readonly ReplyTool[]
  signal: AbortSignal
}) => Promise<AsyncIterable<EngineEvent>>

// What a Workspace snapshot looks like on the wire: nothing until the assistant opens a Widget, then the Workspace's
// id, the version the user saw, and the Widget's whole state.
export type WorkspaceSnapshot = Partial<OpenWorkspace>

// What an Engine sends: the Reply's Events, and its own messages for the Turn, which the Assistant API keeps with it,
// privately, to give back to the Engine with the Turns after it; they never reach the UI.
export type EngineEvent = AssistantEvent | { type: 'model.messages'; messages: ModelMessage[] }

// One tool of a Reply: an action a Widget declares, as a model reads it, and the Widget it belongs to. Used with the
// arguments the model, or the script, gives, it sends the Events that show what it does, and gives back what came of
// it.
export type ReplyTool = ModelTool & {
  widget: string
  use: (args: Record<string, unknown>) => AsyncGenerator<AssistantEvent, Used>
}

// What came of using a tool: what the model is told, whether the use counts towards the Reply's Steps, and the state
// the Widget's action gave, if it gave one.
export type Used = { told: string; counted: boolean; state?: Widget }

// What the model is told when it uses a tool the Reply does not have, or with arguments that are not the tool's.
export const noSuchTool = (name: string, tools: readonly string[]): string =>
  [
    `There is no tool "${name}" that takes these arguments.`,
    ...(tools.length > 0 ? [`Use ${tools.join(' or ')}, with the arguments it asks for.`] : []),
  ].join(' ')

// What the model is told besides the system prompt: how to use each of these Widgets, and what the Workspace shows, if
// the Context snapshot holds one of them.
export const briefing = (widgets: readonly ServedWidget[], workspace: WorkspaceSnapshot): string[] =>
  [
    ...widgets.map(({ guidance = '' }) => guidance.trim()),
    widgets.find(({ name }) => name === workspace.widget)?.seen(workspace) ?? '',
  ].filter(Boolean)

// What the model is told when it shows a second time in one Reply, whichever Widgets the two are.
export const alreadyShown =
  'Not shown: you already showed something in the Workspace in this answer, and it shows only one thing at a time. ' +
  'Do not try again: tell the user you can show only one thing at a time, and answer them.'

// The tools of one Reply: for each action these Widgets declare, the tool that looks up, then the tool that shows,
// each if the action has one, each given every state of a Widget the assistant has seen in the Conversation so far
// (`seen`), to which each adds the state it gives, whether it looked it up, showed it or proposed it. The rules are
// the same for every Widget, and written here once:
// - A Lookup takes the action out of sight, as a Step, worded by the Widget, and never changes the Workspace: the
//   Widget may take it its own way out of sight, such as reading what its state only refers to.
// - Showing takes the action for the user to see: `show` gives the Workspace Event that puts the state it gave in the
//   Workspace, or proposes it. The Workspace has one spot, so the assistant shows at most once per Reply, whichever
//   Widget: a second time is refused, and the Workspace keeps the first.
// - An action the Widget will not take with these arguments shows no Step and changes nothing: the model is told why.
// - Every use counts towards the Reply's Steps, but the one that changed the Workspace or proposed to.
export function replyTools(
  widgets: readonly ServedWidget[],
  show: (state: Widget) => WorkspaceUpdate | WorkspaceProposal,
  seen: Widget[] = [],
): ReplyTool[] {
  const names = widgets.flatMap(({ actions }) =>
    Object.values(actions).flatMap(({ shows, looksUp }) =>
      [looksUp?.tool, shows?.tool].filter((tool) => tool !== undefined),
    ),
  )
  const misused = (tool: string): Used => ({ told: noSuchTool(tool, names), counted: true })
  let showed = false

  const lookingUp = (widget: string, { parameters, take }: ServedAction, looksUp: NonNullable<ServedAction['looksUp']>): ReplyTool => ({
    name: looksUp.tool,
    description: looksUp.description,
    parameters,
    widget,
    async *use(args) {
      const taken = (looksUp.take ?? take)(args, seen)
      if (!taken) return misused(looksUp.tool)
      if (typeof taken === 'string') return { told: taken, counted: true }
      const id = crypto.randomUUID()
      yield { type: 'step.start', id, title: looksUp.running(args, seen) }
      let state: Widget
      try {
        state = await taken()
      } catch {
        yield { type: 'step.end', id, title: looksUp.failed(args, seen), failed: true }
        return { told: looksUp.told(undefined), counted: true }
      }
      // Seen as the Lookup gave it, whole: even all of a text the Workspace only refers to. `seen` stays on the server,
      // with the Conversation, and is never sent to the user.
      seen.push(state)
      yield { type: 'step.end', id, ...looksUp.done(state) }
      return { told: looksUp.told(state), counted: true, state }
    },
  })

  const showing = (
    widget: string,
    { parameters, take }: ServedAction,
    shows: NonNullable<ServedAction['shows']>,
  ): ReplyTool => ({
    name: shows.tool,
    description: shows.description,
    parameters,
    widget,
    async *use(args) {
      if (showed) return { told: alreadyShown, counted: true }
      const taken = take(args, seen)
      if (!taken) return misused(shows.tool)
      if (typeof taken === 'string') return { told: taken, counted: true }
      let state: Widget
      try {
        state = await taken()
      } catch {
        return { told: shows.told({ outcome: 'failed' }), counted: true }
      }
      showed = true
      seen.push(state)
      const event = show(state)
      yield event
      return { told: shows.told({ outcome: event.type === 'workspace.update' ? 'shown' : 'proposed', state }), counted: false, state }
    },
  })

  return widgets.flatMap(({ name, actions }) =>
    Object.values(actions).flatMap((action) => [
      ...(action.looksUp ? [lookingUp(name, action, action.looksUp)] : []),
      ...(action.shows ? [showing(name, action, action.shows)] : []),
    ]),
  )
}
