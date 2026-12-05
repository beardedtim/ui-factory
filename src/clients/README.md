# clients

The browser's adapters to the outside: `assistantApi` is the Assistant API client, talking to whichever Assistant API
it is given the base URL of, through the `fetch` it is given, and `readAssistantEvents` reads the Events it sends back,
with the server-sent event format the app's own Assistant API writes with too (`src/assistant/serverSentEvents.logic.ts`).

- May import: core, shared.
- Packages: none (its tests: Vitest). Only the app may use the framework.
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and every Vitest test that uses it, its own and the app's, which runs the Assistant API's
  Contract test against the client talking to the app's own Assistant API, without starting a server.
