# Each build mode reads its own env file, and a production build has no Dev switches and no scripted assistant

A build of the app is for one thing, its build mode, and reads its settings from that mode's env file only:
`task build:e2e` (`vite build --mode e2e`) reads the committed `.env.e2e`, which holds no secrets, and
`task build:production` (`vite build`, `--mode production`) reads the gitignored `.env.production`, which holds a real
Engine's settings and secrets. `task start` (`vite preview`) serves the last build. This replaces the rule of
[ADR 0005](./0005-together-engine.md) that no env file is loaded: the dev server still loads none, and only
`task dev:together` loads `.env.together`.

## How a build reads its env file

A plugin in `vite.config.ts` (`buildSettings`) reads `.env.<mode>` from the project root, at build time only, and builds
its settings into the server's code, never the browser's, as `import.meta.env.BUILD_SETTINGS`. Not `.env`, `.env.local`
or `.env.<mode>.local`, which Vite's own env loading would add: a key left there must not reach a build, as ADR 0005
says of the dev server. When the server starts, the shell's wiring (`src/shell/wiring.server.edge.ts`) puts those settings under the
shell's: a setting given at start wins, so the e2e build's servers can still be told their features and Assistant API.
The built server, `dist/server`, holds the production settings, secrets included; `dist/` is gitignored.

## No Dev switches and no scripted assistant in production

A production build is `import.meta.env.MODE === 'production'`, a constant the build folds in:

- **No Dev switches**: the app gives the server every switch off, always, so the code that reads the Dev switches
  is not in the build. No env var at start, nor any request, can turn a switch on.
- **No scripted assistant**: the app gives its Assistant API only the Engine `ASSISTANT_ENGINE` names, never the
  scripted Engine, so the mock assistant's script is not in the build. The build fails unless `.env.production` sets
  `ASSISTANT_ENGINE` (`An Engine must be set: ...`), and the server fails at its first request to the assistant,
  logging the same, if the shell takes the Engine away at start.

`task dev` and the e2e build keep both: no Engine means the scripted assistant, and the Dev switches apply.

## Considered Options

- **No env file at all, every setting from the shell** (ADR 0005): dropped, as a deployment's settings then live
  nowhere in particular, and nothing stopped a production server answering from the script or failing on purpose.
- **Vite's own env loading (`envDir`, `loadEnv`)**: dropped. It also reads `.env` and `.env.local`, where a key could be
  left, and puts only `VITE_`-prefixed variables in `import.meta.env`, which the browser's code can read too.
- **Loading the env file when the server starts** (`node --env-file`): dropped, as the build could then not refuse a
  production build with no Engine, and the env file would have to travel with the build.
- **Leaving the script in a production build, unreachable behind a required Engine**: dropped, as the ticket asks for
  no scripted assistant at all, and leaving it out takes only a second way to make the Assistant API, without it.
- **Making the script an Engine of its own**: left for later. It needs the Dev switches and the Conversation store,
  which an Engine is not given; a second way to make the Assistant API is enough to leave it out.
