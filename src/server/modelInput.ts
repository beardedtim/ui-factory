import type { KeptTurn, OpenWorkspace } from '../core/assistant'
import type { ShownSearch } from './assistantApi.server'
import type { Document } from '../core/search'
// The system prompt's wording, in a file of its own so it can be edited without touching code.
import systemPrompt from './assistantSystemPrompt.md?raw'

// One message of a chat, as a model is given it: the system prompt, a Question, what the model said, with its
// thinking and the tools it called, if any, or what a tool gave back.
export type ChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  thinking?: string
  tool_calls?: ToolCall[]
  tool_name?: string
}

// The model asks for a tool to be used, by its name, with these arguments.
export type ToolCall = { id?: string; function: { index?: number; name: string; arguments: Record<string, unknown> } }

// An earlier Turn as the model is given it: kept, with the model's own messages for it, if it kept them.
export type ModelTurn = KeptTurn & { messages?: ChatMessage[] }

// What the model is given to answer a Question: the system prompt, with what the user is looking at in the Workspace
// if it shows a Widget, then each earlier Turn as chat history, then the Question. An earlier Turn is replayed as the model's own messages,
// its tool calls and their results, without its thinking; or, if it kept none, as its Question and its Reply's text.
export function modelInput(
  question: string,
  turns: readonly ModelTurn[],
  workspace: Partial<OpenWorkspace> = {},
  prompt = systemPrompt,
): ChatMessage[] {
  return [
    { role: 'system', content: [prompt.trim(), lookingAt(workspace)].filter(Boolean).join('\n\n') },
    ...turns.flatMap(replayed),
    { role: 'user', content: question },
  ]
}

// An earlier Turn as chat history.
const replayed = ({ question, parts, messages }: ModelTurn): ChatMessage[] =>
  messages?.map(({ role, content, tool_calls, tool_name }) => ({
    role,
    content,
    ...(tool_calls && { tool_calls }),
    ...(tool_name && { tool_name }),
  })) ?? [
    { role: 'user', content: question },
    { role: 'assistant', content: parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n\n') },
  ]

// What the user is looking at in the Workspace, from the Context snapshot that came with the Question: nothing to say
// while it is empty.
function lookingAt({ widget, query, results = [] }: Partial<OpenWorkspace>): string {
  if (widget !== 'search') return ''
  if (!query) return 'The Workspace beside the chat shows Search, with no Query yet.'
  return `The Workspace beside the chat shows Search for "${query}", which finds: ${documents(results)}`
}

// The tools the model may use, as Ollama is told of them.
export const modelTools = [
  {
    type: 'function',
    function: {
      name: 'search_documents',
      description:
        "Look up the organisation's documents whose title or text contains the query, to answer from them. Only you " +
        'see what it finds: the user sees that you searched, not the documents.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'One word or a short phrase, such as "travel".' } },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'show_search',
      description:
        'Show the user a search in the Workspace beside the chat: it opens Search for the query, with the documents ' +
        'it finds. Use it when the user asks to see, find or search for something. Only once per answer.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'One word or a short phrase, such as "report".' } },
        required: ['query'],
      },
    },
  },
]

// What search_documents gives back to the model: the documents it found, or that the search failed.
export const lookedUp = (found: Document[] | undefined): string =>
  found
    ? documents(found)
    : 'The search failed: searching the documents is not working right now, so nothing was looked up (not that ' +
      'nothing matched). Do not search again: tell the user the search failed, and answer as best you can without it.'

// What show_search gives back to the model.
export function shownSearch(shown: ShownSearch): string {
  switch (shown.outcome) {
    case 'shown':
      return `The Workspace now shows Search for "${shown.search.query}", with: ${documents(shown.search.results)}`
    case 'proposed':
      return (
        `Not shown: the user changed the Workspace themselves while you were answering, so it still shows their own ` +
        `search. Yours, Search for "${shown.search.query}", is offered to them as a suggestion they can apply or ` +
        `dismiss: tell them so, and do not say the Workspace shows it. It would find: ${documents(shown.search.results)}`
      )
    case 'already shown':
      return (
        `Not shown: you already showed Search for "${shown.search.query}" in this answer, and can show only one. ` +
        'Do not try again: answer the user.'
      )
    case 'failed':
      return 'The search failed, so nothing was shown. Tell the user, and answer without it.'
  }
}

// The model is told this with the result of its last lookup in a Reply, and is given no more tools.
export const enough = 'That was your last lookup for this answer: answer now with what you have.'

// What the model is told when it uses a tool after its last lookup.
export const refused = `Not done: ${enough}`

// The model is told this when it uses a tool it does not have, or without a query.
export const unknownTool = (name: string) =>
  `There is no tool "${name}" that takes these arguments. Use search_documents or show_search, with a query.`

// Documents as the model reads them: their title, type and snippet, as JSON.
const documents = (found: Document[]): string =>
  JSON.stringify(found.map(({ title, type, snippet }) => ({ title, type, snippet })))
