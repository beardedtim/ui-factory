import { Refused, type Widget } from '../assistant/assistant.logic'
import type { ServedWidget, Shown, WidgetAction, WidgetDeclaration } from '../assistant/widget.logic'
import { reading, referenceTo, type Document, type DocumentReference, type DocumentScreen } from './document.logic'
import { documentAnswer, type DocumentNeeds } from './documentAnswer.logic'
// How the model is to use the Document Widget's tool, in a file of its own so it can be edited without touching code.
import guidance from './documentWidgetGuidance.logic.md?raw'

// The Document Widget's whole state: the one document open in the Workspace, as a reference: never its text.
export type DocumentWidgetState = { widget: 'document'; document: DocumentReference }

// Which documents the assistant has found in a Conversation, given every state of a Widget it has seen there, oldest
// first: the rule the app hands Documents, so that it is written, and changed, in one place
// (src/shell/foundDocuments.logic.ts).
export type FoundIn = (seen: readonly Widget[]) => Pick<Document, 'id' | 'title'>[]

// The Widget's state, read as the Document Widget's: the Assistant hands back what this declaration gave it.
const documentOf = (state: Partial<Widget>) => state as Partial<DocumentWidgetState>

// Document is a Widget by this declaration: the assistant can open a document in the Workspace, in place of what it
// showed. Its one action is `open` of the Document Screen (document.logic.ts), described in words the model reads; the
// user has no way to close it or go back, so `close` is not among them.
export const documentWidget = {
  name: 'document',
  title: 'Document',
  actions: {
    open: {
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The id of a document found in this conversation, such as "9".' },
        },
        required: ['id'],
      },
      shows: {
        tool: 'open_document',
        description:
          'Open a document in the Workspace beside the chat, in place of what it shows, so the user reads it whole. ' +
          'Only a document found in this conversation, by its id. Only once per answer.',
      },
    },
  } satisfies Partial<Record<Exclude<keyof DocumentScreen, 'state' | 'opened'>, WidgetAction>>,
  proposes: (proposed) => `The assistant wants to open '${documentOf(proposed).document?.title}'`,
  applies: (proposed) => ({ widget: 'document', document: documentOf(proposed).document?.id }),
} satisfies WidgetDeclaration

// Document as the app's own Assistant API serves it, reading documents as the app gives it, with the Dev switches of
// the request being answered, and opening only those the app's rule says the assistant has found (`found`). Opening
// one fails while `documents.fails` is on. The user has nothing to Edit: its Edit is how they apply the assistant's
// Proposal to open a document.
export function servedDocumentWidget(needs: DocumentNeeds & { found: FoundIn }): ServedWidget {
  // The document with this id, as the Widget's state. Opening one no document has the id of is refused.
  const opened = async (id: string): Promise<DocumentWidgetState> => {
    const document = await documentAnswer(id, needs)
    if (!document) throw new Refused(`No document has the id ${id}`)
    return { widget: 'document', document: referenceTo(document) }
  }
  return {
    ...documentWidget,
    guidance,
    actions: {
      open: {
        ...documentWidget.actions.open,
        take: (args, seen) => {
          const id = idIn(args)
          if (!id) return undefined
          if (!needs.found(seen).some((document) => document.id === id)) return notFound(id)
          return () => opened(id)
        },
        shows: { ...documentWidget.actions.open.shows, told: shownDocument },
      },
    },
    seen: (snapshot) => {
      const { document } = documentOf(snapshot)
      return document ? `The Workspace beside the chat shows a document. ${reading(document)}` : ''
    },
    edit: ({ document }) => (typeof document === 'string' ? opened(document) : undefined),
  }
}

// The document seen open in a state of the Document Widget; none for another Widget's.
export const documentSeenOpen = (state: Widget): Pick<Document, 'id' | 'title'>[] => {
  const { document } = documentOf(state)
  return state.widget === documentWidget.name && document ? [{ id: document.id, title: document.title }] : []
}

// The id among a tool's arguments, as the model gave it: trimmed, and empty if it gave none.
const idIn = (args: Record<string, unknown>): string => (typeof args.id === 'string' ? args.id.trim() : '')

// What the model is told when it opens a document it has not found in this Conversation.
export const notFound = (id: string): string =>
  `Not opened: you haven't found a document with the id ${id} in this conversation, so nothing was opened. Tell the ` +
  "user you haven't found that document, and offer to search for it."

// What the model is told became of the document it opened.
function shownDocument(shown: Shown): string {
  if (shown.outcome === 'failed')
    return (
      "The document couldn't be opened: reading documents is not working right now, so nothing was opened. Tell the " +
      "user you couldn't open it, and answer without it."
    )
  const { document } = documentOf(shown.state)
  if (!document) return ''
  if (shown.outcome === 'shown')
    return `The Workspace now shows the document, in place of what it showed before. ${reading(document)}`
  return (
    'Not opened: the user changed the Workspace themselves while you were answering, so it still shows what they ' +
    `chose. Opening "${document.title}" is offered to them as a suggestion they can apply or dismiss: tell them so, ` +
    'and do not say the Workspace shows it.'
  )
}
