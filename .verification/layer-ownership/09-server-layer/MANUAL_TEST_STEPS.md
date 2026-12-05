# 09: The server Layer — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium; step 5 needs Ollama running with
`ministral-3:14b` pulled. `steps-1-3-output.txt` holds the output of steps 1–3 as verified.

1. `ls src/features`
   Expected: only conversation, searchState and workspace (code and tests) and the README: no `*.server.ts`, no Engine
   code.
2. `task boundaries`, and read the `server` entry in `.dependency-cruiser.cjs`.
   Expected: passes; server imports only core and shared, and uses `node:*` and `yaml`.
3. `task check:server`
   Expected: passes, without a running app (171 tests: the server's own, and the app's contract run of the client
   against the server's Assistant API).
4. `task dev`, on /assistant ask "search for policy", then in New conversations "research travel" and "think first".
   Expected: the scripted Replies as before: Search for "policy" opens in the Workspace (`4a-search-for-policy.png`);
   a `Searched for "travel"` Step (`4b-research-travel.png`); Thought, a Step, text, Thought, "The closest is **Annual
   Leave Policy**" (`4c-think-first.png`). Rename "search for policy" to "Policy review" and delete "research travel":
   History shows both changes (`4d-renamed-and-deleted.png`). Restart `task dev` and reload: History is empty
   (`4e-after-restart-history-empty.png`). Videos: `4a-scripted-replies.webm`, `4d-rename-delete-restart.webm`.
5. `ASSISTANT_ENGINE=ollama task dev`, ask "what does our travel policy say?".
   Expected: a model Reply with a lookup Step, `Searched for "…"` (`5-ollama-reply-with-lookup.png`,
   `5-ollama-looks-up.webm`). Its words differ each run.
6. `task check` and `task e2e`
   Expected: both pass.

Not verified by hand here: the `ASSISTANT_API_URL` scenario (covered by the end-to-end suite's other-assistant specs)
and `task dev:together` (live, costs money; never run without the developer's go-ahead).

## Re-recording steps 4–5

With nothing on ports 3140–3141, run `node .verification/layer-ownership/09-server-layer/record.mjs`. It restarts its
scripted server itself for step 4, which logs an `ECONNRESET` from the stopped server; that is expected.
Expected: three `<step>: as expected` lines, the start of the model's Reply, then
`Every step as expected, no page or console errors`, exit 0.

## Verified

2026-12-05 on `agentic/layer-ownership`, after merging: steps 1–3 as expected; `record.mjs` passed steps 4–5 (the
model's Reply: `Searched for "travel" · 1 document`, then a summary of the Travel Guidelines) with no page or console
errors; `task check` passed, with every Layer check and the end-to-end suite, 121 of 121.
