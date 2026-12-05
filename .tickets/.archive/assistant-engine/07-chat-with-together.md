# 07: Chat with a model on Together AI, started only by the developer

**User value:** the developer can switch the assistant from Ollama to a model on Together AI by changing one
setting, and nothing else in the system changes. The live Together key, which costs money, is only ever used when the
developer starts it or approves it.

**Blocked by:** 06-best-model-for-this-machine

## User Stories

**As the** developer, **I want** Together AI to be one more Engine, picked by a setting, **so that** I can try a
hosted model without the rest of the system knowing or caring which Engine writes the Replies.

**As the** developer, **I want** the live Together key used only when I start it or approve it, **so that** no test,
check, or agent spends my money without me knowing.

Scenario: A real Reply from Together
Given the developer runs `task dev:together`
When they ask "write a haiku about documents"
Then the model's thinking streams as "Thinking…", collapses to "Thought", and the model's haiku streams in

Scenario: It does what the Ollama engine does
Given the app runs with the Together engine
When the user asks "what does our travel policy say?", says "show me the reports", or follows up in the same Conversation
Then the Reply looks up documents, shows searches, and remembers the Conversation as it does with Ollama

Scenario: The server log says it is live
When `task dev:together` starts and the first Question is asked
Then the server log names the Together engine and its model, and warns that Replies cost money

Scenario: Plain dev, tests, checks and e2e never touch the key
Given the key file exists
When the developer runs `task dev`, `task test`, `task e2e`, `task check` or `task compare-models`
Then none of them has the Together key, and none calls Together

Scenario: An agent must ask first
Given an agent works in this project, in any permission mode
When it tries to run `task dev:together`
Then the developer gets an approval prompt, and the command runs only if they accept it
And the agent cannot read the key file at all

Scenario: The key is missing
Given `ASSISTANT_ENGINE=together` without a Together key
When the user asks a Question
Then the chat shows "Something went wrong, try again" with Retry
And the server log says the Together key is not set

Scenario: Together refuses
Given a bad key, an unknown model, no credit, or a rate limit
When the user asks a Question
Then the chat shows "Something went wrong, try again" with Retry
And the server log names Together's status and message, but never the key

Scenario: Together breaks mid-Reply
Given a Reply is streaming
When the connection to Together breaks
Then the partial Reply stays, marked "Response interrupted", with Retry

Scenario: Stop stops the model
Given a Reply is streaming
When the user clicks Stop
Then the Reply is marked "Stopped" and the request to Together is cancelled

Scenario: A runaway answer is capped
Given the model would write more than the token cap in one call
When it reaches the cap
Then the Reply ends with what it has
And the server log says it hit the cap

Scenario: The flag that fails every request still works
Given `.assistant-fails` exists
When the user asks a Question with the Together engine
Then the chat shows "Something went wrong, try again", without calling Together

## Manual Test Steps

The steps marked **(live)** spend money. Only the developer runs them, or approves an agent running them.

1. Run `task dev`, `task test` and `task e2e` → all behave as before. Check (as the ticket's verification shows how)
   that none of them had the Together key.
2. As an agent, try `task dev:together` → Claude Code asks the developer for approval. Try to read the key file →
   refused.
3. Start with `ASSISTANT_ENGINE=together task dev` and no key → asking shows "Something went wrong, try again"; the
   log says the key is not set.
4. **(live)** Run `task dev:together` → the log names the Together engine and `zai-org/GLM-5.3-Flash`, and warns that
   Replies cost money. Open `/assistant`.
5. **(live)** Ask "write a haiku about documents" → thinking streams and collapses to "Thought", then the haiku.
6. **(live)** Ask "what does our travel policy say?" → a "Searched for …" Step, and the Reply names the Travel
   Guidelines. Say "show me the reports" → the Workspace shows the search. Ask "which of those is newest?" → the
   Annual Report 2025.
7. **(live)** Ask "write 500 words about filing" and click Stop → "Stopped".
8. **(live)** Restart with `TOGETHER_MODEL=not-a-model task dev:together` and ask → "Something went wrong, try again";
   the log names Together's refusal and does not contain the key.
9. Read the diff → outside the code shared by the engines, only the Engine selection point and the new Together
   engine changed. The Assistant API, the UI, and the Ollama engine's behaviour did not.
10. Run `task check` → passes, with no Together key and no network.

## Decisions

- Together is one more Engine behind the Assistant API Engine seam (ADR 0003), turned on with
  `ASSISTANT_ENGINE=together`. Only the Engine selection point and the Together engine know about Together. The
  Assistant API, Event stream, UI, Conversations and e2e suite stay as they are. Keeping it that way is a goal of this
  ticket.
- It uses Together's OpenAI-compatible streaming chat completions, with the same tools (`search_documents`,
  `show_search`), model input, system prompt, 8-Step limit, failure, Stop and `.assistant-fails` behaviour as Ollama.
  The tool loop and model input are shared between the two engines, not copied.
- `TOGETHER_MODEL` picks the model, by default `zai-org/GLM-5.3-Flash`, the latest Z.AI Flash model on Together
  serverless ($0.15 / $0.50 per 1M input / output tokens, tool calling, always reasons). Its reasoning streams as
  Thinking. Together's docs don't confirm whether Flash streams it as `reasoning_content` or `reasoning`, so read
  both.
- `TOGETHER_MAX_TOKENS` caps each model call, by default 16384, since thinking counts toward it. Hitting the cap ends
  the Reply with what it has, and the log says so.
- The gate: `task dev:together` is the only thing that loads the key file and sets the engine. Plain `dev`, `test`,
  `e2e`, `check` and `compare-models` never see the key. If Vite or TanStack Start loads `.env.local` into the server
  by itself, move the key to a file nothing loads automatically, such as `.env.together`. Check that it stays
  gitignored and tell the developer to move their key. Verify the "never see the key" claim, don't assume it.
- Agents: the project's Claude settings get an **ask** rule on `task dev:together`, so every run needs the developer's
  approval in any mode, and a **deny** rule on reading the key file. AGENTS.md says agents never use the live engine
  without the developer's go-ahead.
- Failures, matching Ollama: a missing key fails before the Reply ("Assistant failed: TOGETHER_API_KEY is not set").
  A refusal fails before the Reply with Together's status and message. A break after the Reply began is "Response
  interrupted". The key never appears in logs, errors or Events.
- The server log names the Engine and model, with a "costs money" warning, when the live engine is used.
- Automated tests use a fake Together server, as the Ollama tests use a fake Ollama, and never the real key or the
  network.
- Record the decision in a new ADR, with the domain-modeling skill.
- Out of scope: running `compare-models` against Together, choosing the Engine or model in the UI, other providers,
  and automated tests that use the real key.
