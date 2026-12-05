# 02: Layer boundaries enforced — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task. Nothing changes in the browser, so
there is no recording. The automated version of these scenarios is `boundaries.test.ts` (run by `task test`).

1. Run `task boundaries`.
   Expected: `✔ no dependency violations found (14 modules, 18 dependencies cruised)` and exit code 0.
2. Create `src/hooks/useTitle.ts` containing `export const useTitle = () => 'UI Factory'`, add
   `import { useTitle } from '../hooks/useTitle'` to `src/components/AppHeader.tsx`, and run `task boundaries`.
   Expected:
   ```
     error components may not import hooks: src/components/AppHeader.tsx → src/hooks/useTitle.ts
       components may import only types from core


   x 1 dependency violations (1 errors, 0 warnings). 15 modules, 19 dependencies cruised.
   ```
   followed by `task: Failed to run task "boundaries": exit status 1`.
   Revert: `git checkout src/components/AppHeader.tsx && rm src/hooks/useTitle.ts`.
3. Create `src/core/version.ts` containing `import React from "react"` and `export const reactVersion = React.version`,
   and run `task boundaries`.
   Expected:
   ```
     error core may not import react: src/core/version.ts → node_modules/.pnpm/react@19.3.1/node_modules/react/index.js
       core is pure domain logic: no React
   ```
   and the task fails with exit status 1. Revert: `rm src/core/version.ts`.
4. Add `import { AppHeader } from '../components/AppHeader'` to the top of `src/pages/HomePage.tsx` and run
   `task boundaries`.
   Expected:
   ```
     error pages may not import components: src/pages/HomePage.tsx → src/components/AppHeader.tsx
       pages may import only widgets, and types from core
   ```
   and the task fails with exit status 1. Revert: `git checkout src/pages/HomePage.tsx`.
5. Open `.dependency-cruiser.cjs`.
   Expected: the `mayImport` table at the top lists every layer's allowed imports in one place
   (core: nothing, features: core, hooks: features, components: nothing, widgets: hooks and components,
   pages: widgets, app: everything), under a comment saying every layer may also `import type` from core.
   Below it is the one extra rule: core may not import React.
6. Run `task --list`.
   Expected: `boundaries` is listed with its description, alongside `dev`, `lint` and `test`.

## Verified

2026-12-04, on `agentic/foundations`: steps 1–6 followed by the orchestrator; all expected results seen.
