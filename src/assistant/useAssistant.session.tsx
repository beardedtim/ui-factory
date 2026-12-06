import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import type {
  AssistantApi,
  AssistantEvent,
  Conversation,
  ConversationEntry,
  ConversationRecord,
  Proposal,
  Workspace,
  WorkspaceEdit,
} from './assistant.logic'
import type { AssistantScreen, WorkspaceScreen } from './assistantScreen.logic'
import {
  ask as addQuestion,
  canAsk,
  canRetry,
  endsReply,
  kept,
  receive,
  retry as askAgain,
  stop as stopReply,
  streamEnded,
} from './conversation.logic'
import type { WidgetDeclaration } from './widget.logic'
import { declaredWorkspace, receiveProposal, updateWorkspace } from './workspace.logic'

// A Widget as the Assistant's Sessions are handed it: its declaration, and `show`, which draws it in the Workspace with
// the Widget's own Session and View, given what the Workspace part of the Assistant Screen holds for them.
export type ShownWidget = WidgetDeclaration & { show: (widget: WidgetProps) => ReactNode }
export type WidgetProps = Pick<NonNullable<WorkspaceScreen>, 'state' | 'edit'>

const AssistantApiContext = createContext<AssistantApi | undefined>(undefined)
const WidgetsContext = createContext<readonly ShownWidget[]>([])

// What every Assistant session below it is handed: the Assistant API it talks to (the one the server's settings name in
// the app, a Fake in stories and tests), and the Widgets the assistant may open in the Workspace, which are all the
// Widgets the Assistant knows.
export function AssistantOutside({
  assistantApi,
  widgets,
  children,
}: {
  assistantApi: AssistantApi
  widgets: readonly ShownWidget[]
  children: ReactNode
}) {
  return (
    <AssistantApiContext value={assistantApi}>
      <WidgetsContext value={widgets}>{children}</WidgetsContext>
    </AssistantApiContext>
  )
}

// What draws the Widget of this name in the Workspace, if the Assistant was handed it.
export const useShownWidget = (name: string | undefined): ShownWidget['show'] | undefined =>
  use(WidgetsContext).find((widget) => widget.name === name)?.show

// The Assistant API the Assistant's sessions talk to.
export function useAssistantApi(): AssistantApi {
  const assistantApi = use(AssistantApiContext)
  if (!assistantApi) throw new Error("The Assistant's sessions need an AssistantOutside above them")
  return assistantApi
}

// One Assistant session: one Conversation with the assistant, and its Workspace, as the live Assistant Screen. It
// carries on the Conversation `from` as the Assistant API kept it; without one it starts empty, and the API makes the
// Conversation on its first Question, which `onStart` hears of, also when the session is gone by then. Once it is
// gone, a Reply still arriving for it changes nothing, but is not stopped.
//
// `ask(question)` sends nothing for an empty Question or while a Reply is pending, `stop()` cancels the pending Reply
// where it is, and `retry()` asks the last Question again if no Reply came or its stream broke. `apply()` makes the
// assistant's open Proposal, the latest one since the last Question, the user's own Edit, and `dismiss()` drops it.
//
// It knows only the Widgets it was handed: a Workspace Event for any other changes nothing. The Workspace part of the
// Screen holds what the Widget's own Session and View need to show it: the state the Widget starts afresh from each
// time the assistant sends it, and the user's Edit, which goes to the Assistant API, which keeps what it makes of it as
// the Widget's state, and answers with that.
export function useAssistant({
  from,
  onStart = () => {},
}: { from?: ConversationRecord; onStart?: (conversation: ConversationEntry) => void } = {}): AssistantScreen {
  const { ask, editWorkspace } = useAssistantApi()
  const widgets = use(WidgetsContext)
  const declared = widgets.map(({ name }) => name)
  const declaration = (name: string | undefined) => widgets.find((widget) => widget.name === name)
  // The Workspace the Assistant API kept, if its Widget is one the session was handed.
  const keptWorkspace = declaredWorkspace(from?.workspace, declared)
  const [conversation, setConversation] = useState<Conversation>(() => kept(from?.turns ?? []))
  // How many times the assistant has opened or changed the Widget.
  const [opened, setOpened] = useState(keptWorkspace ? 1 : 0)
  // The Widget as the assistant last sent it, or as the user applied the assistant's Proposal: the user's own Edits do
  // not change it. Numbered, so whoever shows the Widget starts afresh from each one.
  const [sent, setSent] = useState<{ widget: Workspace; number: number }>({ widget: keptWorkspace, number: 0 })
  const [proposal, setProposal] = useState<Proposal | undefined>(undefined)
  // The id of the Conversation, once the Assistant API made it, which each Question carries.
  const conversationId = useRef(from?.id)
  // The Workspace as the Assistant API holds it, which each Question carries: as the assistant last sent it, or as the
  // API answered the user's latest edit since.
  const held = useRef<Workspace>(keptWorkspace)
  // Whether the session is still on screen, so a Reply still arriving for it changes nothing once it is gone.
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  // Cancels the pending Reply's request.
  const stopping = useRef<AbortController>(undefined)
  // Counts the user's edits and the assistant's changes, so only an answer to the latest of them is kept.
  const changes = useRef(0)
  // The Widget starts afresh from this state, as the API holds it.
  const show = (widget: Workspace) => {
    held.current = widget
    changes.current += 1
    setSent(({ number }) => ({ widget, number: number + 1 }))
  }
  // A Workspace Event replaces the Widget, as the assistant sent it; a Proposal replaces any earlier one.
  const receiveWorkspace = (event: AssistantEvent) => {
    setProposal((open) => receiveProposal(open, event, declared))
    const widget = updateWorkspace(held.current, event, declared)
    if (widget === held.current) return
    setOpened((times) => times + 1)
    show(widget)
  }
  // Applies the Reply's Events to the last Turn and to the Workspace as they arrive, and stops reading once the Reply
  // is over or the user stopped it, so nothing the stream does later reaches the next Turn; a failed request fails the
  // Turn, and one that breaks during the Reply interrupts it. Once the session is gone, it still reads the Reply to its
  // end, changing nothing: only Stop cancels the request, so leaving the Conversation does not stop its Reply.
  const answer = async (question: string) => {
    const { signal } = (stopping.current = new AbortController())
    try {
      for await (const event of ask(question, held.current, conversationId.current, signal)) {
        if (signal.aborted) return
        if (event.type === 'conversation.start') onStart({ id: event.id, title: event.title })
        if (live.current) {
          if (event.type === 'conversation.start') conversationId.current = event.id
          setConversation((turns) => receive(turns, event))
          receiveWorkspace(event)
        }
        if (endsReply(event)) break
      }
    } catch {
      // The Turn fails, or is interrupted, once the Events stop, below.
    }
    // A stopped Reply is already over, and the next Turn may have begun.
    if (!signal.aborted) setConversation(streamEnded)
  }
  // The user's Edit of the Widget in the Workspace with this id, which the Assistant API applies and answers with the
  // Widget's whole state.
  const edit = async (workspaceId: string, change: WorkspaceEdit) => {
    const number = (changes.current += 1)
    const widget = await editWorkspace(workspaceId, change)
    if (number === changes.current) held.current = widget
    return widget
  }
  const shown = sent.widget
  const last = conversation.at(-1)
  return {
    conversation,
    workspace: shown && {
      title: declaration(shown.widget)?.title ?? '',
      state: shown,
      edit: (change) => edit(shown.id, change),
      sent: sent.number,
      opened,
    },
    ask: (question) => {
      if (!canAsk(conversation, question)) return
      setConversation((turns) => addQuestion(turns, question))
      setProposal(undefined)
      void answer(question.trim())
    },
    stop: () => {
      stopping.current?.abort()
      setConversation(stopReply)
    },
    retry: () => {
      if (!last || !canRetry(conversation)) return
      setConversation(askAgain)
      setProposal(undefined)
      void answer(last.question)
    },
    proposal: proposal && declaration(proposal.widget)?.proposes(proposal),
    // The Proposal goes once the API has made it the Widget's state; if the API fails, it stays to try again.
    apply: async () => {
      const applied = proposal && declaration(proposal.widget)?.applies(proposal)
      if (!applied) return
      const change = (changes.current += 1)
      const widget = await editWorkspace(proposal.id, applied).catch(() => undefined)
      if (!widget || change !== changes.current) return
      show(widget)
      setProposal((open) => (open === proposal ? undefined : open))
    },
    dismiss: () => setProposal(undefined),
  }
}
