# 04: A restyle shows every story it changed

**Blocked by:** 02

**Goal:** `task check:look-and-feel` ends with a report of the stories that look different from main, so the product
person sees what they changed beyond what they meant to.

**Done when:**

- `task compare:stories` screenshots every story on main's merge-base and on the change, on this machine, and writes
  a report (changed, added, removed; before, after, difference) to a gitignored folder.
- No change to the look → the report is empty, twice in a row.
- Changing `AppHeader` lists its stories and every widget and page story that shows it.
- `check:look-and-feel` runs it and prints where the report is; `look-and-feel` shows the user the changed stories
  and merges only once they accept each.

**Decisions:**

- Compared against main at check time; no baseline images in the repo, so machines drawing fonts differently cause
  no false alarms.
- The report informs, it does not fail: a restyle is meant to change pictures.
