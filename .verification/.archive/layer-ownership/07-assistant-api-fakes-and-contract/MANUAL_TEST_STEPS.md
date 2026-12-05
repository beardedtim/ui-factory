# 07: One fake Assistant API, held to the same contract as the real one — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. `steps-1-4-output.txt` holds the
output of steps 1–4 as verified.

1. `task check:app`, or for the detail `pnpm vitest run --project unit src/app/assistantApi.test.ts --reporter verbose`.
   Expected: passes; "the client, talking to the app's own Assistant API, keeps the Assistant API contract", with one
   line per promise (announces a new Conversation first, starts no new one inside one, lists newest first, gives back
   nothing or fails for one it does not know, keeps no Turn for a stopped Reply, renames, deletes, applies a Workspace
   edit, fails an edit of an unknown Workspace).
2. `task check:fakes`
   Expected: passes; the same lines under "the fake Assistant API keeps the Assistant API contract", plus the hooks
   tests and widget stories built on the fake.
3. In `src/fakes/assistantApi.ts`, delete the line `yield { type: 'conversation.start', … }`, run `task check:fakes`.
   Expected: fails, with "the fake Assistant API keeps the Assistant API contract > announces a new Conversation
   first, titled by its Question, …" among the failures. Revert.
4. Add `import { fakeAssistantApi } from '../fakes/assistantApi'` (and use it) to `src/widgets/AssistantChat.tsx`, run
   `task boundaries`.
   Expected: fails with "for tests and stories only: src/widgets/AssistantChat.tsx → src/fakes/assistantApi.ts". Revert.
5. `pnpm storybook`, open the Assistant widgets' stories (AssistantChat, AssistantConversation, AssistantHistory,
   AssistantWorkspace).
   Expected: they look and behave as before: each play function finishes, with no error display (`5-*.png`).
6. `task check` and `task e2e`
   Expected: both pass.

## Re-recording step 5

Run `pnpm exec storybook dev -p 6107 --ci --no-open`, then
`node .verification/layer-ownership/07-assistant-api-fakes-and-contract/storybook-shots.mjs`.
Expected: one `<story>: renders` line per Assistant widget story, then
`All 43 Assistant widget stories render, no errors`, exit 0.

## Verified

2026-12-05 on `agentic/layer-ownership`, after merging with 04 and 06: steps 1–4 as expected (the contract's 10
promises pass against both; removing `conversation.start` failed 7 of them in the fake's run); step 5: all 43
Assistant widget stories render with no error display; `task check` passed, with every Layer check and the
end-to-end suite, 121 of 121.
