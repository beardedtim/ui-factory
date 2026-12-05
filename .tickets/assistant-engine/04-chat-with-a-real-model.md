# 04: Chat with a real model through Ollama

**User value:** a developer running the app can chat with a real local model, which writes the Replies, shows its
thinking and remembers the Conversation, while the documents and everything else stay fake.

**Blocked by:** 03-reopened-conversation-shows-its-timeline

## User Stories

**As a** developer, **I want** the assistant to be a real model running in Ollama, **so that** I can try the
Assistant with a real agent instead of a script.

Scenario: A real Reply
Given the app runs with the Ollama engine and Ollama is running
When the user asks "write a haiku about documents"
Then a haiku written by the model streams in as the Reply

Scenario: The model's thinking shows
Given the model thinks before answering
When the user asks a Question
Then its thinking streams as a "Thinking…" part, then collapses to "Thought" once the answer starts

Scenario: The model remembers the Conversation
Given the user said "my name is Sam" earlier in the Conversation
When the user asks "what is my name?"
Then the Reply says Sam

Scenario: A reopened Conversation is the same
Given the user had a Conversation with the model
When the user reopens it from History
Then each Reply shows its thinking and text as they were

Scenario: Ollama is not running
Given Ollama is stopped
When the user asks a Question
Then the chat shows "Something went wrong, try again" with Retry
And the server log names the cause, that Ollama is not reachable at its address

Scenario: The model is not pulled
Given the configured model is not in Ollama
When the user asks a Question
Then the chat shows "Something went wrong, try again" with Retry
And the server log names the model that is not pulled

Scenario: Ollama breaks mid-Reply
Given a Reply is streaming
When Ollama stops
Then the partial Reply stays, marked "Response interrupted", with Retry

Scenario: Stop stops the model
Given a Reply is streaming
When the user clicks Stop
Then the Reply is marked "Stopped" and the model stops working on it

Scenario: The flag that fails every request still works
Given `.assistant-fails` exists
When the user asks a Question
Then the chat shows "Something went wrong, try again", as with the script

Scenario: The script is still the default
Given the app runs without the Ollama engine setting
When the user asks "hello"
Then the scripted Reply comes as before

## Manual Test Steps

1. Run `ollama pull gemma4:12b`, then start the app with `ASSISTANT_ENGINE=ollama task dev` and open `/assistant`.
2. Ask "write a haiku about documents" → thinking streams as "Thinking…" and collapses to "Thought", then the model's
   haiku streams in.
3. Say "my name is Sam", then ask "what is my name?" → the Reply says Sam.
4. Reload → the Conversation shows each Reply's thinking and text as before.
5. Ask a long Question ("write 500 words about filing") and click Stop → "Stopped"; `ollama ps` soon shows the model
   no longer generating.
6. Stop Ollama and ask something → "Something went wrong, try again"; the server log says Ollama is not reachable.
   Start it again.
7. Restart the app with `OLLAMA_MODEL=not-a-model` → asking shows "Something went wrong, try again"; the log names
   the missing model.
8. Create `.assistant-fails` → asking fails as with the script. Delete it.
9. Restart with plain `task dev` and ask "hello" → the scripted Reply.
10. Run `task e2e` and `task check` → both pass, with no Ollama needed.

## Decisions

- The Ollama engine sits behind the same Assistant API at `/api/assistant`: Conversations, Turns and Workspaces stay
  in its server memory as now, and only what the assistant says and does comes from the model.
- `ASSISTANT_ENGINE=ollama` turns it on; the scripted mock stays the default, so tests and CI need no Ollama.
- `OLLAMA_URL` sets Ollama's address, by default `http://localhost:11434`; `OLLAMA_MODEL` the model, by default
  `gemma4:12b` (ticket 06 picks the best default for this machine).
- The model's text streams as `text.delta`, its thinking as `thinking.delta`, kept as parts as in ticket 03.
- What the model is given is built in one swappable place, so its shape can change easily: the system prompt, and the
  earlier Turns as chat history (each Question and the Reply's text). Thinking is not replayed to the model. The
  system prompt's wording lives in its own text file, editable without touching code.
- Ollama unreachable, or the model not pulled: the request fails before any Event, so the user sees "Something went
  wrong, try again"; the `error` Event, or the failure, and the server log name the cause.
- Ollama breaking after the Reply started is "Response interrupted"; Stop cancels the request to Ollama.
- `.assistant-fails` works with this engine; `.assistant-slow` and `.assistant-drops` stay script-only.
- No tools yet (ticket 05). Out of scope: model-written titles, keeping Conversations across a restart, choosing
  the model in the UI, any UI change.
- Automated tests do not need a real Ollama.
