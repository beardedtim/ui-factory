import type { AssistantEvent, OpenWorkspace, Widget, WorkspaceProposal, WorkspaceUpdate } from '../core/assistant'
import type { Document } from '../search/search.logic'
import type { ModelMessage } from './askModel.logic'
import type { ModelTurn } from './modelInput.logic'

// What writes the assistant's Replies, such as the mock assistant's script or a model: given a Question, the Turns
// before it in its Conversation, each with the messages the Engine kept for it, the Workspace snapshot the Question
// carries, the tools of this Reply, and a signal that aborts when the user stops the Reply, it gives the Reply's Events
// as they are made, from message.start to message.end, and, before message.end, any messages to keep with the Turn. It
// looks documents up and shows searches only with the tools it is given. It throws if it cannot begin the Reply.
// Every Engine keeps the Contract in engine.logic.contract.ts.
export type Engine = (reply: {
  question: string
  turns: readonly ModelTurn[]
  workspace: WorkspaceSnapshot
  tools: ReplyTools
  signal: AbortSignal
}) => Promise<AsyncIterable<EngineEvent>>

// What a Workspace snapshot looks like on the wire: nothing until the assistant opens a Widget, then the Workspace's
// id, the version the user saw, and the Widget's whole state.
export type WorkspaceSnapshot = Partial<OpenWorkspace>

// What an Engine sends: the Reply's Events, and its own messages for the Turn, which the Assistant API keeps with it,
// privately, to give back to the Engine with the Turns after it; they never reach the UI.
export type EngineEvent = AssistantEvent | { type: 'model.messages'; messages: ModelMessage[] }

// What an Engine can do in a Reply: look a Query up, as a Step, without changing the Workspace, giving back what it
// found, or nothing if the search failed; or show Search for a Query in the Workspace, giving back what happened.
export type ReplyTools = {
  lookUp: (query: string) => AsyncGenerator<AssistantEvent, Document[] | undefined>
  showSearch: (query: string) => AsyncGenerator<AssistantEvent, ShownSearch>
}

// What happened when the assistant showed a search: it was shown in the Workspace, offered as a Proposal, refused
// because it already showed one in this Reply, or the search failed.
export type ShownSearch =
  | { outcome: 'shown' | 'proposed' | 'already shown'; search: { query: string; results: Document[] } }
  | { outcome: 'failed' }

// The tools of one Reply, over a search of the documents (`find`, which throws if the search failed) and a way to show
// the Search widget it gives (`show`, which gives the Workspace Event that shows or proposes it). A lookup is a Step
// worded for the UI to show as it is. A search is shown at most once per Reply: a second is refused, and the Workspace
// keeps the first.
export function replyTools({
  find,
  show,
}: {
  find: (query: string) => Promise<Document[]>
  show: (search: Widget) => WorkspaceUpdate | WorkspaceProposal
}): ReplyTools {
  let shown: Widget | undefined
  return {
    lookUp: (query) => searchStep(query, find),
    async *showSearch(query) {
      if (shown) return { outcome: 'already shown', search: shown }
      let found: Widget
      try {
        found = { widget: 'search', query, results: query ? await find(query) : [] }
      } catch {
        return { outcome: 'failed' }
      }
      shown = found
      const event = show(found)
      yield event
      return { outcome: event.type === 'workspace.update' ? 'shown' : 'proposed', search: found }
    },
  }
}

// A Step that searches the documents for the Query: it ends with how many it found and their titles, or failed. Gives
// back the documents it found, or nothing if the search failed.
async function* searchStep(
  query: string,
  find: (query: string) => Promise<Document[]>,
): AsyncGenerator<AssistantEvent, Document[] | undefined> {
  const id = crypto.randomUUID()
  yield { type: 'step.start', id, title: `Searching for "${query}"` }
  let found: Document[]
  try {
    found = await find(query)
  } catch {
    yield { type: 'step.end', id, title: `Search for "${query}" failed`, failed: true }
    return undefined
  }
  yield { type: 'step.end', id, title: `Searched for "${query}" · ${counted(found)}`, detail: found.map(({ title }) => title) }
  return found
}

// How many documents these are, in words: "no documents", "1 document", "5 documents".
export const counted = (documents: Document[]): string =>
  documents.length === 0 ? 'no documents' : documents.length === 1 ? '1 document' : `${documents.length} documents`
