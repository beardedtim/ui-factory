# widgets

Components wired to data and behaviour through hooks, and the Storybook decorators (`with*.tsx`) that give
them data in stories, through the fakes. Only stories may import the decorators.

Widgets know no Addresses: a widget that links somewhere takes the Address from the shell's `useAddresses`
(`src/shell/outside.session.tsx`), which the app fills, and the one Storybook decorator with Fake ones.
`task lint` fails on any string starting with `/` here, outside stories and decorators.

- May import: hooks, components, shared, types from core, and a feature folder's logic, sessions and views (its
  stories: the fakes as well).
- Packages: React, Chakra (its stories and decorators: Storybook and TanStack Query as well).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Storybook stories.
