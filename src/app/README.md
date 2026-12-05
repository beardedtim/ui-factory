# app

What is left of the old app Layer until the Assistant's screens move into its folder (feature-roles ticket 05). The
shell itself, the router, the routes, the server functions, the server's wiring, the Addresses and the one provider,
is now `src/shell/` ([ADR 0012](../../.docs/adr/0012-features-by-folder-files-by-role.md)).

- `routes/`: the Assistant's routes, each named for its Address: its page, and the app's own Assistant API's HTTP
  routes, which only register their handlers from `src/assistant/assistantApiRoutes.edge.ts`. The shell's routes
  (`src/shell/routes.edge.ts`) take in every route file in this folder as it is.
- `assistantApiUrl.ts`: says where the Assistant API is (the `ASSISTANT_API_URL` setting, or the app's own).

- May import: every Layer, and every role of a feature folder.
- Packages: React, Chakra, TanStack Query, Router, Router SSR Query and Start (its tests: Vitest as well).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  its Vitest tests, and the end-to-end suite.
