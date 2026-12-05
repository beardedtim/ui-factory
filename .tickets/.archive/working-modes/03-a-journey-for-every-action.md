# 03: Every action the hooks offer has a journey

**Blocked by:** None

**Goal:** a restyle that drops a wire (a button that no longer deletes) fails the end-to-end suite, because some
journey clicks every action.

**Done when:**

- A table in `e2e/README.md` lists each action offered by `src/hooks` (ask, stop, rename, delete, search, accept or
  reject a proposal, …) beside the spec that performs it.
- Every row has a spec; missing ones are written. Fast-e2e 06 and 07 moved rendering out of the suite: check they
  did not take the only click on an action with them.
- Breaking each wire in turn in a widget (locally) fails the suite. Record which spec caught each.

**Decisions:**

- Journeys find things by role and name, so a restyle that keeps the words passes untouched.
