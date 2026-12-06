// One of the organisation's documents. Search finds them; Documents shows one whole.
export type Document = {
  id: string
  title: string
  // What kind of document it is, for example "Policy" or "Report".
  type: string
  // A few sentences on what the document is about, written with it.
  summary: string
  body: DocumentBody
}

// A document as another feature's state refers to it, such as the one open in Search as a Widget: everything but its
// text, which is read only to show it.
export type DocumentReference = Omit<Document, 'body'>

// The reference to a document, leaving its text out.
export const referenceTo = ({ id, title, type, summary }: Document): DocumentReference => ({ id, title, type, summary })

// What the assistant is told of the document the user is reading: its title and summary, never its text.
export const reading = ({ title, summary }: DocumentReference): string => `Reading Document: "${title}". ${summary}`

// What the mock assistant says the document the user is reading is about, from the reference to it.
export const about = ({ title, type, summary }: DocumentReference): string =>
  `You're reading **${title}** (${type}). ${summary}`

// The words a person names a document by, as they asked for it: in lower case, without "the".
export const wordsOf = (asked: string): string[] =>
  asked.toLowerCase().split(/\s+/).filter((word) => word && word !== 'the')

// The first of these documents whose title has every word a person named it by.
export const titled = <Named extends Pick<Document, 'id' | 'title'>>(asked: string, among: readonly Named[]) =>
  among.find(({ title }) => wordsOf(asked).every((word) => title.toLowerCase().includes(word)))

// A document's whole text, in its format: markdown today. Another format, such as PDF, is another member here, and a
// way to draw it in DocumentText.view.tsx.
export type DocumentBody = { format: 'markdown'; text: string }

// What a Documents session tells the user about the document open in it, each with the open document's id: none
// open, loading it, showing it, that no document has its id, or that it couldn't be loaded.
export type DocumentState =
  | { kind: 'closed' }
  | { kind: 'loading'; id: string }
  | { kind: 'shown'; id: string; document: Document }
  | { kind: 'missing'; id: string }
  | { kind: 'failed'; id: string }

// The Document Screen: the Document state, the id of the document open in it, and the actions a person can take on it.
export type DocumentScreen = {
  state: DocumentState
  // The id of the document open, whether it is loading, shown, missing or failed; none when no document is open.
  opened: string | undefined
  open: (id: string) => void
  close: () => void
  retry: () => void
}

// What each action of the Document Screen does, in words, for whoever acts on the Screen without seeing it.
export const documentActions = {
  open: 'Opens the document with this id, in place of the one open before.',
  close: 'Closes the open document, so none is open.',
  retry: 'Loads the open document again, after loading it failed.',
} satisfies Record<Exclude<keyof DocumentScreen, 'state' | 'opened'>, string>

// What a Documents session shows for the document open in it, if any, given the document as loaded (`null` when no
// document has its id), if it has arrived yet, and whether loading it failed. Until it arrives, it is loading.
export function documentState(
  id: string | undefined,
  { result, failed }: { result?: Document | null; failed: boolean },
): DocumentState {
  if (id === undefined) return { kind: 'closed' }
  if (failed) return { kind: 'failed', id }
  if (result === undefined) return { kind: 'loading', id }
  if (result === null) return { kind: 'missing', id }
  return { kind: 'shown', id, document: result }
}

// The id of the document open in a Documents session, whether it is loading, shown, missing or failed; none when
// closed.
export function openDocumentId(state: DocumentState): string | undefined {
  return state.kind === 'closed' ? undefined : state.id
}
