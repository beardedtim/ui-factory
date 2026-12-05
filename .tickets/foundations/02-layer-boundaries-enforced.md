# 02: Layer boundaries enforced

**User value:** a developer (or agent) cannot quietly couple two layers: any import a layer isn't allowed to make
fails a check and says why.

**Blocked by:** 01-app-shell-runs

## User Stories

**As a** developer, **I want** each layer to import only what it is allowed to, **so that** I can throw any layer
away and rewrite it without touching the others.

Scenario: Allowed imports pass
Given code where every layer imports only from its allowed list
When the developer runs `task boundaries`
Then it passes

Scenario: A forbidden import fails
Given a component that imports from the hooks layer
When the developer runs `task boundaries`
Then it fails, names the file and the import, and says components may not import hooks

Scenario: Core stays pure
Given a core module that imports React or anything from another layer
When the developer runs `task boundaries`
Then it fails and says core may not import it

Scenario: Pages only arrange widgets
Given a page that imports a component or a hook directly
When the developer runs `task boundaries`
Then it fails and says pages may import only widgets

## Manual Test Steps

1. Run `task boundaries` on the clean tree → passes.
2. Add an import from `src/hooks` into a file in `src/components` and run `task boundaries` → fails, naming the
   file and the rule "components may not import hooks". Revert it.
3. Add `import React from "react"` to a file in `src/core` and run `task boundaries` → fails with the core rule.
   Revert it.
4. Add an import from `src/components` into a file in `src/pages` and run `task boundaries` → fails with the
   pages rule. Revert it.
5. Open the boundary rules file → each layer's allowed imports can be read in one place.

## Decisions

- Enforced with dependency-cruiser. The rules live in one readable file.
- Each layer has an explicit list of allowed imports:
  - core: nothing of ours, and no React
  - features: core
  - hooks: features, and types from core
  - components: types from core (Chakra only otherwise)
  - widgets: hooks, components, and types from core
  - pages: widgets, and types from core
  - app: anything
- Every layer may import from inside its own folder, and may `import type` from core (core is the shared
  domain vocabulary). Value imports from core are allowed only where listed.
- Components are pure presentation: they take props only.
