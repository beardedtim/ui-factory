# app

The shell: TanStack Start entry, router, routes, server functions (`serverFunctions.ts`) and providers. The only
Layer that uses the framework, TanStack Start and Router.

It puts the server Layer together, once, in one module, `serverLayer.server.ts`: the app's own Assistant API
(`assistant`), given its Engine (the one `src/assistant/assistantEngine.edge.ts` makes, the only reader of
`ASSISTANT_ENGINE` and the Ollama and Together settings and key, which it hands to the OpenAI chat Adapter beside it;
or else the scripted Engine), Search's fixture documents Adapter, the Dev switches and an
in-memory Conversation store; the search answer (`search`), given the same Adapter and the Dev switches; and the Manifest
answer (`manifest`), given the features `FEATURES` names, if set, or else the fixture Manifest Adapter. A real
documents API is an edge file in `src/search`, and a real Manifest API an Adapter in infrastructure, each picked there. The Dev switches are those of the request being answered: the env vars' and the request's own
cookies' ([ADR 0009](../../.docs/adr/0009-dev-switches-by-env-and-request.md)). Each API route under `routes/api/assistant/` only registers its handlers from
`src/assistant/assistantApiRoutes.edge.ts`, which pass the request on to `assistant`, and the server functions use only `manifest`;
Search's own server function (`src/search/searchDocuments.edge.ts`) uses `search`. The root route hands every Search
session that server function (`SearchOutside`), and `routes/search.tsx` only registers Search's route
(`src/search/searchRoute.edge.tsx`).
Its settings are the shell's, over those a build took from its mode's env file (`.env.e2e`, `.env.production`); a
Production build gives the server no Dev switches and no scripted Engine, so `ASSISTANT_ENGINE` must name one
([ADR 0007](../../.docs/adr/0007-env-file-per-build-mode.md)).
`assistantApiUrl.ts` says where the Assistant API is (the `ASSISTANT_API_URL` setting, or the app's own).

The only Layer that knows Addresses: `addresses.ts` says where each page is (`addresses.test.ts` checks a route answers
at each), and the root route hands them to the widgets through `AddressesProvider` and to pages as props.

- May import: every Layer.
- Packages: React, Chakra, TanStack Query, Router, Router SSR Query and Start (its tests: Vitest as well).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Vitest tests, and the end-to-end suite. The Assistant API's Contract test against the client talking to the
  app's own Assistant API is the Assistant's (`src/assistant/ownAssistantApi.edge.test.ts`).
