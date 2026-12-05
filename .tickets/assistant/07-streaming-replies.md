# 07: Streaming replies

**User value:** a user sees the reply as it is written, sees the Workspace change while the assistant is still
talking, and can stop a reply they don't need.

**Blocked by:** 02-assistant-opens-search

## User Stories

**As a** user, **I want** replies to appear as they are written, **so that** I don't wait in silence and can stop
one early.

Scenario: Text streams in
Given replies stream slowly
When the user asks "hello"
Then the reply appears a few words at a time until it is complete

Scenario: The Workspace changes mid-reply
Given replies stream slowly
When the user asks "search for policy"
Then the Workspace shows the "policy" results while the reply is still appearing

Scenario: Stopping a reply
Given a reply is streaming
When the user clicks Stop (in place of Send)
Then the reply stops where it was, marked "Stopped", and Send is back

Scenario: The stream drops
Given the stream breaks after part of the reply has arrived
When the user looks at the chat
Then the partial reply stays, marked "Response interrupted", with Retry
And Retry asks the same question again and shows the full reply

Scenario: Nothing arrived
Given the request fails before any reply arrives
When the user looks at the chat
Then "Something went wrong, try again" shows with Retry, as before

## Manual Test Steps

1. Run `task dev`, create `.assistant-slow`, open `/assistant` and ask "hello" → the reply appears a few words at a
   time; Send shows as Stop meanwhile.
2. Ask "search for policy" → the Workspace shows the "policy" results before the reply finishes.
3. Ask "hello" and click Stop midway → the partial reply stays, marked "Stopped"; Send is back.
4. Create `.assistant-drops` and ask "hello" → part of the reply, then "Response interrupted" with Retry. Delete it
   and click Retry → the full reply.
5. Delete `.assistant-slow` → replies are fast again.
6. Run `task e2e` and `task check` → both pass.

## Decisions

- The events are unchanged: the mock now sends the reply as many small `text.delta` events, and a Workspace event
  mid-reply, where the script calls for it.
- The UI applies each event as it arrives.
- Stop cancels the request; the partial reply stays, marked "Stopped".
- A stream that breaks after `message.start` keeps the partial reply, marked "Response interrupted", with Retry,
  which asks the same question again. A failure before any event shows "Something went wrong, try again".
- `.assistant-slow` now slows the stream between events; `.assistant-drops` makes the mock break the stream midway.
