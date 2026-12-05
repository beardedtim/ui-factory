# A real model writes the Replies as an Engine behind the app's own Assistant API, through Ollama's chat API

The app's own Assistant API, at `/api/assistant`, keeps Conversations, Turns and Workspaces in its server memory, as in
[ADR 0001](./0001-assistant-api.md). What the assistant says comes from an Engine: by default the scripted mock, or,
with `ASSISTANT_ENGINE=ollama`, a model running in Ollama (`OLLAMA_URL`, by default `http://localhost:11434`;
`OLLAMA_MODEL`, by default `ministral-3:14b`, chosen in [ADR 0004](./0004-default-model.md)). Only the Reply changes,
so the UI, the Event stream and the way a Turn is kept ([ADR 0002](./0002-reply-timeline-and-steps.md)) stay as they
are, and tests and CI need no Ollama.

## The Engine

An Engine is given the Question, the Turns before it in its Conversation (each with the model messages the Engine
kept for it, below), the Context snapshot the Question carries, the Reply's tools, and a signal that aborts when the
user stops the Reply, and gives back the Reply's Events, from `message.start` to `message.end`. The API sends
`conversation.start` before them, and keeps the Turn from them as it does the script's.

- **Before the Reply begins**, an Engine that cannot answer throws: the API answers `500` with the cause, which the
  server log names too (unless the user stopped it), and makes no Conversation; the user sees "Something went wrong, try again". For Ollama: not
  reachable at its address (`Assistant failed: Ollama is not reachable at http://localhost:11434`), or refusing the
  request, such as for a model that is not pulled (`Assistant failed: Ollama refused model "x": model 'x' not found`).
- **After it began**, a failure breaks the stream, so the user sees "Response interrupted", and the server log names
  it (`Assistant broke mid-Reply: Ollama stopped before the Reply was complete (terminated)`).
- **Stop** cancels the request to Ollama: the Engine's request follows the user's, so Ollama stops generating.

`.assistant-fails` fails every request whatever the Engine; `.assistant-slow` and `.assistant-drops` shape only the
script's Replies. Since layer-ownership 02 these are Dev switches, and since fast-e2e 03 env vars or a test's cookies ([ADR 0009](./0009-dev-switches-by-env-and-request.md)).

## The Reply's tools

The Assistant API gives an Engine two tools for each Reply, which do what the script does, worded by the API, so any
Engine's Lookups and shown searches look the same as the script's:

- **Look up** a Query, as the script's "research X" does: a Step (`Searching for "travel"`, then `Searched for "travel"
  · 1 document` with the titles, or `Search for "travel" failed`), giving the Engine the documents found, or that the
  search failed. It never changes the Workspace.
- **Show a search** for a Query, as the script's "search for X" does: `workspace.update`, or `workspace.proposal` if the
  user made an Edit since the version the Question carries; no Step. At most once per Reply: a second is refused, and
  the Workspace keeps the first. If the search fails, nothing is shown.

The Ollama Engine offers them to the model as Ollama tools, `search_documents` and `show_search`, each taking a
`query`. Whenever the model's answer calls tools, the Engine uses each, gives the model what it gave back as a `tool`
message (the documents' titles, types and snippets as JSON, what was shown or proposed, that it was refused, or that it
failed), and asks the model again, until it answers without calling one. A Reply has at most 8 Steps: with the result
of the 8th the model is told to answer with what it has, and it is asked again without tools; a call it makes then is
refused, and its answer ends the Reply. Every other call counts as a Step towards the 8 too (a refused second
`show_search`, a failed one, or a call to a tool it does not have), except the one that shows or proposes a search, so a
model that keeps calling tools cannot go on for ever. The model's text after a tool
call, when text came last in the Reply, starts a new paragraph, so its answer does not run on from what it said before.

## What the model is given

One function, `modelInput`, builds what the model is given, so its shape can change in one place: the system prompt,
with what the Workspace shows, from the Context snapshot, if it shows a Widget (`The Workspace beside the chat shows
Search for "report", which finds: [...]`), then each earlier Turn as chat history, then the Question. The system
prompt's wording is its own file, `src/server/assistantSystemPrompt.md`, editable without touching code; it tells the
model to look documents up when it needs facts to answer, and to show a search when the user asks to see, find or
search for something.

Each earlier Turn is replayed as the model's own messages for it: the Question, each answer with its tool calls, and
each tool's full result, in order, but not the thinking. The Engine gives the Assistant API these messages at the end of
the Reply, as a `model.messages` Event just before `message.end`, and the API keeps them with the Turn, privately: it
never sends them to the UI, neither in the Event stream nor in a reopened Conversation, and gives them back to the
Engine with the Turns that follow. A Turn kept without them (one the script answered) is replayed as its Question and
its Reply's text.

The model's `thinking` streams as `thinking.delta`, its `content` as `text.delta`. The request does not set Ollama's
`think` option: a model that thinks does so by default, and one that cannot would refuse the option.

## Considered Options

- **A separate Assistant API server for the model**, at `ASSISTANT_API_URL`: the seam ADR 0001 made for a real agent,
  but it would need its own Conversations, Turns and Workspaces before the model could say a word. Behind our own API,
  only the Reply is new; a separate server can still come later, behind the same URL setting.
- **Ollama's OpenAI-compatible endpoint, or an SDK** (OpenAI's, or an AI framework): one more dependency or layer for
  what is one streamed request and a line-by-line read, and the compatible endpoint names thinking differently per
  model; Ollama's own `/api/chat` streams `thinking` and `content` apart.
- **Replaying only the Reply's text** (as at first): a follow-up such as "which of those is newest?" would not know what
  a Lookup found. The Turn's parts do not hold it either: a Step keeps the titles the user sees, not what the model read.
- **Keeping the model's messages in the Turn's parts**, or sending them as an Event the UI ignores: one record, but
  what the user sees and what the model read would be one shape, and the UI would be sent text it must never show.
- **The Workspace in a separate message**, or with the Question: the model's history would hold old Workspaces as if
  current; in the system prompt only the Workspace as it is now is described.
- **Show a search once per Reply in the Engine**: the rule is about the Workspace, so the API keeps it for any Engine.
- **Replaying the Thinking to the model**: more of what happened, but longer prompts, and models are trained to see
  only their earlier answers.
- **The system prompt as a string in code**: one file fewer, but changing its wording would mean changing code.
- **Failing a model that is not pulled with an `error` Event** after `message.start`: the user would see a Reply that
  never began marked "Response interrupted"; failing the request says no Reply came.
