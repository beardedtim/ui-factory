# 02: The assistant shows its thinking

**User value:** a user can watch the assistant think before and between its steps and text, and read that thinking
afterwards.

**Blocked by:** 01-assistant-shows-its-steps

## User Stories

**As a** user, **I want** to see the assistant's thinking as part of its Reply, **so that** I understand how it got
to its answer.

Scenario: Thinking streams
Given replies stream slowly
When the user asks "think first"
Then a "Thinking…" part with a spinner appears in the Reply, open, its text growing as it is written

Scenario: Thinking collapses once the Reply moves on
Given the assistant is thinking
When the next part of the Reply starts (a step or text)
Then the thinking part collapses and reads "Thought"

Scenario: Reading the thinking afterwards
Given a Reply shows a collapsed "Thought" part
When the user expands it
Then its full thinking shows, and collapsing it hides it again

Scenario: Thinking anywhere in the timeline
Given replies stream slowly
When the user asks "think first"
Then the Reply shows thinking, a step, text, more thinking and more text, each in the order it came

Scenario: Stopped while thinking
Given the assistant is thinking
When the user clicks Stop
Then the Reply is marked "Stopped" and the thinking part keeps what came, with no spinner

## Manual Test Steps

1. Run `task dev`, create `.assistant-slow`, open `/assistant` and ask "think first" → "Thinking…" streams open with a
   spinner, then collapses to "Thought" when the next part starts; the Reply goes on with a step, text, more thinking
   and more text, in order.
2. Expand a "Thought" part → its full thinking; collapse it → hidden.
3. Ask "think first" and click Stop while it thinks → marked "Stopped", the thinking stays, no spinner.
4. Ask "hello" → no thinking part, the Reply as before.
5. Delete `.assistant-slow`. Run `task e2e` and `task check` → both pass.

## Decisions

- New Event `thinking.delta { text }`: more thinking for the current thinking part; it is a part of the timeline like
  steps and text, and a Reply may have many, interleaved with the others in any order.
- The thinking part reads "Thinking…" with a spinner while it streams, "Thought" once the next part starts or the
  Reply ends; it collapses then, and the user can expand it again. No duration is shown.
- Thinking text is shown as plain text.
- The scripted mock gets "think first" (any case), which sends thinking, a lookup step, text, more thinking and more
  text, so every ordering can be seen without a real model.
- Add `thinking.delta` to ADR 0002 and the term (Thinking) to the glossary.
