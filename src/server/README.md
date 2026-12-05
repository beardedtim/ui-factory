# server

The app's own Assistant API (`ownAssistantApi` in `assistantApi.server.ts`: its Conversations, Workspaces and HTTP
answers), the search answer (`searchAnswer`) and the Manifest answer (`readManifest`). The app hands each what it
needs: the Assistant API gets its Engine, the documents, the Dev switches and its Conversation store, so there is no
module-level state, and a test passes in whatever it likes. The app's store is in memory, so a restart forgets the
Conversations. Without an Engine, the mock assistant's script writes the Replies; `unscriptedAssistantApi` makes the
Assistant API without the script, for a build that must have none of it.

Until the infrastructure and engines Layers exist (tickets 10 and 11), the Engines (Ollama, Together, the model input
and the system prompt), the fixture documents, the Manifest fixture and the Dev switches live here too.

- May import: core, shared.
- Packages: Node built-ins (`node:*`) and `yaml` (its tests: Vitest). Only the app may use the
  framework.
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and `task check:server`: every Vitest test that uses it, its own and the app's, which runs the Assistant API's
  Contract test against the client talking to the app's own Assistant API, without a running app. Tests use fake
  Ollama and Together servers.
