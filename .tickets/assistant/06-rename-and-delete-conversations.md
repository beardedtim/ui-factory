# 06: Rename and delete conversations

**User value:** a user can keep their History tidy by giving conversations useful names and deleting old ones.

**Blocked by:** 05-conversations-history

## User Stories

**As a** user, **I want** to rename and delete conversations, **so that** History stays useful.

Scenario: Renaming
Given History lists "search for policy"
When the user starts renaming it, types "Policy review" and presses Enter
Then History shows "Policy review", also after a reload

Scenario: Cancelling a rename
Given the user is renaming "search for policy"
When they press Esc
Then the title stays "search for policy"

Scenario: An empty name
Given the user is renaming "search for policy"
When they clear the name and press Enter
Then the title stays "search for policy"

Scenario: Deleting a conversation
Given History lists "search for policy" and "search for report", and the user is in "search for report"
When they choose Delete on "search for policy"
Then they are asked "Delete this conversation?"
And confirming removes it from History, and they stay in "search for report"

Scenario: Cancelling a delete
Given the user is asked "Delete this conversation?"
When they cancel
Then the conversation stays in History

Scenario: Deleting the current conversation
Given the user is in "search for policy"
When they delete it
Then they are on `/assistant` with an empty chat and Workspace
And opening its old address shows "Conversation not found"

Scenario: Rename or delete fails
Given the assistant API fails
When the user renames or deletes a conversation
Then History keeps the old state and says "Couldn't save the change, try again"

## Manual Test Steps

1. Run `task dev`, create two conversations: "search for policy" and "search for report".
2. Rename "search for policy" to "Policy review", Enter → the new title; reload → still there.
3. Start renaming, press Esc → unchanged. Start renaming, clear it, Enter → unchanged.
4. While in "search for report", delete "Policy review" → asked "Delete this conversation?"; Cancel → still there;
   Delete → gone, still in "search for report".
5. Delete "search for report" while in it → `/assistant`, empty. Open its old URL → "Conversation not found".
6. Create `.assistant-fails`, try a rename → the old title stays with "Couldn't save the change, try again". Delete
   the flag.
7. Run `task e2e` and `task check` → both pass.

## Decisions

- Rename is inline (Chakra `Editable` or similar): Enter saves, Esc cancels, an empty name keeps the old one.
- Delete asks "Delete this conversation?" to confirm.
- Deleting the current conversation goes to `/assistant`.
- Both go through the API; the UI shows the change once the API confirms it.
