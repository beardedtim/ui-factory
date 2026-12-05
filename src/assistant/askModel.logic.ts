// How the server asks a model, in its own words: the messages and tools it gives the model, and what the model says
// back as it streams. An Adapter, an edge file, does the asking for each outside system that runs models, and keeps
// the Contract test beside this file (askModel.logic.contract.ts).

// Asks a model to answer these messages, offered these tools, if any. Throws before the answer begins if the model
// cannot answer, naming the system that failed; stops when the signal aborts.
export type AskModel = (asked: Asked) => Promise<ModelAnswer>

// What the model is asked: the chat so far, the tools it may call, if any, and the signal that stops it.
export type Asked = { messages: ModelMessage[]; tools?: ModelTool[]; signal: AbortSignal }

// The model's answer as it streams: its thinking and its text, a piece at a time, and each tool it calls, whole. It
// ends when the model is done, and throws, naming the system that failed, if it breaks before then.
export type ModelAnswer = AsyncIterable<ModelSaid>

// One piece of what the model says.
export type ModelSaid = { type: 'thinking'; text: string } | { type: 'text'; text: string } | ({ type: 'tool call' } & ToolCall)

// The model asks for a tool to be used: by its name, with these arguments, under an id its result names.
export type ToolCall = { id: string; name: string; arguments: Record<string, unknown> }

// One message of the chat: the system prompt, a Question, what the model said, with its thinking and the tools it
// called, if any, or what a tool gave back to the call it answers.
export type ModelMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; thinking?: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; callId: string; content: string }

// A tool the model may call: its name, what it does, and the arguments it takes, as a JSON Schema.
export type ModelTool = { name: string; description: string; parameters: Record<string, unknown> }
