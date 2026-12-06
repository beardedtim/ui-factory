import type { AssistantEvent, Widget } from '../assistant/assistant.logic'
import { alreadyShown, type Used } from '../assistant/engine.logic'
import { ran, replyEvents, type ScriptedReply, type ToolCall, type WidgetScript } from '../assistant/scriptEngine.logic'
import { about, titled, wordsOf, type Document } from './document.logic'
import { documentWidget, notFound, type DocumentWidgetState, type FoundIn } from './documentWidget.logic'

// The part of the mock assistant's script that tries the Document Widget, with the tool it declares. The app hands it
// the rule of which documents the assistant has found (`found`), and how to look documents up out of sight, by a word
// (`lookUp`), with another Widget's Lookup, which a Reply may not have. Whether the assistant may open a document is
// the Assistant API's to say, by the same rule over the whole Conversation: the script opens what it thinks it found,
// and says what it is told.
// "show me the X" or "open the X", in any case, opens the document whose title has every word of X: one the
// Workspace shows as the Question is asked, or else the first that a Lookup of X's first word finds.
const openQuestion = /^(?:show\s+me|open)\s+the\s+(.+?)\??$/i
// "what is this about?" or "what is this?", in any case, while a document is open, says which it is, from its title
// and summary in the snapshot.
const aboutQuestion = /^what\s+is\s+this(?:\s+about)?\??$/i

// Opening this document, by its id: the tool that opens a document, and its arguments.
export const openingDocument = (id: string): ToolCall => ({ tool: documentWidget.actions.open.shows.tool, args: { id } })

export const documentScript = ({ found, lookUp }: { found: FoundIn; lookUp: (word: string) => ToolCall }): WidgetScript => ({
  widget: documentWidget.name,
  replies(question, reply) {
    const wanted = openQuestion.exec(question)?.[1]
    if (wanted) return opening(wanted, { found, lookUp }, reply)
    const { widget, document } = reply.workspace as Partial<DocumentWidgetState>
    if (widget === documentWidget.name && document && aboutQuestion.test(question))
      return replyEvents({ text: about(document), drops: reply.drops })
    return undefined
  },
})

// The Reply to "open the X": it finds the document in the Workspace snapshot, or else looks it up, then opens it,
// deciding whether the Workspace changes or the opening is proposed once the Reply has begun, and says what became of
// it; or says it hasn't found it.
async function* opening(
  words: string,
  { found, lookUp }: { found: FoundIn; lookUp: (word: string) => ToolCall },
  reply: ScriptedReply,
): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  const shown = reply.workspace.widget ? [reply.workspace as Widget] : []
  const document = titled(words, found(shown)) ?? (yield* lookedUp(words, { found, lookUp }, reply))
  if (!document) {
    const text = `I haven't found "${words}" in this conversation. Search for it first, then I can open it.`
    yield* replyEvents({ text, drops: reply.drops, started: true })
    return
  }
  const { tool, args } = openingDocument(document.id)
  const [used, sent] = await ran(reply.tool(tool, args))
  yield* replyEvents({ text: opened(document, used), sent, drops: reply.drops, started: true })
}

// The first document whose title has every word of these, among those a Lookup of the first word finds, out of sight,
// in a Step; or nothing if the Reply has no Lookup, or it found none.
async function* lookedUp(
  words: string,
  { found, lookUp }: { found: FoundIn; lookUp: (word: string) => ToolCall },
  { tool, has }: ScriptedReply,
): AsyncGenerator<AssistantEvent, Pick<Document, 'id' | 'title'> | undefined> {
  const { tool: name, args } = lookUp(wordsOf(words)[0] ?? '')
  if (!has(name)) return undefined
  const { state } = yield* tool(name, args)
  return state && titled(words, found([state]))
}

// What the script says became of the document it opened, from what the tool told it, as a model would.
function opened({ id, title }: Pick<Document, 'id' | 'title'>, { state, told }: Used): string {
  if (state) return `Here's **${title}**.`
  // Depends on the exact wording of `alreadyShown` and `notFound`: the script reads what the model is told.
  if (told === alreadyShown) return `I can show only one thing at a time: ask me again to open **${title}**.`
  if (told === notFound(id)) return `I haven't found **${title}** in this conversation.`
  return `I couldn't open **${title}**: reading documents isn't working right now.`
}
