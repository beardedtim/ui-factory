# 02: An env file per build mode — manual test steps

Run from the repo root after `pnpm install`. Needs go-task, Playwright's Chromium, and Ollama with `llama3.1:8b`
pulled (any local model will do: set it as `OLLAMA_MODEL`). Never run `task dev:together`. `record.mjs` drives the
browser for steps 1, 2, 4 and 6, and saves the video (`.webm`) and screenshot (`.png`) named in each step.

1. `task build:e2e`, then
   `node .verification/fast-e2e/02-env-files-per-build-mode/record.mjs 1-e2e-build-scripted-reply 3150 hello "I can search"`
   (it starts `vite preview` from the build, asks "hello" at `/assistant`, and stops the server).
   Expected: the scripted Reply, "I can search the documents for you. Try "search for policy"."
2. Write `.env.production` holding `ASSISTANT_ENGINE=ollama` and `OLLAMA_MODEL=llama3.1:8b`; `task build:production`;
   `grep -rc "I can search the documents" dist/server` → 0 in every file (no script in the build). Then
   `node .verification/fast-e2e/02-env-files-per-build-mode/record.mjs 2-production-build-ollama-reply 3151 "What is a travel policy? Answer in one sentence." policy`.
   Expected: a Reply written by Ollama (it searched for "travel policy" and names the Travel Guidelines document).
3. Remove the `ASSISTANT_ENGINE` line from `.env.production` and run `task build:production`.
   Expected: the build fails with "An Engine must be set: a production build has no scripted assistant, so
   .env.production must set ASSISTANT_ENGINE (ollama or together)" (`step-3-no-engine-build.txt`).
4. Restore `ASSISTANT_ENGINE=ollama`, rebuild, and start the production server with every Dev switch on, both today's
   way (`DEV_SWITCHES_FILE` pointing at a file with all five switches `true`) and ticket 03's env vars (`SEARCH_FAILS=1
   SEARCH_SLOW=1 ASSISTANT_FAILS=1 ASSISTANT_SLOW=1 ASSISTANT_DROPS=1`): run `record.mjs` with those in its env
   (`4a-production-every-switch-on-assistant`, question "Say hello in five words."), and
   `vite preview --port 3153` with the same env, then `curl "http://localhost:3153/search?q=policy"`.
   Expected: Ollama's Reply arrives whole, with no "Something went wrong" or "Response interrupted"; the search answers
   200 with results in well under the 2-second slow delay, and no "Search failed".
5. `git status --short --ignored | grep .env` and `git ls-files .env.e2e`.
   Expected: `.env.production` is listed only as ignored (`!!`); `.env.e2e` is tracked.
6. Delete `.env.production` and `dist/`. Run
   `RECORD_DEV=1 node .verification/fast-e2e/02-env-files-per-build-mode/record.mjs 6-task-dev-scripted-reply 3154 hello "I can search"`
   (`vite dev`, as `task dev` runs it; `.env.local` and `.env.together` exist in this checkout and must not be read).
   Expected: the scripted Reply, as before.
7. Read `.docs/adr/0007-env-file-per-build-mode.md` and the top of `.docs/adr/0005-together-engine.md`.
   Expected: 0007 says each build mode reads its own env file and replaces 0005's no-env-file rule; 0005 says that rule
   is superseded by 0007, and the rest stands.

## Verified

2026-12-05 on `agentic/fast-e2e` after merging ticket 02 (`task check` passed, e2e 121 of 121): every step as expected.
Step 2's Reply: "The travel policy is outlined in the "Travel Guidelines" document, which recommends booking trains and
hotels in line with the policy." Step 4: the Reply "Hello from the UI Factory."; search 200 in 0.67s with the Travel
Guidelines result. Step 3: the build exited non-zero with the message above.
