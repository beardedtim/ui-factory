# Two Working modes: one for the person who reads the code, one for the person who uses the product

> Amended by [ADR 0012](./0012-features-by-folder-files-by-role.md): in a feature folder, `/look-and-feel` may change
> the views and pages and their stories (`*.view.*`, `*.page.*`), and uses the Sessions as they are.

There was one way to work: every change started from a ticket in user-facing words, was built by subagents in
worktrees with a review subagent, and ended in recorded verification. That suited someone who never reads the code, and
was ceremony for someone who reads every diff. Now the user picks a Working mode, a skill that owns its whole process:

- **`/nuts-and-bolts`**, for engineering, who read the code: the agent may change anything. It agrees a plan in chat,
  builds in the session, and hands over the diff once `task check` passes. It writes a ticket only when the work spans
  sessions, and records no verification: the diff is the review.
- **`/look-and-feel`**, for product, who judge the product by using it: the agent may change only the `components`,
  `widgets` and `pages` Layers and their stories, and uses the hooks as they are. A Restyle ships once `task check` and
  `task e2e` pass, with recorded verification. A Prototype is stories on fake data, titled `Prototypes/…`. Anything
  that needs real logic becomes a Handoff ticket, written with `flesh-it-out`, which engineering builds with
  `/nuts-and-bolts`.

`AGENTS.md` only orients, and asks which mode before anything changes. The Layers of ADR 0006 already separate the look
from the logic, so `/look-and-feel` needs no new boundary, only a smaller set of Layers.

## Considered Options

- **One flow for everyone**: the old way, and dropped. Its tickets, worktrees and recordings were the right evidence
  for product and needless weight for engineering.
- **`/look-and-feel` building through `make-it-so`** (subagents in worktrees, a review subagent, squash-merge): dropped,
  with `make-it-so` itself. A restyle touches three Layers; its checks, which product cannot edit, and its recorded
  verification are its review.
- **Hard permissions per mode** (edit rules in `.claude/settings.json`, or a check that fails a `/look-and-feel`
  change outside its Layers): not yet. The skill text says what each mode may touch, and the user sees the change.
