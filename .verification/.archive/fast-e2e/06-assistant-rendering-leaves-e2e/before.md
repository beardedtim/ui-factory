# Assistant e2e tests before ticket 06

Every test in `e2e/assistant*.spec.ts` before this change, by spec file and `describe`, each named for what it checks.

Total: 86 tests in 11 spec files.

## `e2e/assistant-conversations.spec.ts`

- A new conversation gets its own address: asking "search for policy" on /assistant moves to /assistant/<id>, and History lists it, titled "search for policy", marked current
- A new conversation gets its own address: the new address replaces /assistant, so Back does not return to the empty conversation
- Reloading a conversation: after asking "search for policy", reloading shows the question and reply, and the Workspace shows "policy" and its results
- Newest first: with two conversations, the most recently started one is at the top of History
- Switching conversations: clicking the "policy" conversation in History shows its messages, its Workspace with "policy", and its address
- Back and Forward: after opening the "policy" conversation and then the "report" one, Back returns to "policy", and Forward to "report"
- Long titles: a first question longer than 40 characters is titled with its first 40, ending with "…"
- New conversation: clicking "New conversation" in a conversation goes to /assistant with an empty chat and an empty, collapsed Workspace, and adds nothing to History
- Unknown conversation: opening /assistant/nope says "Conversation not found", with a link that starts a new conversation
- Collapsing History: collapsing History gives the chat its space, and the toggle brings History back
- History fails to load: while the API fails, History says "Couldn't load conversations" with Retry; once it is back, Retry and the chat work

## `e2e/assistant-markdown.spec.ts`

- Formatted reply: asking "show me formatting" shows a heading, bold and italic text, both lists, inline code, a code block, a table and a link, all formatted
- Links: a link in a reply opens in a new tab, and cannot reach back to the app
- Raw HTML is not run: asking "show me html" shows the tags as plain text, and nothing runs
- Formatting while streaming: with replies streaming slowly, "show me formatting" is formatted as it appears, with no raw markdown symbols at any point
- The user's own messages: sending "**not bold**" shows it exactly as typed, not formatted

## `e2e/assistant-proposes-changes.spec.ts`

- No edit during the reply: asking "search for report" without touching the Workspace changes the widget to "report" directly, with no notice
- The user edits during the reply: changing the box to "audit" before the reply arrives keeps "audit", and a notice offers "report" with Apply and Dismiss
- Apply: clicking Apply removes the notice and shows "report" and its results, and "what am I looking at?" names "report"
- Dismiss: clicking Dismiss removes the notice and keeps "audit", and "what am I looking at?" names "audit"
- A newer proposal: asking "search for budget" and editing the box again before the reply makes the notice offer "budget" in place of "report"
- A new question clears the notice: sending "hello" removes the notice
- The Workspace is collapsed: collapsing the Workspace after editing it, during the reply, shows a dot on its toggle, and expanding it shows the notice

## `e2e/assistant-rename-delete.spec.ts`

- Renaming: renaming "search for policy" to "Policy review" with Enter shows the new title in History, also after a reload
- Cancelling a rename: pressing Esc while renaming "search for policy" keeps its title
- An empty name: clearing the name and pressing Enter keeps the title "search for policy"
- Deleting a conversation: deleting "search for policy" from "search for report" asks to confirm, then removes it, and the user stays in "search for report"
- Cancelling a delete: cancelling "Delete this conversation?" keeps the conversation in History
- Deleting the current conversation: deleting "search for policy" while in it goes to /assistant with an empty chat and Workspace, and its old address is not found
- Rename or delete fails: while the API fails, renaming keeps the old title and History says "Couldn't save the change, try again"
- Rename or delete fails: while the API fails, deleting keeps the conversation and History says "Couldn't save the change, try again"

## `e2e/assistant-reopened-timeline.spec.ts`

- Reopening from History: after asking "think first", opening another Conversation and then this one from History shows its thinking, steps and text in the same order, thinking reading "Thought" and steps collapsed
- Reloading the page: after asking "research policy", reloading shows its steps and text as before, the steps collapsed
- Expanding a kept part: in a reopened "think first", expanding the first "Thought" and the step shows the same thinking and found titles as when it was live
- A failed step stays failed: a "research policy" whose search failed still shows its step failed, with the same wording, once reopened
- A plain Reply is unchanged: a reopened "hello" shows its text as before, with no thinking or steps
- Stopped and interrupted Replies are still not kept: with replies streaming slowly, a "think first" stopped partway does not show once reopened

## `e2e/assistant-search.spec.ts`

- The assistant opens Search: asking "search for policy" expands the Workspace, showing Search with "policy" and the matching documents, and the reply gives the count
- The assistant opens Search: the stream carries a Workspace event with the widget name, the Query and the results
- Asking with "find": asking "find report" shows Search with "report" and its results
- The assistant changes the search: asking "search for report" after "policy" shows "report" and its results in the same Search widget
- The assistant changes the search: a collapsed Workspace expands again to show the new search
- No matches: asking "search for zzzz" shows "No results for "zzzz"", and the reply says no documents were found
- Same results as the Search page: /search?q=policy shows the same documents the Assistant showed for "search for policy"
- The user collapses the Workspace: collapsing and expanding the Workspace still shows "policy" and its results
- Events the UI does not know, from another assistant: an event for an unknown widget: the reply still shows and the Workspace is unchanged
- Events the UI does not know, from another assistant: an event for an unknown widget leaves an empty Workspace empty and collapsed
- Events the UI does not know, from another assistant: an unknown event type: the reply still shows and nothing else changes

## `e2e/assistant-steps.spec.ts`

- A step appears while it runs: with replies streaming slowly, asking "research policy" shows "Searching for "policy"" with a spinner, which turns into what it found
- Steps and text come in the order they happen: with replies streaming slowly, "research policy" shows text, a step, another step, then more text, each below the one before, as they arrive
- Looking inside a step: expanding "Searched for "policy" · 5 documents" lists the titles it found, and collapsing it hides them again
- A step finds nothing: asking "research zzzz" shows the step "Searched for "zzzz" · no documents", and expanding it shows nothing found
- A step fails: while searching fails, "research policy" marks its step failed, "Search for "policy" failed", and the reply still finishes
- Looking something up leaves the Workspace alone: with the Workspace showing a search for "report", asking "research policy" leaves "report" there, and no Proposal appears
- Showing a search is unchanged: asking "search for policy" opens Search for "policy" in the Workspace, and the reply shows no step
- Stopped mid-step: with replies streaming slowly, clicking Stop while a step of "research policy" runs leaves the reply as far as it came, "Stopped", with no spinner

## `e2e/assistant-streaming.spec.ts`

- Text streams in: with replies streaming slowly, asking "hello" shows the reply a few words at a time until it is complete
- The Workspace changes mid-reply: with replies streaming slowly, asking "search for policy" shows the "policy" results while the reply is still appearing
- Stopping a reply: clicking Stop while "hello" streams cancels it: the reply stays where it was, marked "Stopped", and Send is back
- The stream drops: when the stream breaks after part of "hello"'s reply, the partial reply stays, marked "Response interrupted", with Retry
- The stream drops: once the stream works again, Retry asks "hello" again and shows the full reply
- Nothing arrived: when the request fails before any reply arrives, "Something went wrong, try again" shows with Retry, as before

## `e2e/assistant-thinking.spec.ts`

- Thinking streams: with replies streaming slowly, asking "think first" shows "Thinking…" with a spinner, open, its text growing as it is written
- Thinking collapses once the Reply moves on: with replies streaming slowly, once the step of "think first" starts the thinking reads "Thought", collapsed
- Reading the thinking afterwards: expanding a "Thought" shows its full thinking, and collapsing it hides it again
- Thinking anywhere in the timeline: with replies streaming slowly, "think first" shows thinking, a step, text, more thinking and more text, each in the order it came
- Stopped while thinking: with replies streaming slowly, clicking Stop while "think first" thinks marks the Reply "Stopped", and its thinking keeps what came, with no spinner
- A Reply without thinking: asking "hello" shows the Reply as before, with no thinking part

## `e2e/assistant-workspace-search.spec.ts`

- Typing in the Workspace search: changing the box to "report" shows "Searching…", then the results for "report", and the chat does not change
- Typing in the Workspace search: the edit goes to the Assistant API as a plain request, to the Workspace the API made, and its answer carries the results
- The assistant is told on the next question: after the user changed the box to "report", "what am I looking at?" names "report" and its count
- Nothing open: "what am I looking at?" with nothing in the Workspace gets the default reply
- Clearing the box: clearing the box shows "Search the documents", and "what am I looking at?" says nothing is searched yet
- The user's search fails: a failing search shows "Search failed, try again", and Retry shows the results once it works
- The Workspace survives the user's edit: after the user changed the box to "report", "search for policy" shows "policy" and its results

## `e2e/assistant.spec.ts`

- The Assistant layout: shows History saying "No conversations yet", the chat with a message box and Send, and a collapsed Workspace
- The Assistant layout: expanding the Workspace shows "Nothing in the Workspace yet" next to the chat, with a handle that resizes the two
- The Assistant layout: collapsing the Workspace again hides it
- Asking a question: typing "hello" and pressing Enter shows "hello" on the right, then the reply on the left
- Asking a question: "Assistant is thinking…" shows, and Send shows as Stop, until the reply arrives
- Send with an empty box: Send is disabled for an empty box or only spaces, and pressing Enter sends nothing
- Several questions: asking "hi again" after "hello" shows both questions and replies in order, the newest in view
- The assistant fails: asking "hello" while the API fails keeps the message and shows "Something went wrong, try again" with Retry
- The assistant fails: once the API works again, Retry asks "hello" again and shows the reply, without a second "hello"
- The mock answers over the real seam: with the base URL setting at its default, the reply comes from the mock as a stream of events
- Pointing at another assistant: with the base URL setting pointing at another server, the reply comes from that server
