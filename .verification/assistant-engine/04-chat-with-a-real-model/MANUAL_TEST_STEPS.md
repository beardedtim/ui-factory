# 04: Chat with a real model through Ollama — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task, Playwright's Chromium, and Ollama running at
http://localhost:11434 (`ollama list` shows `gemma4:12b`; if not, run `ollama pull gemma4:12b`). A real model's words
differ on every run: the steps say what each Reply must show, not its exact text.

These steps were recorded with `gemma4:12b`, which thinks; the default model is now `ministral-3:14b`, which does
not ([ADR 0004](../../../.docs/adr/0004-default-model.md)). So first run `export OLLAMA_MODEL=gemma4:12b` in the shell
you start the app from, for every step below (step 9 overrides it on purpose).

1. Start the app with `ASSISTANT_ENGINE=ollama task dev` and open http://localhost:3000/assistant.
   Expected: the Assistant opens as usual.
2. Ask "write a haiku about documents".
   Expected: after a moment "Thinking…" shows with a spinner, open, its text growing as the model thinks
   (`1a-thinking.png`); once the answer starts it reads "Thought" with a chevron, collapsed, and a three-line haiku
   about documents streams in below it, written by the model (`1b-haiku.png`, `1-haiku-with-thinking.webm`). The haiku's
   lines show on one line of text: see the note below.
3. Say "my name is Sam", then, once its Reply is complete, ask "what is my name?".
   Expected: each Reply has its own "Thought", then text; the Reply to "what is my name?" says the name is Sam
   (`2-sam.png`, `2-remembers-the-name.webm`).
4. Reload the page, then click the first "Thought".
   Expected: after the reload the Conversation shows the same three Replies, each "Thought" collapsed then its text, as
   before the reload (`3a-reloaded.png`); clicking "Thought" shows the model's thinking for the haiku
   (`3b-thought-expanded.png`, `3-reload.webm`).
5. Click "New conversation", ask "write 500 words about filing", and click Stop once its text starts. Then run
   `journalctl -u ollama --since "1 minute ago" | grep "cancel task"`.
   Expected: the Reply stays as far as it came, marked "Stopped" (`4-stopped.png`, `4-stop.webm`); Ollama's log shows it
   cancelled the task the moment Stop was clicked, e.g.
   `2026-12-05T09:30:02-05:00 mothews-rog ollama[2201]: srv          stop: cancel task, id_task = 1633`.
   (`ollama ps` keeps listing the model, loaded but idle, until its keep-alive runs out: that is not generating.)
6. Create `.assistant-fails` in the repo root, ask "hello", then delete `.assistant-fails`.
   Expected: "Something went wrong, try again" with Retry, as with the script (`5-fails-flag.png`,
   `5-fails-flag.webm`).
7. Ollama breaking mid-Reply: stop the app, and start it with `ASSISTANT_ENGINE=ollama OLLAMA_URL=http://localhost:11500
   task dev`, with something on port 11500 that passes requests on to Ollama and breaks the connection once the answer
   has begun (`record.mjs` runs such a proxy; stopping the Ollama service mid-Reply does the same). Ask "write 500 words
   about filing".
   Expected: the partial Reply stays, its "Thought" and the text so far, marked "Response interrupted", with Retry
   (`6-interrupted.png`, `6-ollama-breaks-mid-reply.webm`). The app's log says:
   `Assistant broke mid-Reply: Ollama stopped before the Reply was complete (terminated)`
8. Ollama not running: restart the app with `ASSISTANT_ENGINE=ollama OLLAMA_URL=http://localhost:11999 task dev` (nothing
   listens there, which looks to the app like Ollama stopped), and ask "hello".
   Expected: "Something went wrong, try again" with Retry, and no new Conversation in History (`7-not-reachable.png`,
   `7-ollama-not-reachable.webm`). The app's log says:
   `Assistant failed: Ollama is not reachable at http://localhost:11999`
9. Restart the app with `ASSISTANT_ENGINE=ollama OLLAMA_MODEL=not-a-model task dev`, and ask "hello".
   Expected: "Something went wrong, try again" with Retry (`8-model-not-pulled.png`, `8-model-not-pulled.webm`). The
   app's log names the model:
   `Assistant failed: Ollama refused model "not-a-model": model 'not-a-model' not found`
10. Restart with plain `task dev` and ask "hello".
    Expected: the scripted Reply, "I can search the documents for you. Try "search for policy"."
    (`9-scripted-hello.png`, `9-script-by-default.webm`).
11. Edit `src/features/assistantSystemPrompt.md` (e.g. add "Always answer in French."), restart with
    `ASSISTANT_ENGINE=ollama task dev`, ask "hello", then undo the edit.
    Expected: the Reply follows the new wording; no code changed.
12. Stop the app, and run `task e2e` and `task check`, with or without Ollama running.
    Expected: both pass.

Note on step 2: a Reply's text is markdown, where single line breaks join into one paragraph, so a haiku written as three
lines shows as one. Changing that is a UI change, which this ticket leaves out.

## Re-recording

With Ollama running, nothing on ports 3100 or 11500, and no other dev server of this checkout, run
`node .verification/assistant-engine/04-chat-with-a-real-model/record.mjs`. It starts the app five times, with each
setting above and `OLLAMA_MODEL=gemma4:12b` (except step 9's), runs the breaking proxy itself, creates and deletes `.assistant-fails`, and reads Ollama's log with
`journalctl` for step 5. It takes about two minutes.
Expected: the haiku's Reply (`[Thought] | [text] …`), the three Replies live and after a reload (the same), Ollama's
`cancel task` line after Stop, the interrupted Reply's parts, and the app's log line for each failure, one
`<step>: as expected` line per recording, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `worktree-agent-a46a369542d9a8961`, after the review fixes (the Assistant API's functions renamed from
`mock…` to `assistantApi…`; Stop before Ollama answers no longer logs a failure; a test that Ollama's lines arrive whole
however they are split): `record.mjs` passed every step with no console errors, against `gemma4:12b`. Each Reply was
"Thought" then text, the same live and after a reload; the Reply to "what is my name?" said "Your name is Sam."; Ollama's
log showed `stop: cancel task` the second Stop was clicked; the interrupted Reply kept its Thought and partial text; the
app's log named each cause as in steps 7–9. I checked the screenshots. `task check` passed, with `task e2e` passing 120
of 120 tests and no Ollama used.

2026-12-05 on `agentic/assistant-engine`, after merging: `record.mjs` passed every step against `gemma4:12b`, with no
console errors; the log showed Ollama's `stop: cancel task` on Stop, and named the cause for the interrupted Reply,
the unreachable address and the missing model. I checked the screenshots (haiku after a collapsed "Thought", "Your
name is Sam.", "Response interrupted" with Retry). `task check` passed, including 120 of 120 e2e tests.

2026-12-05 on `worktree-agent-a740d420f869aeca0` (ticket 06), with `OLLAMA_MODEL=gemma4:12b` now set by `record.mjs`
since the default became `ministral-3:14b`: `record.mjs` passed every step, with no console errors (haiku after a
collapsed "Thought", "Your name is Sam.", Ollama's `stop: cancel task` on Stop, each failure's log line). I checked the
haiku screenshot.
