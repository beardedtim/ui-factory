import { Refused, type Widget } from '../assistant/assistant.logic'
import type { ServedWidget, Shown, WidgetAction, WidgetDeclaration } from '../assistant/widget.logic'
import { documentAnswer, type DocumentNeeds } from '../documents/documentAnswer.logic'
import { reading, referenceTo, type DocumentReference } from '../documents/document.logic'
import type { FoundDocument, SearchScreen } from './search.logic'
import { documentsFor, searchAnswer, type SearchNeeds } from './searchAnswer.logic'
// How the model is to use Search's tools, in files of their own so they can be edited without touching code: its
// Lookup, and what showing Search adds, while the assistant may show it.
import lookupGuidance from './searchWidgetLookupGuidance.logic.md?raw'
import showingGuidance from './searchWidgetShowingGuidance.logic.md?raw'

// Search's whole state as a Widget: its Query, the documents the Query found, and the one of them the user is reading,
// if any, as a reference: never its text.
export type SearchWidgetState = { widget: 'search'; query: string; results: FoundDocument[]; document?: DocumentReference }

// The Widget's state, read as Search's: the Assistant hands back what this declaration gave it.
const searchOf = (state: Partial<Widget>) => state as Partial<SearchWidgetState>

// Search is a Widget by this declaration: the assistant can open it in the Workspace, and act on it as a person could.
// Each action is one of the Search Screen (search.logic.ts), described in words the model reads; `retry` is not among
// them, so the assistant cannot retry.
export const searchWidget = {
  name: 'search',
  title: 'Search',
  actions: {
    search: {
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'One word or a short phrase, such as "report".' } },
        required: ['query'],
      },
      shows: {
        tool: 'show_search',
        description:
          'Show the user a search in the Workspace beside the chat: it opens Search for the query, with the documents ' +
          'it finds. Use it when the user asks to see, find or search for something. Only once per answer.',
      },
      looksUp: {
        tool: 'search_documents',
        description:
          "Look up the organisation's documents whose title or text contains the query, to answer from them. Only you " +
          'see what it finds: the user sees that you searched, not the documents.',
      },
    },
  } satisfies Partial<Record<Exclude<keyof SearchScreen, 'state'>, WidgetAction>>,
  proposes: (proposed) => `The assistant wants to change this search to "${searchOf(proposed).query}"`,
  applies: (proposed) => ({ widget: 'search', query: searchOf(proposed).query }),
} satisfies WidgetDeclaration

// Search as the app's own Assistant API serves it, searching and reading documents as the app gives it: the documents
// `find` finds and `read` reads, with the Dev switches of the request being answered. The assistant's search fails
// while `search.fails` is on; the user's Edit, like a search on /search, also takes its pace while `search.slow` is on,
// and an empty Query searches nothing. The user opening a document fails while `documents.fails` is on. Unless it
// `shows`, which every caller must say, the assistant only searches out of sight, with its Lookup: it has no tool that
// shows Search, is told of none, and the user's Edit, which only Search in the Workspace makes, is no part of it.
export function servedSearchWidget(needs: SearchNeeds & DocumentNeeds, { shows }: { shows: boolean }): ServedWidget {
  const searched = (query: string, results: FoundDocument[]): SearchWidgetState => ({ widget: 'search', query, results })
  // The document with this id, as Search's state refers to it. Opening one no document has the id of is refused.
  const referenceOf = async (id: string) => {
    const document = await documentAnswer(id, needs)
    if (!document) throw new Refused(`No document has the id ${id}`)
    return referenceTo(document)
  }
  const { parameters, shows: showing } = searchWidget.actions.search
  return {
    ...searchWidget,
    guidance: shows ? `${lookupGuidance.trim()}\n\n${showingGuidance.trim()}` : lookupGuidance,
    actions: {
      search: {
        parameters,
        take: (args) => {
          const query = queryIn(args)
          return query ? async () => searched(query, await documentsFor(query, needs)) : undefined
        },
        ...(shows && { shows: { ...showing, told: shownSearch } }),
        looksUp: {
          ...searchWidget.actions.search.looksUp,
          running: (args) => searching(queryIn(args)),
          failed: (args) => `Search for "${queryIn(args)}" failed`,
          done: (state) => {
            const { query, results = [] } = searchOf(state)
            return { title: `Searched for "${query}" · ${counted(results)}`, detail: results.map(({ title }) => title) }
          },
          told: (state) => (state ? documents(searchOf(state).results) : lookupFailed),
        },
      },
    },
    seen: (snapshot) => {
      const { query, results, document } = searchOf(snapshot)
      const shows = query
        ? `The Workspace beside the chat shows Search for "${query}", which finds: ${documents(results)}`
        : 'The Workspace beside the chat shows Search, with no Query yet.'
      return document ? `${shows} ${reading(document)}` : shows
    },
    // The user sets a new Query, which closes any document; or opens one of the results (`document`, its id), or goes
    // back to them (`document: null`), keeping the Query and results. A document opens only in Search.
    edit: ({ query, document }, kept) => {
      if (!shows) return undefined
      if (typeof query === 'string')
        return (async () => searched(query, query ? (await searchAnswer(query, needs)).documents : []))()
      if (kept.widget !== searchWidget.name) return undefined
      const { query: shown = '', results = [] } = searchOf(kept)
      if (document === null) return Promise.resolve(searched(shown, results))
      if (typeof document === 'string')
        return (async () => ({ ...searched(shown, results), document: await referenceOf(document) }))()
      return undefined
    },
  }
}

// The documents seen in a state of Search: its results, and the one open among them, if any; none for another Widget's.
export const documentsSeenInSearch = (state: Widget): Pick<FoundDocument, 'id' | 'title'>[] => {
  if (state.widget !== searchWidget.name) return []
  const { results = [], document } = searchOf(state)
  return [...results, ...(document ? [document] : [])].map(({ id, title }) => ({ id, title }))
}

// The Query among a tool's arguments, as the model gave them: trimmed, and empty if it gave none.
const queryIn = (args: Record<string, unknown>): string => (typeof args.query === 'string' ? args.query.trim() : '')

// What a Lookup's Step says while it runs.
export const searching = (query: string): string => `Searching for "${query}"`

// How many documents these are, in words: "no documents", "1 document", "5 documents".
export const counted = (found: FoundDocument[]): string =>
  found.length === 0 ? 'no documents' : found.length === 1 ? '1 document' : `${found.length} documents`

// Documents as the model reads them: their id, by which it opens one, title, type and snippet, as JSON.
const documents = (found: FoundDocument[] = []): string =>
  JSON.stringify(found.map(({ id, title, type, snippet }) => ({ id, title, type, snippet })))

// What the model is told when its Lookup failed.
const lookupFailed =
  'The search failed: searching the documents is not working right now, so nothing was looked up (not that ' +
  'nothing matched). Do not search again: tell the user the search failed, and answer as best you can without it.'

// What the model is told became of the search it showed.
function shownSearch(shown: Shown): string {
  if (shown.outcome === 'failed') return 'The search failed, so nothing was shown. Tell the user, and answer without it.'
  const { query, results } = searchOf(shown.state)
  switch (shown.outcome) {
    case 'shown':
      return `The Workspace now shows Search for "${query}", with: ${documents(results)}`
    case 'proposed':
      return (
        `Not shown: the user changed the Workspace themselves while you were answering, so it still shows their own ` +
        `search. Yours, Search for "${query}", is offered to them as a suggestion they can apply or ` +
        `dismiss: tell them so, and do not say the Workspace shows it. It would find: ${documents(results)}`
      )
  }
}
