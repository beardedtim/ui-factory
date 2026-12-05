# 03: A reopened Conversation shows its timeline

**User value:** a user who comes back to a Conversation sees each Reply exactly as it was: its thinking, its steps
and its text, in order.

**Blocked by:** 01-assistant-shows-its-steps, 02-assistant-shows-its-thinking

## User Stories

**As a** user, **I want** a Conversation I reopen to show the assistant's thinking and steps as well as its text,
**so that** I can still see how it reached each answer.

Scenario: Reopening from History
Given the user asked "think first" in a Conversation
When the user opens another Conversation, then this one again from History
Then the Reply shows its thinking, steps and text in the same order as before
And every thinking part reads "Thought" and every step is collapsed, while the text shows in full

Scenario: Reloading the page
Given the user asked "research policy" in a Conversation
When the user reloads the page
Then the Reply shows its steps and text as before, the steps collapsed

Scenario: Expanding a kept part
Given a reopened Conversation
When the user expands a thinking part or a step
Then it shows the same thinking, or the same found titles, as when it was live

Scenario: A failed step stays failed
Given a Reply had a failed step
When the user reopens the Conversation
Then the step still shows as failed, with the same wording

Scenario: A plain Reply is unchanged
Given the user asked "hello"
When the user reopens the Conversation
Then the Reply shows its text as before, with no thinking or steps

Scenario: Stopped and interrupted Replies are still not kept
Given the user stopped a Reply to "think first" partway
When the user reopens the Conversation
Then that Turn does not show, as before

## Manual Test Steps

1. Run `task dev`, open `/assistant`, ask "think first", then "research policy", then "hello".
2. Open a new Conversation, then the first one from History → each Reply shows its thinking, steps and text in the
   same order as when live; thinking reads "Thought", steps are collapsed.
3. Expand a thinking part and a step → the same thinking and found titles as before.
4. Reload the page → the same.
5. Create `.search-fails`, ask "research policy", delete `.search-fails`, reload → the failed step still shows as
   failed.
6. Create `.assistant-slow`, ask "think first", click Stop partway, reload → that Turn does not show. Delete
   `.assistant-slow`.
7. Run `task e2e` and `task check` → both pass.

## Decisions

- A kept Turn is `{ question, parts }`, each part one of `{ type: "thinking", text }`,
  `{ type: "step", title, detail?, failed? }` or `{ type: "text", text }`, in order. It replaces the `reply` string in
  `GET <base URL>/conversations/<id>`; no other reader needs the old shape.
- A reopened Conversation draws its timeline from the parts the same way a live Reply draws it from the Events, so
  both look the same.
- On reopening, every thinking part and step is collapsed, as they are once a live Reply moves past them; text shows
  in full.
- Stopped and interrupted Replies are still not kept.
- Update ADR 0002 (and the Conversations section it extends) with the kept shape.
