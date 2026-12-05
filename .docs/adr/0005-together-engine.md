# Together AI is one more Engine, and only `task dev:together`, started or approved by the developer, has its key

_Its rule that no env file is loaded is superseded by [ADR 0007](./0007-env-file-per-build-mode.md): each build mode
reads its own env file. The rest stands._

With `ASSISTANT_ENGINE=together`, a model on Together AI writes the Replies, as one more Engine behind the app's own
Assistant API ([ADR 0003](./0003-ollama-engine.md)). Only the Engine selection point
(`src/server/assistantEngine.server.ts`) and the Together Engine (`src/server/together.server.ts`) know about
Together; the Assistant API, the Event stream, the UI, Conversations and the e2e suite do not. Together's key costs the
developer money, so it lives in a file that only `task dev:together` loads, and agents must ask before they run it.

## The Engine

It asks Together's OpenAI-compatible streaming chat completions (`TOGETHER_URL`, by default
`https://api.together.xyz/v1`) for `TOGETHER_MODEL`, by default `zai-org/GLM-5.3-Flash`: Z.AI's latest Flash model on
Together serverless, at $0.15 / $0.50 per 1M input / output tokens, which calls tools and always reasons. Its reasoning
streams as Thinking, read from `reasoning_content` or `reasoning`, since Together's docs do not say which Flash sends.

It shares with the Ollama Engine everything but the wire format (`src/server/modelReply.server.ts`): the model input,
system prompt and tools, the tool loop with its 8-Step limit, and Stop. The model messages a Turn keeps stay in the
shape ADR 0003 gives them; the Together Engine turns them into OpenAI messages as it sends them (tool calls with JSON
arguments and an id, each tool result naming the call it answers) and leaves the thinking out.

- **The key is not set**: the Question fails before the Reply (`Assistant failed: TOGETHER_API_KEY is not set`).
- **Together refuses** (a bad key, an unknown model, no credit, a rate limit): the Question fails before the Reply with
  Together's status and message (`Assistant failed: Together refused model "x": 404 Not Found: ...`). The key is
  replaced by `[key]` in it, should Together quote it back, and appears in no log, error or Event.
- **Together breaks after the Reply began**: "Response interrupted" (`Assistant broke mid-Reply: Together stopped before
  the Reply was complete (...)`).
- **The token cap**: each call to the model may write `TOGETHER_MAX_TOKENS` tokens, by default 16384, since thinking
  counts toward it. A call that reaches it ends the Reply with what it has, any tool calls dropped, and the server log
  says so (`Together hit the token cap (16384 tokens) for model "x": the Reply ends here`).
- `.assistant-fails` fails every Question without calling Together. Since layer-ownership 02 these are Dev switches, and since fast-e2e 03 env vars or a test's cookies ([ADR 0009](./0009-dev-switches-by-env-and-request.md)).
- When the server first loads the Engine, at the first Question, the log names it and warns:
  `Assistant engine: Together AI, model "zai-org/GLM-5.3-Flash". Every Reply costs money.`

## The gate on the key

The key is `TOGETHER_API_KEY` in `.env.together`, which `.gitignore` keeps out of git (`.env.*`). `task dev:together`
is the only thing that loads it, with Task's `dotenv`, and it sets `ASSISTANT_ENGINE=together` too.

Not `.env.local`, where a key would usually go: TanStack Start's Vite plugin (`tanstack-start-core:load-env`) loads
every variable of `.env`, `.env.local` and `.env.development.local` into the dev server's `process.env`, whatever
Vite's `envDir` says, so every `task dev` and every e2e dev server would have the key. So the dev server loads no
`.env` file at all: `vite.config.ts` sets `envDir: false` and leaves that plugin out, and a key left in `.env.local` is
inert. The app needs none: its settings come from the shell. (Superseded by
[ADR 0007](./0007-env-file-per-build-mode.md): a build now reads its mode's env file, `.env.e2e` or
`.env.production`; the dev server still loads none.) Vitest, which does not use `vite.config.ts`, still loads
`.env` (not `.env.local` or `.env.together`). Nothing loads `.env.together` by itself. (Checked with dummy variables in
each file, `env-probe.mjs` in `.verification/.archive/assistant-engine/07-chat-with-together/`, and by `togetherKey.test.ts`.)

The project's Claude settings (`.claude/settings.json`) make every agent ask the developer before it runs
`task dev:together` (`Bash(*dev:together*)` too, so flags before the name or a prefix still ask), in any permission
mode, and deny it reading or editing `.env.together` and `.env.local`, as absolute-root globs (`//**/.env.together`)
that hold from any working directory, worktrees included. The Bash deny rules (`Bash(*.env.together*)`,
`Bash(*.env.local*)`) are best-effort only: they match commands that name the file, and a glob such as
`cat .env.tog*`, a search such as `grep -r TOGETHER .`, or a script that opens the file itself gets past them. Claude
Code also applies the Read deny rules to the shell commands it recognises, such as `cat` and `head`.

Automated tests use a fake Together server and a fake key, never the real one or the network.

## Considered Options

- **The key in `.env.local`**: dropped, since TanStack Start gave it to every dev server, the e2e suite's included.
  The dev server now loads no `.env` file, but the key stays in a file of its own, which nothing but
  `task dev:together` reads.
- **A copy of the Ollama Engine's tool loop for Together**: dropped, so the two cannot drift apart.
- **Choosing the Engine or model in the UI**, and running `compare-models` against Together: out of scope.
