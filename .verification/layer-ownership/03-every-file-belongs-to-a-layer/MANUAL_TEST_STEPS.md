# 03: Every file belongs to a Layer — manual test steps

Run from the repo root after `pnpm install`. Needs go-task. Nothing in the browser changes, so there is no recording;
`boundaries-output.txt` holds the output of each step as verified.

1. `task boundaries`
   Expected: "no dependency violations found".
2. Add `src/utils/x.ts` containing `export const x = 1`, run `task boundaries`.
   Expected: fails with `belongs to no Layer: src/utils/x.ts`, listing the Layers. Delete `src/utils`.
3. Add `import { useQuery } from '@tanstack/react-query'` and `export const q = useQuery` to the top of
   `src/components/SearchBox.tsx`, run `task boundaries`.
   Expected: fails with `components may not use this package: src/components/SearchBox.tsx →
   node_modules/@tanstack/react-query/...`, then the components Layer's packages (react, @chakra-ui/react,
   react-markdown, remark-gfm, remend). Revert.
4. Add `import { readFileSync } from 'node:fs'` and `export const r = readFileSync` to the top of
   `src/hooks/useAssistant.tsx`, run `task boundaries`.
   Expected: fails with `hooks may not use this package: src/hooks/useAssistant.tsx → fs`. Revert.
5. Add `src/shared/twice.ts` with `export const twice = (n: number) => n * 2`; import and re-export it from
   `src/components/SearchBox.tsx` and `src/features/searchState.ts`; run `task boundaries`.
   Expected: passes. Then add `import { useState } from 'react'` (and use it) to `src/shared/twice.ts`.
   Expected: fails with `shared may not use this package: src/shared/twice.ts → node_modules/react/...`, "shared may
   import nothing of ours, and use no packages … no React or I/O". Revert both.
6. `pnpm vitest run boundaries.test.ts`
   Expected: 19 tests pass.
7. Read `.docs/adr/0006-layers.md`.
   Expected: a table of every Layer (core, shared, features, clients, server, infrastructure, engines, hooks,
   components, widgets, pages, app, fakes), what belongs there and what it may import, and why the Layer is the unit of
   ownership.
8. Read `.docs/GLOSSARY.md`.
   Expected: it defines **Layer**.
9. `task check` and `task e2e`
   Expected: both pass.

## Verified

2026-12-05 on `agentic/layer-ownership`, after merging with ticket 02: steps 1–8 as expected (see
`boundaries-output.txt`); `task check` passed, running every touched Layer's check and the end-to-end suite, 120 of
120. When merged, the check caught ticket 02's new `yaml` package in features at once; features now lists it.
