# 07: One fake Assistant API, held to the same contract as the real one

**User value:** a Layer owner tests against a fake Assistant API they can trust, because the fake and the real one
pass the same contract test, and a drift between them fails a check.

**Blocked by:** 03-every-file-belongs-to-a-layer

## User Stories

**As the** owner of the Assistant API contract, **I want** one contract test that every implementation runs, **so
that** I can change the contract in one place and see every implementation that no longer keeps it.

**As the** hooks or widgets owner, **I want** one fake Assistant API with the switches my stories and tests use, **so
that** I stop keeping my own.

Scenario: The real client and the app's own API keep the contract
When the developer runs the app Layer's check
Then the contract test runs against the real client talking to the app's own Assistant API, and passes

Scenario: The fake keeps the contract
When the developer runs the fakes' check
Then the same contract test runs against the fake, and passes

Scenario: A fake that drifts fails
Given the fake changed so it no longer announces a new Conversation first
When the developer runs `task check`
Then the fakes' check fails, naming the contract it broke

Scenario: Stories and tests use the one fake
When the developer opens the hooks tests and the widgets stories
Then they use the shared fake, with the same switches as before: fails, slow, streams, drops, recover

Scenario: Fakes stay out of the product
Given a non-test, non-story file that imports a fake
When the developer runs `task boundaries`
Then it fails, saying fakes are for tests and stories only

Scenario: Story decorators are story-only
Given a widget file that is not a story
When it imports a Storybook decorator or Storybook itself
Then `task boundaries` fails

Scenario: Nothing the user sees changes
When the developer runs `task check` and `task e2e`
Then both pass, and every story looks as before

## Manual Test Steps

1. `task check:app` → the Assistant API contract runs against the real client and the app's own API, and passes.
2. `task check:fakes` → the same contract runs against the fake, and passes.
3. Make the fake skip `conversation.start` → `task check` fails in the fakes check, naming the contract. Revert.
4. Import the fake from a widget that is not a story → `task boundaries` fails. Revert.
5. `pnpm storybook`, open the Assistant widgets' stories → they look and behave as before.
6. `task check` and `task e2e` → pass.

## Decisions

- One fake per core interface, in a `fakes` Layer that only `*.test.*` and `*.stories.*` files may import.
- Each core interface's contract test lives in core, beside the interface, as a test-only suite; every implementation
  and every fake runs it.
- A test that needs both sides of a contract (the client and the app's own API) lives in the app Layer, the only Layer
  that may import both: tests obey the same import rules as code.
- The fake merges today's story and test fakes, keeping their switches.
- Storybook decorators stay in widgets, in story-only files.
