import type { AssistantEvent, Widget } from '../assistant/assistant.logic'
import { alreadyShown, type Used, type WorkspaceSnapshot } from '../assistant/engine.logic'
import { ran, replyEvents, type ScriptedReply, type ToolCall, type WidgetScript } from '../assistant/scriptEngine.logic'
import { about, titled, wordsOf, type Document } from './document.logic'
import { documentWidget, notFound, type DocumentWidgetState, type FoundIn, type ReadDocumentState } from './documentWidget.logic'

// The part of the mock assistant's script that tries the Document Widget, with the tools it declares. The app hands it
// the rule of which documents the assistant has found (`found`), and how to look documents up out of sight, by a word
// (`lookUp`), with another Widget's Lookup, which a Reply may not have. Whether the assistant may open or read a
// document is the Assistant API's to say, by the same rule over the whole Conversation: the script opens or reads what
// it thinks it found, and says what it is told.
// "show me the X" or "open the X", in any case, opens the document whose title has every word of X: one the
// Workspace shows as the Question is asked, or else the first that a Lookup of X's first word finds.
const openQuestion = /^(?:show\s+me|open)\s+the\s+(.+?)\??$/i
// "what does the X say?", in any case, reads the document X names, found as "open the X" finds it, out of sight, and
// answers with its first paragraph.
const readQuestion = /^what\s+does\s+the\s+(.+?)\s+say\??$/i
// "what does it say about X?", in any case, while a document is open, as the Document Widget or inside another Widget
// such as Search, reads it out of sight, and answers with its first line that has every word of X.
const detailQuestion = /^what\s+does\s+it\s+say\s+about\s+(.+?)\??$/i
// "what is this about?" or "what is this?", in any case, while a document is open, says which it is, from its title
// and summary in the snapshot.
const aboutQuestion = /^what\s+is\s+this(?:\s+about)?\??$/i

const { shows, looksUp } = documentWidget.actions.open

// Opening this document, by its id: the tool that opens a document, and its arguments.
export const openingDocument = (id: string): ToolCall => ({ tool: shows.tool, args: { id } })

// What the script is handed by the app: the rule of what the assistant has found, and how to look documents up.
type DocumentScriptNeeds = { found: FoundIn; lookUp: (word: string) => ToolCall }

export const documentScript = (needs: DocumentScriptNeeds): WidgetScript => ({
  widget: documentWidget.name,
  replies(question, reply) {
    const wanted = openQuestion.exec(question)?.[1]
    if (wanted) return opening(wanted, needs, reply)
    const named = readQuestion.exec(question)?.[1]
    if (named) return reading(named, firstParagraph, needs, reply)
    const open = openIn(reply.workspace, needs.found)
    const detail = detailQuestion.exec(question)?.[1]
    if (detail && open) return reading(open.title, lineAbout(detail), needs, reply)
    const { widget, document } = reply.workspace as Partial<DocumentWidgetState>
    if (widget !== documentWidget.name || !document) return undefined
    if (aboutQuestion.test(question)) return replyEvents({ text: about(document), drops: reply.drops })
    return undefined
  },
})

// The document open in the Workspace as the Question is asked, as the Document Widget or inside another Widget: the
// snapshot's `document`, if the rule of what the assistant has found says the Workspace shows it.
function openIn(workspace: WorkspaceSnapshot, found: FoundIn): Pick<Document, 'id' | 'title'> | undefined {
  const { document } = workspace as { document?: Pick<Document, 'id'> }
  if (!workspace.widget || !document) return undefined
  return found([workspace as Widget]).find(({ id }) => id === document.id)
}

// The Reply to "open the X": it finds the document, then opens it, deciding whether the Workspace changes or the
// opening is proposed once the Reply has begun, and says what became of it; or says it hasn't found it.
async function* opening(words: string, needs: DocumentScriptNeeds, reply: ScriptedReply): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  const document = yield* finding(words, needs, reply)
  if (!document) {
    yield* replyEvents({ text: unfound(words, 'open'), drops: reply.drops, started: true })
    return
  }
  const { tool, args } = openingDocument(document.id)
  const [used, sent] = await ran(reply.tool(tool, args))
  yield* replyEvents({ text: opened(document, used), sent, drops: reply.drops, started: true })
}

// The Reply to a Question about what a document says: it finds the document, then reads it out of sight, in a Step,
// and answers with what `answer` takes from its text; or says it couldn't read it, or hasn't found it.
async function* reading(
  words: string,
  answer: (text: string) => string | undefined,
  needs: DocumentScriptNeeds,
  reply: ScriptedReply,
): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  const document = yield* finding(words, needs, reply)
  if (!document) {
    yield* replyEvents({ text: unfound(words, 'read'), drops: reply.drops, started: true })
    return
  }
  const used = yield* reply.tool(looksUp.tool, { id: document.id })
  yield* replyEvents({ text: read(document, answer, used), drops: reply.drops, started: true })
}

// The document whose title has every word of these: one the Workspace shows as the Question is asked, or else the
// first that a Lookup of the first word finds, out of sight, in a Step; or nothing if the Reply has no Lookup, or it
// found none.
async function* finding(
  words: string,
  { found, lookUp }: DocumentScriptNeeds,
  { workspace, tool, has }: ScriptedReply,
): AsyncGenerator<AssistantEvent, Pick<Document, 'id' | 'title'> | undefined> {
  const shown = workspace.widget ? [workspace as Widget] : []
  const inSight = titled(words, found(shown))
  if (inSight) return inSight
  const { tool: name, args } = lookUp(wordsOf(words)[0] ?? '')
  if (!has(name)) return undefined
  const { state } = yield* tool(name, args)
  return state && titled(words, found([state]))
}

// What the script says when it hasn't found the document it was asked to open or read.
const unfound = (words: string, doing: 'open' | 'read'): string =>
  `I haven't found "${words}" in this conversation. Search for it first, then I can ${doing} it.`

// What the script says of the document it read, from what the tool told it, as a model would: what `answer` takes
// from its text, or that it hasn't found it, or couldn't read it.
function read(
  { id, title }: Pick<Document, 'id' | 'title'>,
  answer: (text: string) => string | undefined,
  { state, told }: Used,
): string {
  if (state) return says((state as ReadDocumentState).document, answer)
  // Depends on the exact wording of `notFound`: the script reads what the model is told.
  if (told === notFound(id, 'read')) return `I haven't found **${title}** in this conversation.`
  return `I couldn't read **${title}**: reading documents isn't working right now, so I can only go by its title.`
}

// What the script says the document it read says, from what `answer` takes from its text.
function says({ title, body }: Document, answer: (text: string) => string | undefined): string {
  const said = answer(body.text)
  return said ? `**${title}** says: "${said}"` : `**${title}** doesn't say.`
}

// A text's first paragraph, on one line.
const firstParagraph = (text: string): string | undefined => text.trim().split(/\n\s*\n/)[0]?.replace(/\s+/g, ' ')

// The first line of a text that has every word of these, ignoring case, without the mark of a list item.
const lineAbout =
  (words: string) =>
  (text: string): string | undefined =>
    text
      .split('\n')
      .find((line) => wordsOf(words).every((word) => line.toLowerCase().includes(word)))
      ?.replace(/^\s*(?:[-*]|\d+\.)\s+/, '')
      .trim()

// What the script says became of the document it opened, from what the tool told it, as a model would.
function opened({ id, title }: Pick<Document, 'id' | 'title'>, { state, told }: Used): string {
  if (state) return `Here's **${title}**.`
  // Depends on the exact wording of `alreadyShown` and `notFound`: the script reads what the model is told.
  if (told === alreadyShown) return `I can show only one thing at a time: ask me again to open **${title}**.`
  if (told === notFound(id, 'opened')) return `I haven't found **${title}** in this conversation.`
  return `I couldn't open **${title}**: reading documents isn't working right now.`
}
