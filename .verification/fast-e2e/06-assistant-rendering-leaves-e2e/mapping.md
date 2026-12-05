# Where each removed assistant e2e test now lives

32 of the 86 tests in [before.md](before.md) left the end-to-end suite; 54 stay. Each removed test is listed under its
old spec file and `describe`, with the stories (Storybook play functions, run by Vitest's `storybook` project) and
Vitest tests that now check the same behaviour. A story is named as its export; a Vitest test as `describe` › `it`.

The rendering moves to `ChatMessages` stories, given a Conversation at the moment to check. What makes the Reply that
way, moment by moment, is checked one Layer down: the Conversation (`src/features/conversation.test.ts`), the session
hook (`src/hooks/useAssistant.test.tsx`), the chat widget with the fake Assistant API
(`src/widgets/AssistantChat.stories.tsx`), and the app's own Assistant API with its Dev switches
(`src/server/assistantApi.server.test.ts`). The page's layout moves to `AssistantPage` stories, which run in a real
browser, so they measure where each part is and drag the Workspace's handle.

New in this change: the hook tests "the Workspace changes mid-reply" and "looking something up leaves the Workspace
alone", the stories `AReplyWithoutThinkingOrStepsShowsOnlyItsText`, `TheLayout` and
`DraggingTheHandleResizesTheChatAndTheWorkspace`, the click in `LinksOpenInANewTab`, the no-parts check in
`ReloadingAConversation`, and the no-"Response interrupted" check in `TheAssistantFails`. Everything else already
existed.

Abbreviations: **CM** `src/components/ChatMessages.stories.tsx`, **AC** `src/widgets/AssistantChat.stories.tsx`,
**ACo** `src/widgets/AssistantConversation.stories.tsx`, **conv** `src/features/conversation.test.ts`, **hook**
`src/hooks/useAssistant.test.tsx`, **api** `src/server/assistantApi.server.test.ts`, **AP**
`src/pages/AssistantPage.stories.tsx`.

## `e2e/assistant-markdown.spec.ts` (deleted, 5 of 5)

| Removed e2e test | Now checked by |
| --- | --- |
| Formatted reply: asking "show me formatting" shows a heading, bold and italic text, both lists, inline code, a code block, a table and a link, all formatted | CM `FormatsAReply`; api › assistantApiQuestion › "formatted reply: answers "show me formatting", in any case, with a sample of every markdown element it formats" |
| Links: a link in a reply opens in a new tab, and cannot reach back to the app | CM `LinksOpenInANewTab`: the link goes to its address with `target="_blank"` (a new tab) and `rel="noopener noreferrer"` (the new tab gets no `window.opener`), and clicking it reaches the browser untouched by the app; the story stops the click there, so no tab opens while the stories run. That the browser honours `target` and `rel` is the browser's job, not ours |
| Raw HTML is not run: asking "show me html" shows the tags as plain text, and nothing runs | CM `RawHtmlIsNotRun` (also `ImagesAndScriptLinksAreNotFollowed`); api › assistantApiQuestion › "raw HTML is not run: answers "show me html", in any case, with raw HTML including a script tag" |
| Formatting while streaming: with replies streaming slowly, "show me formatting" is formatted as it appears, with no raw markdown symbols at any point | CM `FormatsAReplyWhileItStreams` (unclosed bold, a table waiting for its header row, part-way Replies) |
| The user's own messages: sending "**not bold**" shows it exactly as typed, not formatted | CM `TheUsersOwnMessagesShowAsTyped` |

## `e2e/assistant-thinking.spec.ts` (deleted, 6 of 6)

| Removed e2e test | Now checked by |
| --- | --- |
| Thinking streams: with replies streaming slowly, asking "think first" shows "Thinking…" with a spinner, open, its text growing as it is written | CM `ThinkingStreamsOpenWithASpinner`; conv › thinking › "thinking streams: a thinking part appears in the Reply, its text growing as it is written"; api › thinking first › "thinking streams: its thinking comes a few words at a time" |
| Thinking collapses once the Reply moves on: with replies streaming slowly, once the step of "think first" starts the thinking reads "Thought", collapsed | CM `ThinkingCollapsesOnceTheReplyMovesOn` (and `ThinkingCollapsesOnceTheReplyEnds`) |
| Reading the thinking afterwards: expanding a "Thought" shows its full thinking, and collapsing it hides it again | CM `ReadingTheThinkingAfterwards` |
| Thinking anywhere in the timeline: with replies streaming slowly, "think first" shows thinking, a step, text, more thinking and more text, each in the order it came | CM `ThinkingAnywhereInTheTimeline`; conv › thinking › "thinking anywhere in the timeline: thinking, a step, text, more thinking and more text, each in the order it came"; api › thinking first › ""think first", in any case: thinks, looks something up in a step, says what it found, thinks again, and answers" |
| Stopped while thinking: with replies streaming slowly, clicking Stop while "think first" thinks marks the Reply "Stopped", and its thinking keeps what came, with no spinner | CM `StoppedWhileThinking`; conv › thinking › "stopped while thinking: the Reply is stopped, and keeps the thinking that came"; hook › "stopping a reply: keeps the Reply where it was, marked stopped, and cancels the request" |
| A Reply without thinking: asking "hello" shows the Reply as before, with no thinking part | CM `AReplyWithoutThinkingOrStepsShowsOnlyItsText` (new) |

## `e2e/assistant-steps.spec.ts` (deleted, 8 of 8)

| Removed e2e test | Now checked by |
| --- | --- |
| A step appears while it runs: with replies streaming slowly, asking "research policy" shows "Searching for "policy"" with a spinner, which turns into what it found | CM `AStepShowsWithASpinnerWhileItRuns`, `ADoneStepShowsWhatItDidWithoutASpinner`; conv › steps › "a step appears while it runs, and turns into what it did, with what it found, when it is done"; api › looking something up › "replies stream slowly while assistant.slow is on: a step runs for 1.5 seconds, so its spinner can be seen" |
| Steps and text come in the order they happen: with replies streaming slowly, "research policy" shows text, a step, another step, then more text, each below the one before, as they arrive | CM `StepsAndTextShowInTheOrderTheyCame`; conv › steps › "steps and text come in the order they happen: text after a step is a new part below it"; api › looking something up › ""research policy": says it will look, searches the documents, finding every match as /search does, and reads the closest in two steps, then answers" |
| Looking inside a step: expanding "Searched for "policy" · 5 documents" lists the titles it found, and collapsing it hides them again | CM `LookingInsideAStep` |
| A step finds nothing: asking "research zzzz" shows the step "Searched for "zzzz" · no documents", and expanding it shows nothing found | CM `AStepThatFoundNothingSaysSoInside`; api › looking something up › "a step finds nothing: "research zzzz" searches in one step that found no documents, and says so" |
| A step fails: while searching fails, "research policy" marks its step failed, "Search for "policy" failed", and the reply still finishes | CM `AFailedStepIsMarkedFailed`; conv › steps › "a step fails: it is marked failed, and the Reply carries on"; api › looking something up › "a step fails while search.fails is on: the step is marked failed, and the Reply still finishes" |
| Looking something up leaves the Workspace alone: with the Workspace showing a search for "report", asking "research policy" leaves "report" there, and no Proposal appears | hook › the Search widget in the Workspace › "looking something up leaves the Workspace alone: a Reply with a step keeps the search shown, and holds no Proposal" (new: Search shows "report", a Reply with a step comes, "report" stays and there is no Proposal); api › looking something up › "looking something up leaves the Workspace alone: no Workspace Event, and none for the Conversation" (the app's assistant sends none for "research policy") |
| Showing a search is unchanged: asking "search for policy" opens Search for "policy" in the Workspace, and the reply shows no step | api › looking something up › "showing a search is unchanged: "search for policy" takes no step"; hook › "the assistant opens Search in the Workspace, with its Query and results, and replies" |
| Stopped mid-step: with replies streaming slowly, clicking Stop while a step of "research policy" runs leaves the reply as far as it came, "Stopped", with no spinner | CM `StoppedMidStepLeavesNoSpinner`; conv › steps › "stopped mid-step: the step left running is unfinished, so it no longer runs" |

## `e2e/assistant-streaming.spec.ts` (deleted, 6 of 6)

| Removed e2e test | Now checked by |
| --- | --- |
| Text streams in: with replies streaming slowly, asking "hello" shows the reply a few words at a time until it is complete | AC `TextStreamsIn`; CM `TextStreamsIn`; hook › "text streams in: shows the Reply as each piece arrives, until it is complete"; api › "replies stream slowly while assistant.slow is on: each Event comes 300 milliseconds after the one before" |
| The Workspace changes mid-reply: with replies streaming slowly, asking "search for policy" shows the "policy" results while the reply is still appearing | hook › "the Workspace changes mid-reply: shows the results the assistant opened while the Reply is still arriving" (new); api › "the Workspace changes mid-reply: opens Search for "search for policy" after the first words, with the matching documents, and says how many it found" |
| Stopping a reply: clicking Stop while "hello" streams cancels it: the reply stays where it was, marked "Stopped", and Send is back | AC `StoppingAReply`; CM `MarksAStoppedReply`; hook › "stopping a reply: keeps the Reply where it was, marked stopped, and cancels the request"; conv › streaming replies › "stopping a reply: keeps the Reply where it was, marked stopped, and a new Question can be asked" |
| The stream drops: when the stream breaks after part of "hello"'s reply, the partial reply stays, marked "Response interrupted", with Retry | AC `TheStreamDrops`; CM `MarksAnInterruptedReplyAndOffersRetry`; hook › "the stream drops: keeps the partial Reply, marked interrupted, and Retry asks the same Question again and shows the full Reply"; api › "the stream drops while assistant.drops is on: it ends after part of the Reply, without message.end" |
| The stream drops: once the stream works again, Retry asks "hello" again and shows the full reply | AC `TheStreamDrops`; hook › "the stream drops: keeps the partial Reply, marked interrupted, and Retry asks the same Question again and shows the full Reply" |
| Nothing arrived: when the request fails before any reply arrives, "Something went wrong, try again" shows with Retry, as before | e2e `assistant.spec.ts` › The assistant fails › "asking "hello" while the API fails keeps the message and shows "Something went wrong, try again" with Retry" (kept: the same switch, question and checks, all but "Response interrupted" being hidden); AC `TheAssistantFails` (now also checks no "Response interrupted" shows); CM `MarksAnInterruptedReplyAndOffersRetry` (no "Something went wrong" on an interrupted Reply) |

## `e2e/assistant.spec.ts` (5 of 11 removed)

| Removed e2e test | Now checked by |
| --- | --- |
| Asking a question: "Assistant is thinking…" shows, and Send shows as Stop, until the reply arrives | AC `ThinkingUntilTheReplyArrives`; CM `SaysTheAssistantIsThinking`, `SaysNothingWhenNoReplyIsPending` |
| Send with an empty box: Send is disabled for an empty box or only spaces, and pressing Enter sends nothing | AC `SendWithAnEmptyBox` (types spaces and Enter in the real chat: Send stays disabled, no message shows); hook › "sends nothing for an empty question, or one of only spaces"; conv › canAsk › "refuses an empty Question, or one of only spaces" |
| The Assistant layout: shows History saying "No conversations yet", the chat with a message box and Send, and a collapsed Workspace | AP `TheLayout` (the same checks, History left of the chat left of the Workspace toggle); AP `TheWorkspaceStartsCollapsed` |
| The Assistant layout: expanding the Workspace shows "Nothing in the Workspace yet" next to the chat, with a handle that resizes the two | AP `DraggingTheHandleResizesTheChatAndTheWorkspace` (drags the handle 150px left in the story's real browser: the chat narrows and the Workspace widens by over 100px) |
| The Assistant layout: collapsing the Workspace again hides it | AP `TheWorkspaceToggleCollapsesAndExpandsIt` |

## `e2e/assistant-reopened-timeline.spec.ts` (2 of 6 removed)

| Removed e2e test | Now checked by |
| --- | --- |
| Expanding a kept part: in a reopened "think first", expanding the first "Thought" and the step shows the same thinking and found titles as when it was live | ACo `ReopenedConversationShowsItsTimeline` (expands the kept Thought and Step); api › thinking first › "keeps the Turn with its Reply's whole timeline: its thinking, step and text, in order"; conv › reloading a conversation › "reopening from History: shows each Reply's thinking, steps and text in the order they were kept, each step done" |
| A plain Reply is unchanged: a reopened "hello" shows its text as before, with no thinking or steps | ACo `ReloadingAConversation` (now also checks the Reply has no parts but its text); conv › reloading a conversation › "shows each Turn the Assistant API kept, answered, oldest first" |

## What stays in the end-to-end suite

Full journeys only: asking and getting a Reply, and over the real seam (`assistant.spec.ts`); the other assistant
(`assistant.spec.ts`, `assistant-search.spec.ts`); History, open, switch, rename and delete
(`assistant-conversations.spec.ts`, `assistant-rename-delete.spec.ts`); the Workspace's search
(`assistant-search.spec.ts`, `assistant-workspace-search.spec.ts`); Proposals (`assistant-proposes-changes.spec.ts`); a
reopened Conversation (`assistant-reopened-timeline.spec.ts`); and each failure the user sees with its Retry. The
layout tests of `assistant.spec.ts` left too: how the page is laid out, and what its handle does, is one page's look,
and the `AssistantPage` stories run in a real browser that measures and drags.

Unmapped: none.
