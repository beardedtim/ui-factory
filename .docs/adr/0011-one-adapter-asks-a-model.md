# One Adapter asks a model, in the OpenAI chat format, for Ollama and Together alike

The server says, in its own words, how it asks a model (`src/assistant/askModel.logic.ts`): the chat so far (messages, tool
calls with an id, and tool results that name the call they answer), the tools it may call, and what streams back
(thinking and text a piece at a time, each tool call whole, then the end). One Adapter, an edge file,
`src/assistant/openAiChat.edge.ts`, does the asking for every model that speaks the OpenAI chat format: Ollama, under
its `/v1`, and Together. They differ only in the settings the app's wiring hands it (`src/assistant/assistantEngine.edge.ts`):
the system's name for errors, its address, the model, and, for Together, the key and the token cap. So a new or
replaced model touches only the Adapter and the wiring, never the server's tool loop, prompt, tools or Step limit.

The Adapter holds no decisions: it translates messages and tools into the wire format and the stream back out of it,
names the system that failed (`Ollama is not reachable at http://localhost:11434/v1`,
`Ollama refused model "x": 404 Not Found: model 'x' not found`), drops the tool calls of an answer cut off at the token
cap, and keeps the key out of what it says. The Contract test beside `askModel.logic.ts` (`askModel.logic.contract.ts`) runs
against the Adapter, with a stand-in for the outside system, and against the fake model the server's own tests use.

Ollama 0.40.16 was checked by hand on `/v1/chat/completions`: thinking streams as `reasoning`, tool calls arrive with
ids, a tool result sent back by `tool_call_id` is answered from, and a model that is not pulled is refused with 404
and `{"error":{"message":"model 'x' not found"}}`, as Together refuses.

## Considered Options

- **Ollama's own `/api/chat`** ([ADR 0003](./0003-ollama-engine.md) chose it, and we dropped it): it streams `thinking`
  apart from `content` and needed no translation. But it meant two Adapters, and two wire formats, for one job, and its
  tool results name the tool, not the call, so two calls to one tool in an answer could not be told apart. Ollama's
  `/v1` now streams `reasoning` and ids as Together does.
- **An SDK** (OpenAI's, or an AI framework): a dependency for one streamed request and a line-by-line read.
- **The model types in core**: core holds only the interfaces the UI builds against ([ADR 0006](./0006-layers.md));
  how the server asks a model is the server's business, and its own Layer's.
- **The server deciding what the token cap means**: the cap is how the OpenAI format says an answer was cut off, so
  dropping its half-made tool calls is part of reading that format, and stays in the Adapter.
