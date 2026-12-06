import type { AssistantEvent, Widget } from '../assistant/assistant.logic'
import { ran, replyEvents, say, think, type ScriptedReply, type WidgetScript } from '../assistant/scriptEngine.logic'
import type { DocumentReference } from '../documents/document.logic'
import type { FoundDocument } from './search.logic'
import { counted, searching, searchWidget, type SearchWidgetState } from './searchWidget.logic'

// The part of the mock assistant's script that tries Search, with the tools the Search Widget declares.
// "search for X" or "find X", in any case, shows Search for the Query X in the Workspace.
const searchQuestion = /^(?:search\s+for|find)\s+(.+)$/i
// "research X", in any case, looks X up in steps the Reply shows, and answers from what it found, leaving the
// Workspace alone.
const researchQuestion = /^research\s+(.+)$/i
// "think first", in any case, thinks, looks up "policy" in a step, says what it found, thinks again, and answers, so
// Thinking can be seen before and between the other parts of a Reply.
const thinkFirstQuestion = /^think\s+first$/i
// "what am I looking at?", in any case, says what the Workspace shows, from the snapshot that comes with the Question.
const lookingAtQuestion = /^what\s+am\s+i\s+looking\s+at\??$/i
// "what is this about?" or "what is this?", in any case, while the user reads a document in Search, says which it is,
// from its title and summary in the snapshot.
const aboutQuestion = /^what\s+is\s+this(?:\s+about)?\??$/i

const { shows, looksUp } = searchWidget.actions.search

export const searchScript: WidgetScript = {
  widget: searchWidget.name,
  otherwise: 'I can search the documents for you. Try "search for policy".',
  replies(question, reply) {
    const researched = researchQuestion.exec(question)?.[1]
    if (researched) return research(researched, reply)
    if (thinkFirstQuestion.test(question)) return thinkFirst(reply)
    const query = searchQuestion.exec(question)?.[1]
    if (query) return searchFor(query, reply)
    if (reply.workspace.widget !== searchWidget.name) return undefined
    const workspace = reply.workspace as Partial<SearchWidgetState>
    if (lookingAtQuestion.test(question)) return replyEvents({ text: lookingAt(workspace), drops: reply.drops })
    if (aboutQuestion.test(question) && workspace.document)
      return replyEvents({ text: about(workspace.document), drops: reply.drops })
    return undefined
  },
}

// The documents a tool of Search found, or nothing if its search failed.
const found = (state: Widget | undefined) => (state as SearchWidgetState | undefined)?.results

// The Reply to "search for X": it shows Search for the Query, deciding whether the Workspace changes or the search is
// proposed once the Reply has begun, and says how many documents it found, with the Workspace Event after the first
// words; or says the search failed.
async function* searchFor(query: string, { tool, drops }: ScriptedReply): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  const [shown, sent] = await ran(tool(shows.tool, { query }))
  yield* replyEvents({ text: foundFor(query, found(shown.state)), sent, drops, started: true })
}

// What the script says once it showed a search.
function foundFor(query: string, results: FoundDocument[] | undefined): string {
  if (!results) return `I could not search for "${query}": the search failed.`
  return results.length === 0 ? `I found no documents for "${query}".` : `I found ${counted(results)} for "${query}".`
}

// What the user is looking at, from the Workspace snapshot that came with their Question.
function lookingAt({ query, results = [] }: Partial<SearchWidgetState>): string {
  if (!query) return "You're not searching for anything yet."
  if (results.length === 0) return `You're looking at no results for "${query}".`
  return `You're looking at ${results.length} ${results.length === 1 ? 'result' : 'results'} for "${query}".`
}

// What the document the user is reading is about, from the reference to it the snapshot carries.
const about = ({ title, type, summary }: DocumentReference): string => `You're reading **${title}** (${type}). ${summary}`

// The Reply to "research X", made as it is sent: it says it will look, looks the Query up in one Step, and, if it found
// any, reads the first in a second, then answers from what it found, each Step worded for the UI to show as it is. A
// failed lookup fails its Step, and the Reply carries on to say so. A Reply that drops ends the stream while its first
// Step runs.
async function* research(query: string, { tool, drops }: ScriptedReply): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  yield* say('Let me look that up.')
  if (drops) {
    yield { type: 'step.start', id: crypto.randomUUID(), title: searching(query) }
    return
  }
  const results = found((yield* tool(looksUp.tool, { query })).state)
  if (!results) yield* say(`I could not look up "${query}": the search failed.`)
  else {
    const [closest] = results
    if (!closest) yield* say(`I found no documents about "${query}".`)
    else {
      const reading = crypto.randomUUID()
      yield { type: 'step.start', id: reading, title: `Reading "${closest.title}"` }
      yield { type: 'step.end', id: reading, title: `Read "${closest.title}"`, detail: [closest.snippet] }
      yield* say(
        `I found ${counted(results)} about "${query}". The closest is **${closest.title}**, which says: "${closest.snippet}"`,
      )
    }
  }
  yield { type: 'message.end' }
}

// The Reply to "think first", made as it is sent: Thinking, a Step that looks up "policy", text saying what it found,
// more Thinking, and more text, so every place Thinking can take in a Reply shows.
async function* thinkFirst({ tool }: ScriptedReply): AsyncGenerator<AssistantEvent> {
  yield { type: 'message.start', id: crypto.randomUUID() }
  yield* think(
    'The user wants me to think before I answer. I should look up the policies first, then say which matters most.',
  )
  const results = found((yield* tool(looksUp.tool, { query: 'policy' })).state)
  const [closest] = results ?? []
  if (!results || !closest) yield* say('I could not find any policies.')
  else {
    yield* say(`I found ${counted(results)} about "policy".`)
    yield* think(`Which of them is closest? ${closest.title} comes first, so I will name that one.`)
    yield* say(`The closest is **${closest.title}**.`)
  }
  yield { type: 'message.end' }
}
