# server

The app's own Assistant API (`ownAssistantApi` in `assistantApi.server.ts`: its Conversations, Workspaces and HTTP
answers), the search answer (`searchAnswer`) and the Manifest answer (`readManifest`). The app hands each what it
needs: the Assistant API gets its Engine, the documents, the Dev switches and its Conversation store, so there is no
module-level state, and a test passes in whatever it likes. The app's store is in memory, so a restart forgets the
Conversations.

The Engines write the Replies, apart from the Assistant API, which gets every Reply through the `Engine` interface in
`engine.ts`, with the tools of the Reply (`replyTools`). Every Engine runs the Engine Contract test beside it
(`engine.contract.ts`). There are two:

- The scripted Engine (`scriptEngine` in `scriptEngine.server.ts`), the mock assistant's script, the only Engine the
  slow and dropped Reply switches affect.
- The model Engine (`modelEngine` in `modelEngine.server.ts`), with the model input, the system prompt and the tools,
  which asks a model through `AskModel`, written in the server's own words in `askModel.ts`, with its Contract test
  beside it (`askModel.contract.ts`): an Adapter in infrastructure does the asking, and `fakeModel.ts` stands in for
  it in tests.

The fixture documents, the Manifest fixture and the Dev switches live here too, until their own Adapters exist.

- May import: core, shared.
- Packages: Node built-ins (`node:*`) and `yaml` (its tests: Vitest). Only the app may use the
  framework.
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and `task check:server`: every Vitest test that uses it, its own and the app's, which runs the Assistant API's
  Contract test against the client talking to the app's own Assistant API, without a running app, and the Adapters'
  tests, which run the Contract test of asking a model. Tests use the fake model, or a stand-in for the outside system.
