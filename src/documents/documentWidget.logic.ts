import { Refused, type Widget } from '../assistant/assistant.logic'
import type { ServedAction, ServedWidget, Shown, WidgetAction, WidgetDeclaration } from '../assistant/widget.logic'
import { reading, referenceTo, type Document, type DocumentReference, type DocumentScreen } from './document.logic'
import { documentAnswer, type DocumentNeeds } from './documentAnswer.logic'
// How the model is to use the Document Widget's tools, in a file of its own so it can be edited without touching code.
import guidance from './documentWidgetGuidance.logic.md?raw'

// The Document Widget's whole state: the one document open in the Workspace, as a reference: never its text.
export type DocumentWidgetState = { widget: 'document'; document: DocumentReference }

// What the assistant's reading a document out of sight gives: the document whole, text and all, which only the model
// is told. The Workspace never holds it; the Conversation keeps it as it is, text and all, among the states the
// assistant has seen, on the server only.
export type ReadDocumentState = { widget: 'document'; document: Document }

// Which documents the assistant has found in a Conversation, given every state of a Widget it has seen there, oldest
// first: the rule the app hands Documents, so that it is written, and changed, in one place
// (src/shell/foundDocuments.logic.ts).
export type FoundIn = (seen: readonly Widget[]) => Pick<Document, 'id' | 'title'>[]

// The Widget's state, read as the Document Widget's: the Assistant hands back what this declaration gave it.
const documentOf = (state: Partial<Widget>) => state as Partial<DocumentWidgetState>
// The document a state of reading gave.
const readOf = (state: Widget) => (state as ReadDocumentState).document

// Document is a Widget by this declaration: the assistant can open a document in the Workspace, in place of what it
// showed, or read it out of sight, a Lookup, to answer from its whole text. Its one action is `open` of the Document
// Screen (document.logic.ts), described in words the model reads; the user has no way to close it or go back, so
// `close` is not among them.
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
      looksUp: {
        tool: 'read_document',
        description:
          "Read a document's whole text, to answer from it. Only a document found in this conversation, by its id. " +
          'Only you see its text: the user sees that you read it, and the Workspace does not change.',
      },
    },
  } satisfies Partial<Record<Exclude<keyof DocumentScreen, 'state' | 'opened'>, WidgetAction>>,
  proposes: (proposed) => `The assistant wants to open '${documentOf(proposed).document?.title}'`,
  applies: (proposed) => ({ widget: 'document', document: documentOf(proposed).document?.id }),
} satisfies WidgetDeclaration

// Document as the app's own Assistant API serves it, reading documents as the app gives it, with the Dev switches of
// the request being answered, and opening or reading only those the app's rule says the assistant has found
// (`found`). Opening or reading one fails while `documents.fails` is on. The user has nothing to Edit: its Edit is how
// they apply the assistant's Proposal to open a document.
export function servedDocumentWidget(needs: DocumentNeeds & { found: FoundIn }): ServedWidget {
  // The document with this id whole, as reading it gives it. Reading one no document has the id of is refused.
  const read = async (id: string): Promise<ReadDocumentState> => {
    const document = await documentAnswer(id, needs)
    if (!document) throw new Refused(`No document has the id ${id}`)
    return { widget: 'document', document }
  }
  // The document with this id, as the Widget's state: a reference to what reading it gives.
  const opened = async (id: string): Promise<DocumentWidgetState> => ({
    widget: 'document',
    document: referenceTo((await read(id)).document),
  })
  // Taking an action on the document with the id among the model's arguments (`taking`), only if the assistant has
  // found it; or else what the model is told: that it hasn't found it, so nothing was `done`.
  const onlyFound =
    (taking: (id: string) => Promise<Widget>, done: 'opened' | 'read'): ServedAction['take'] =>
    (args, seen) => {
      const id = idIn(args)
      if (!id) return undefined
      if (!needs.found(seen).some((document) => document.id === id)) return notFound(id, done)
      return () => taking(id)
    }
  // The title of the document with the id among the model's arguments, which the assistant has found.
  const titleIn = (args: Record<string, unknown>, seen: readonly Widget[]) =>
    needs.found(seen).find((document) => document.id === idIn(args))?.title
  return {
    ...documentWidget,
    guidance,
    actions: {
      open: {
        ...documentWidget.actions.open,
        take: onlyFound(opened, 'opened'),
        shows: { ...documentWidget.actions.open.shows, told: shownDocument },
        looksUp: {
          ...documentWidget.actions.open.looksUp,
          take: onlyFound(read, 'read'),
          running: (args, seen) => `Reading '${titleIn(args, seen)}'`,
          failed: (args, seen) => `Couldn't read '${titleIn(args, seen)}'`,
          done: (state) => ({ title: `Read '${readOf(state).title}'` }),
          told: (state) => (state ? wholeText(readOf(state)) : readFailed),
        },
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

// What the model is told when it opens or reads a document it has not found in this Conversation.
export const notFound = (id: string, done: 'opened' | 'read'): string =>
  `Not ${done}: you haven't found a document with the id ${id} in this conversation, so nothing was ${done}. Tell ` +
  "the user you haven't found that document, and offer to search for it."

// What the model is told of the document it read: its whole text.
const wholeText = ({ title, body }: Document): string =>
  `The whole text of "${title}", which only you see:\n\n${body.text}`

// What the model is told when the document it read couldn't be.
const readFailed =
  "The document couldn't be read: reading documents is not working right now, so nothing was read. Do not try " +
  "again: tell the user you couldn't read it, and answer as best you can without it."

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
