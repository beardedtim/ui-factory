# Two Working modes: one for the person who reads the code, one for the person who uses the product

> Amended by [ADR 0013](./0013-features-and-roles.md), which says what a view, a page and a Session are.

There was one way to work: every change started from a ticket in user-facing words, was built by subagents in
worktrees with a review subagent, and ended in recorded verification. That suited someone who never reads the code, and
was ceremony for someone who reads every diff. Now the user picks a Working mode, a skill that owns its whole process:

- **`/nuts-and-bolts`**, for engineering, who read the code: the agent may change anything. It agrees a plan in chat,
  builds in the session, and hands over the diff once `task check` passes. It writes a ticket only when the work spans
  sessions, and records no verification: the diff is the review.
- **`/look-and-feel`**, for product, who judge the product by using it: the agent may change only the views
  (`*.view.tsx`), the pages (`*.page.tsx`) and their stories, in any feature, and uses the Sessions as they are. A
  Restyle ships once `task check` and `task e2e` pass, with recorded verification. A Prototype is stories on fake data, titled `Prototypes/…`. Anything
  that needs real logic becomes a Handoff ticket, written with `flesh-it-out`, which engineering builds with
  `/nuts-and-bolts`.

`AGENTS.md` only orients, and asks which mode before anything changes. The roles of ADR 0013 already separate the
look from the logic, so `/look-and-feel` needs no new boundary, only a smaller set of roles.

## The limit on `/look-and-feel` is checked

`task look` fails when a change touched a file outside the look, names each one, and says it is a Handoff. The look
is six patterns: `src/**/*.view.tsx`, `src/**/*.page.tsx`, `src/**/*.view.stories.tsx` and
`src/**/*.page.stories.tsx`, new files and Prototypes included, plus Handoff tickets (`.tickets/*/*.md`) and recorded
verification (`.verification/**`). Everything else fails it: logic, Sessions, edge files, every test, `e2e/`, the
Guard files, the docs, the skills, and what is archived. The patterns are written once, in the check
(`lookAndFeelLimit.ts`, a Guard file), and a test fails when the look-and-feel skill does not name the same ones.

What a change touched is every file that differs from where the checkout left `main` (the merge-base): committed,
staged, edited, or not yet known to git. A deleted file counts, and a renamed one by both its names. `LOOK_BASE`
names another branch to compare with, for a checkout whose `main` is not where the change started.

**The mode is known by which command is run, and by nothing stored.** The look-and-feel skill makes `task look` part
of its "done when", beside `task check` and `task e2e`; the nuts-and-bolts skill never mentions it, and `task check`
does not run it, so engineering is not limited. The limit therefore holds as far as the agent follows its skill and
the user sees the result of `task look`: it tells an honest agent, before the user ships, that it strayed. It does
not stop an agent that never runs it.

## Considered Options

- **One flow for everyone**: the old way, and dropped. Its tickets, worktrees and recordings were the right evidence
  for product and needless weight for engineering.
- **`/look-and-feel` building through `make-it-so`** (subagents in worktrees, a review subagent, squash-merge): dropped,
  with `make-it-so` itself. A restyle touches views, pages and stories; its checks, which product cannot edit, and
  its recorded verification are its review.
- **Hard permissions per mode in `.claude/settings.json`** (edit rules that deny everything outside the look): dropped.
  The settings are one file for both modes, so the mode would have to be stored somewhere to switch them, and they
  bind one agent's tools, not what the change touched.
- **A file that says which mode the session is in**, read by `task check`: dropped. It is a control file: state
  beside the code that someone must write, remember to remove, and never commit, and `task check` would say different
  things about the same tree.
- **An env var or flag that makes `task check` apply the limit** (`MODE=look-and-feel task check`): the same check
  under another name, and it makes "is this change OK" depend on who asks. A separate task keeps `task check` the
  same for everyone.
- **Telling the mode from the branch name, or from the change itself** (only views touched, so it must be a restyle):
  a naming rule nobody asked for, or a guess that passes exactly the changes the limit exists to catch.
