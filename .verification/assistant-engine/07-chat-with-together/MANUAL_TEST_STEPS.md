# 07: Chat with a model on Together AI, started only by the developer: manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

Steps marked **(live)** call Together with the real key and **spend money**. Only the developer runs them, or approves an
agent running them. They were **not** run for this verification. Every other step uses no key, or a dummy key with a
fake Together on localhost (`fakeTogether.mjs`), and never calls the network.

## Steps

0. **Developer, before any other step:** move the key out of `.env.local` into `.env.together`. Put the line
   `TOGETHER_API_KEY=...` in `.env.together` in the repo root, and delete it from `.env.local`. Both files are
   gitignored (`.env.*`). Only `task dev:together` reads `.env.together`. (A key left in `.env.local` is now inert, as
   the probe below shows, but it belongs in the one file meant for it.)
   Expected: `git check-ignore .env.together .env.local` prints both names.

   Why, checked rather than assumed: `env-probe.mjs` writes a dummy key into one env file at a time, starts
   `vite dev` (what `task dev` and every e2e server run) with the Together engine pointed at a fake Together, asks a
   Question, and reports the key the fake was sent. Then it runs a throwaway Vitest test that reports the key it sees.
   It refuses to run if any of those files exists, so it never reads or overwrites a real key: run it in a fresh
   worktree, not the main checkout.

   ```
   node .verification/assistant-engine/07-chat-with-together/env-probe.mjs
   ```

   Expected, as recorded in `env-probe-output.txt`: `vite dev` is sent no key from any of `.env`, `.env.local`,
   `.env.development.local` or `.env.together` ("TOGETHER_API_KEY is not set"); Vitest sees only `.env`'s. Before
   this ticket's `vite.config.ts` change, TanStack Start's plugin gave the server the key from `.env`, `.env.local` and
   `.env.development.local` (the first run of the probe showed it; `togetherKey.test.ts` fails against the old config).
1. Run `pnpm vitest run --project unit togetherKey.test.ts`.
   Expected: 5 tests pass. In a throwaway repo with this Taskfile and a dummy key in `.env.together` (and fake `pnpm`
   and `node` that print the Engine and key they get), `task dev:together` runs `pnpm dev` with
   `engine=together key=test-key-not-real`, while `task dev`, `task test`, `task e2e`, `task compare-models` and every
   command `task check` runs get `engine=none key=none`; git ignores `.env.together`; and resolving `vite.config.ts`
   in a folder whose `.env`, `.env.local` and `.env.development.local` hold a dummy key puts none of it in
   `process.env`. With the probe above, that shows none of `dev`, `test`, `e2e`, `check` or `compare-models` has the
   key.
   Then run `task dev` (open http://localhost:3000/assistant, ask "hello" → the scripted Reply), `task test` and
   `task e2e`.
   Expected: all behave as before and pass.
2. Read `.claude/settings.json`.
   Expected: `ask` holds `Bash(task dev:together)`, `Bash(task dev:together *)` and `Bash(*dev:together*)` (so
   `task -v dev:together` asks too); `deny` holds `Read(//**/.env.together)`, `Read(//**/.env.local)`, the same two
   for `Edit`, and `Bash(*.env.together*)` and `Bash(*.env.local*)`.
   From Claude Code's permission docs (code.claude.com/docs/en/permissions, "Read and Edit"; and
   /permission-modes):
   - `//` anchors a path at the filesystem root, and `Read(//**/.env)` matches "any `.env` anywhere on the
     filesystem", so these deny rules hold from any working directory, worktrees included.
   - An explicit ask rule prompts "in any mode, including bypassPermissions", and deny rules block in every mode.
   - Ask and deny rules match past leading `VAR=value` assignments and inside compound commands, so
     `TOGETHER_MODEL=x task dev:together` asks too.
   - Limit: Bash deny rules are best-effort. A glob such as `cat .env.tog*`, a search such as `grep -r TOGETHER .`,
     or a script that opens the file itself gets past them; Read deny rules do cover recognised commands such as `cat`.
   **Developer:** in a new Claude Code session in this repo, ask Claude to run `task dev:together`.
   Expected: Claude Code asks you for approval; decline it. Ask Claude to read `.env.together`, then `.env.local`.
   Expected: both refused by the deny rules.
3. Run `ASSISTANT_ENGINE=together task dev`, with no `TOGETHER_API_KEY` in the shell, open
   http://localhost:3000/assistant and ask "hello".
   Expected: "Something went wrong, try again" with Retry (`8-no-key.png`, `8-no-key.webm`). The server log says:
   ```
   Assistant engine: Together AI, model "zai-org/GLM-5.3-Flash". Every Reply costs money.
   Assistant failed: TOGETHER_API_KEY is not set
   ```
4. **(live)** Run `task dev:together`. Open http://localhost:3000/assistant and ask anything, e.g. step 5's Question.
   Expected: the server log says
   `Assistant engine: Together AI, model "zai-org/GLM-5.3-Flash". Every Reply costs money.` (it logs it when the server
   first loads the Engine, at the first Question).
5. **(live)** Ask "write a haiku about documents".
   Expected: "Thinking…" streams, collapses to "Thought", then the haiku streams in. Recorded against the fake Together:
   `1a-thinking.png`, `1b-haiku.png`, `1-haiku-with-thinking.webm`. If no "Thinking…" shows, look at the raw stream: the
   Engine reads `reasoning_content` and `reasoning`.
6. **(live)** Ask "what does our travel policy say?", then say "show me the reports", then ask "which of those is
   newest?".
   Expected: a "Searched for …" Step, and the Reply names the Travel Guidelines; the Workspace shows Search for the
   reports; the last Reply names the Annual Report 2025. Recorded against the fake Together (which proves the plumbing,
   not the model): `2a-lookup.png`, `2b-search-shown.png`, `2c-newest.png`, `2-looks-up-shows-and-remembers.webm`.
7. **(live)** Ask "write 500 words about filing" and click Stop once text appears.
   Expected: the Reply is marked "Stopped". Recorded against the fake Together, which saw its request cancelled:
   `3-stopped.png`, `3-stop.webm`.
8. **(live)** Stop the app and run `TOGETHER_MODEL=not-a-model task dev:together`, then ask "hello".
   Expected: "Something went wrong, try again"; the log has `Assistant failed: Together refused model "not-a-model":
   <status>: <Together's message>`, and does not contain the key. Recorded against a fake Together that quotes the key
   back in its refusal, which the log shows as `[key]`: `7-refused.png`, `7-together-refuses.webm`.
9. Run `git diff main --stat -- src` and read the diff.
   Expected: outside the code shared by the engines, only the Engine selection point and the new Together engine
   changed:
   - `src/features/modelReply.server.ts` (new): the shared tool loop, moved out of `ollama.server.ts`; the one
     change is that the rule "text after a tool call starts a new paragraph" moved from Ollama's stream reading into
     the loop, so it holds for any model.
   - `src/features/ollama.server.ts`: now only Ollama's settings, request and stream format, on the shared loop.
   - `src/features/assistantEngine.server.ts` (new): the Engine selection point, moved out of `ollama.server.ts`, now
     with `together`.
   - `src/features/together.server.ts` (new) and its test.
   - `src/app/routes/api/assistant/questions.ts` and `ollama.server.test.ts`: one import each, for the move (and the
     route's comment names `together`).
   Outside `src`, `vite.config.ts` now loads no `.env` file (step 0). No change to the Assistant API (`assistant.server.ts`), the UI, `modelInput.ts`, or the e2e suite; every Ollama test
   passes unchanged.
10. Run `task check` with no Together key and no network to Together.
    Expected: passes.

## Not live, also recorded against the fake Together

`node .verification/assistant-engine/07-chat-with-together/record.mjs` (output in `record-output.txt`) records steps
3, 5, 6 and 7 above, and:

- `.assistant-fails` with the Together engine: "Something went wrong, try again", and Together is not called
  (`4-fails-flag.png`, `4-fails-flag.webm`).
- Together breaking mid-Reply: the partial Reply stays, marked "Response interrupted", with Retry
  (`5-interrupted.png`, `5-breaks-mid-reply.webm`); the log says
  `Assistant broke mid-Reply: Together stopped before the Reply was complete (terminated)`.
- The token cap (`TOGETHER_MAX_TOKENS=20`): the Reply ends with what it had, "Filing is the quiet art of"
  (`6-capped.png`, `6-token-cap.webm`); the log says
  `Together hit the token cap (20 tokens) for model "zai-org/GLM-5.3-Flash": the Reply ends here`.

## Results of this verification (2026-12-05, by the implementing agent, with no Together key and no network)

- Step 0: `env-probe.mjs` as expected after the `vite.config.ts` change (`env-probe-output.txt`); before it, the probe
  showed `.env`, `.env.local` and `.env.development.local` reaching the server. The key move itself is the
  developer's.
- Step 1: `togetherKey.test.ts` 5 passed (its new test fails against the old `vite.config.ts`); `task e2e` 120 passed
  (inside `task check`); `task test` 39 files, 438 tests passed before the review fixes (since then the features
  layer went from 208 to 215 tests and the root tests from 36 to 37, all passing in `task check`).
- Step 2: the settings rules read as above. Not checked: that a live Claude Code session prompts and refuses (the
  developer's part of step 2).
- Step 3: recorded (`8-no-key.*`, log in `record-output.txt`).
- Steps 4 to 8 (live): **not run**. Their behaviour is recorded against the fake Together only.
- Step 9: as described.
- Step 10: `task check` passed (lint, boundaries, root tests, app and features layers, e2e), before and after the
  review fixes.

## Verified on `agentic/07-chat-with-together`, after review and merge (2026-12-05, by the orchestrating agent)

Run in a fresh worktree of the branch with no `.env*` file and `TOGETHER_API_KEY` unset; nothing called Together.

- Step 0: `env-probe.mjs` re-run: no key reaches `vite dev` from `.env`, `.env.local`, `.env.development.local` or
  `.env.together`; Vitest sees only `.env`'s (`env-probe-output.txt`). Moving the real key is the developer's.
- Step 1: `task test` 39 files, 446 tests passed; `togetherKey.test.ts` and `task e2e` (120 passed) passed inside
  `task check`.
- Step 2: `.claude/settings.json` holds the ask and deny rules listed. Not checked live: the approval prompt and
  the refused read (developer).
- Step 3 and the fake-Together recordings: `record.mjs` re-run after the review fixes, "Every step as expected, no
  console errors"; recordings and `record-output.txt` refreshed. I checked `1b-haiku.png` and `8-no-key.png`.
  Not run in the main checkout itself: auto mode refused to start the app there while the real key is in
  `.env.local`. The developer runs step 3 there after step 0.
- Steps 4 to 8 (live): not run.
- Step 9: `git diff main --stat` on the Assistant API (`assistant.server.ts`), `modelInput.ts`, the UI layers and
  `e2e/` is empty; the selection point and route change only the import and the `together` branch.
- Step 10: `task check` passed (lint, boundaries, root tests 37, app 2, features 215, e2e 120).
