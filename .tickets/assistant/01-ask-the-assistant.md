# 01: Ask the assistant

**User value:** a user can open the Assistant, ask a question and get a reply from the assistant, over the same API
seam the real LLM agent will use later.

**Blocked by:** None

## User Stories

**As a** user, **I want** to ask the assistant a question in a chat, **so that** I can get help without leaving the
app.

Scenario: The Assistant layout
Given the Assistant is switched on for the user
When they open `/assistant`
Then they see a History sidebar on the left, saying "No conversations yet"
And beside it the chat, with a message box and a Send button
And on the right a collapsed Workspace with a toggle
And expanding the Workspace shows "Nothing in the Workspace yet", next to the chat, with a handle to resize the two

Scenario: Asking a question
Given the user is on `/assistant`
When they type "hello" and press Enter
Then "hello" shows as their message, on the right
And "Assistant is thinking…" shows and Send is disabled until the reply arrives
And then the reply "I can search the documents for you. Try "search for policy"." shows on the left

Scenario: Send with an empty box
Given the message box is empty or only spaces
When the user looks at Send
Then it is disabled, and pressing Enter sends nothing

Scenario: Several questions
Given the user has asked "hello" and seen the reply
When they ask "hi again"
Then both questions and both replies show in order, and the newest is scrolled into view

Scenario: The assistant fails
Given the assistant API fails
When the user asks "hello"
Then their message stays and "Something went wrong, try again" shows with a Retry button
And once the API works again, clicking Retry asks "hello" again and shows the reply, without a second copy of their
message

**As a** developer, **I want** one API seam for the assistant, **so that** the scripted mock can be swapped for the
real LLM agent by changing configuration only.

Scenario: The mock answers over the real seam
Given the assistant API base URL setting is left at its default
When the user asks a question
Then the reply comes from the built-in mock assistant, through an HTTP request that answers with a stream of events

Scenario: Pointing at another assistant
Given the assistant API base URL setting points at another server that speaks the same events
When the user asks a question
Then the reply comes from that server, with no code changed

## Manual Test Steps

1. Run `task dev` and open `/assistant` → the History sidebar says "No conversations yet", the chat has an empty
   message box with Send disabled, and the Workspace is collapsed.
2. Expand the Workspace → "Nothing in the Workspace yet", beside the chat; drag the handle → both panels resize.
   Collapse it again.
3. Type "hello" and press Enter → "hello" on the right, "Assistant is thinking…" briefly, then the reply "I can
   search the documents for you. Try "search for policy"."
4. Ask "hi again" → both exchanges show in order.
5. Open the browser's network tab and ask again → one request to the assistant API whose response is
   `text/event-stream`, with the events from the ADR.
6. Create `.assistant-fails` in the repo root and ask "hello" → "Something went wrong, try again" with Retry.
7. Delete `.assistant-fails` and click Retry → the reply shows, and "hello" is not duplicated.
8. Create `.assistant-slow` and ask "hello" → "Assistant is thinking…" for about 3 seconds, Send disabled. Delete it.
9. Run `task e2e` and `task check` → both pass.

## Decisions

- The Assistant lives at `/assistant` and is switched on by the Manifest, as today.
- History is a fixed-width sidebar; Chat and Workspace are panels in a Chakra `Splitter`. The Workspace starts
  collapsed. Panel sizes and collapsed state reset on reload.
- The History sidebar is a placeholder in this ticket; conversations arrive in ticket 05.
- One seam: an HTTP API at a configured base URL. Asking a question is a request carrying the question (and, from
  ticket 02, a context snapshot of the Workspace); the response is a Server-Sent Events stream of our own events.
- The events are designed now and recorded as an ADR in `.docs/adr/`, stream-shaped from day one: at least
  `message.start`, `text.delta`, `message.end`, `error`, plus Workspace events from ticket 02. The protocol must be
  easy to extend: the UI ignores any event type it does not know.
- The mock is a server route in this app speaking exactly that contract, the default base URL. It is a script, not
  an LLM: it is only there to prove the seam. In this ticket it sends the whole reply as one `text.delta`.
- The mock keeps everything in server memory; nothing is saved, and a dev-server restart forgets it all.
- `.assistant-fails` in the repo root makes every request fail; `.assistant-slow` makes each reply take 3 seconds.
  Like `.search-fails`, they work without a restart.
- Mock script: any question it does not recognise gets "I can search the documents for you. Try "search for
  policy"."
- User messages are plain text. Markdown arrives in ticket 08, streaming text in ticket 07.
- The real LLM adapter is out of scope for this epic.
- Record the new terms (Assistant, Conversation, Question, Reply, Workspace, Assistant API, Event) in
  `.docs/GLOSSARY.md`.
