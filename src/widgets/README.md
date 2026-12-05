# widgets

Components wired to data and behaviour through hooks, and the Storybook decorators (`with*.tsx`) that give
them data in stories, through the fakes. Only stories may import the decorators.

Widgets know no Addresses: a widget that links somewhere takes the Address from `useAddresses`, which the app fills.
`task lint` fails on any string starting with `/` here, outside stories and decorators.

- May import: hooks, components, shared, and types from core (its stories: the fakes as well).
- Packages: React, Chakra (its stories and decorators: Storybook and TanStack Query as well).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Storybook stories, `task check:widgets`.
