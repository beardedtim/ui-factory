# 05: Conversations you can come back to

**User value:** a user can leave a conversation and come back to it, with its chat and Workspace as they left
them, and switch between conversations from the History sidebar.

**Blocked by:** 02-assistant-opens-search

## User Stories

**As a** user, **I want** my conversations listed and addressable, **so that** I can return to earlier work.

Scenario: A new conversation gets its own address
Given the user is on `/assistant`
When they ask "search for policy"
Then the address bar shows `/assistant/<id>` for the new conversation
And the History sidebar lists it, titled "search for policy", and marks it as the current one

Scenario: Reloading a conversation
Given the user is in a conversation where they asked "search for policy"
When they reload the page
Then the chat shows the question and reply, and the Workspace shows "policy" and its results

Scenario: Newest first
Given the user has two conversations
When they look at the History sidebar
Then the most recently started conversation is at the top

Scenario: Switching conversations
Given the user has a conversation about "policy" and another about "report"
When they click the "policy" conversation in History
Then its messages show and its Workspace shows "policy"
And the address bar shows that conversation's address

Scenario: Back and Forward
Given the user opened the "policy" conversation and then the "report" one
When they press Back
Then they are in the "policy" conversation again

Scenario: Long titles
Given the user's first question is longer than about 40 characters
When they look at History
Then the title is cut to about 40 characters and ends with "…"

Scenario: New conversation
Given the user is in a conversation
When they click "New conversation"
Then they are on `/assistant` with an empty chat and an empty, collapsed Workspace
And nothing is added to History until they send a question

Scenario: Unknown conversation
Given no conversation has the id "nope"
When the user opens `/assistant/nope`
Then they see "Conversation not found" with a link to start a new conversation

Scenario: Collapsing History
Given the History sidebar is showing
When the user collapses it
Then the chat and Workspace use the freed space, and a toggle brings History back

Scenario: History fails to load
Given the assistant API fails
When the user opens `/assistant`
Then the History sidebar says "Couldn't load conversations" with Retry, and the chat still works once the API is back

## Manual Test Steps

1. Run `task dev`, open `/assistant` → History says "No conversations yet".
2. Ask "search for policy" → the URL becomes `/assistant/<id>`; History lists "search for policy", marked current.
3. Reload → the chat and the Workspace's "policy" results are back.
4. Click "New conversation" → `/assistant`, empty chat, collapsed empty Workspace, History unchanged.
5. Ask "search for report" → History shows "search for report" above "search for policy".
6. Click "search for policy" → its chat and Workspace show. Press Back → the "report" conversation.
7. Ask a question longer than 40 characters in a new conversation → its title is cut with "…".
8. Open `/assistant/nope` → "Conversation not found" with a link to start a new one.
9. Collapse History → the panels widen; the toggle brings it back.
10. Create `.assistant-fails`, reload `/assistant` → "Couldn't load conversations" with Retry. Delete it, click
    Retry → the list shows.
11. Restart the dev server and reload a conversation → "Conversation not found" (nothing is saved, by design).
12. Run `task e2e` and `task check` → both pass.

## Decisions

- A conversation's URL is `/assistant/<id>`; `/assistant` is a new, empty conversation.
- The conversation is created by the API when its first question is sent; then the URL changes to it with
  `replace`, so Back does not return to the empty `/assistant`.
- The UI loads conversations, their messages and their Workspace from the API. The mock keeps them in server memory
  only; saving them is the API's business and out of scope.
- The Workspace belongs to its conversation: switching conversations switches it too.
- Titles are the first question, cut to about 40 characters by the API.
- History is a fixed-width, collapsible sidebar, not a resizable panel; its collapsed state resets on reload.
- Record Conversation and History in `.docs/GLOSSARY.md` if not already there.
