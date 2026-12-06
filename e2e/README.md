# e2e

The end-to-end suite: Playwright specs that drive the app in a real browser, as a user meets it, against their own
servers of the E2e build. An owned area, not a Layer.

Each run builds the app afresh (`vite build --mode e2e`) into a folder of its own under `node_modules/.e2e-builds/`,
removed when the run ends, and starts every server from that build (`vite preview`), each told its Manifest when it
starts (`servers.ts`). Each run picks free ports for its servers, and a spec that runs another assistant gets free
ports for it and its server too, so worktrees run the suite side by side with nothing to set up
([ADR 0008](../.docs/adr/0008-e2e-suite-on-a-fresh-e2e-build.md)).

Each run ends with its statistics (`statistics.ts`, a reporter after `list`): its total time, the time before the
first spec, each spec file's time slowest first, and the 10 slowest tests. `task e2e -- e2e/<spec>.spec.ts` runs one
spec file. Nothing is enforced: a run passes or fails only on its tests.

A run runs up to 4 tests at once, fewer on a machine with fewer cores, all against the same servers; the list says how
many workers it uses. So each test acts on and checks only the Conversations it made, found by their addresses or its
own Questions and titles, never by being first or newest in History, and the app keeps no test-only reset.

Each test turns on the Dev switches it needs for itself only, `await setDevSwitch(page, 'search.fails', true)`
(`devSwitches.ts`): a cookie of its own browser context, so no other test sees it. The servers have `.env.e2e`'s
settings, such as the slow switches' short paces, from the build.

- May import: nothing from the app (`src/`). It keeps its own copy of what it needs, such as the Dev switches' names.
- Checked by: `task boundaries` (its rule in `.dependency-cruiser.cjs`, [ADR 0006](../.docs/adr/0006-layers.md)), and
  `task e2e`, which `task check` runs every time.

## Every Action Has a Journey

A restyle that drops a wire, such as a Delete button that no longer deletes, fails the suite, because some journey
clicks every action the hooks and Sessions offer. Journeys find things by role and name, so a restyle that keeps the words passes
untouched. Each row was checked by making the widget's handler do nothing and running the suite: the spec named failed.
A new action in `src/hooks`, or on a feature's Screen, gets a row and a journey.

| Action (hook)                                   | Widget                  | Journey that performs it                                                                    |
| ----------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------- |
| `search` (`useSearch`), on the Search page      | `SearchView`            | `search.spec.ts`: searching from the home page finds the documents                          |
| `search` (`useSearch`), in the Workspace        | `SearchView`            | `assistant-workspace-search.spec.ts`: changing the box to "report" shows its results        |
| `retry` (`useSearch`)                           | `SearchView`            | `search.spec.ts` and `assistant-workspace-search.spec.ts`: a search that fails, then Retry  |
| `open` a document (`useDocument`), on Search   | `SearchResults`         | `search.spec.ts`: clicking "Incident Report: Website Outage" opens it beside the results    |
| `retry` (`useDocument`)                         | `DocumentView`          | `search.spec.ts`: a document that couldn't be loaded, then Try again                        |
| `close` (`useDocument`)                         | `DocumentView`          | `search.spec.ts`: clicking "Close the document"                                             |
| `open` a document (`useSearchWidgetDocument`)   | `SearchResults`         | `assistant-workspace-search.spec.ts`: clicking "Incident Report: Website Outage"            |
| `close` (`useSearchWidgetDocument`)             | `SearchWidget`          | `assistant-workspace-search.spec.ts`: clicking "Back to results"                            |
| `retry` (`useDocumentWidget`)                   | `DocumentWidget`        | `assistant-opens-a-document.spec.ts`: a reopened document that couldn't be loaded, then Try again |
| `ask` (`useAssistant`)                          | `AssistantChat`         | `assistant.spec.ts`: typing "hello" and pressing Enter (and nearly every assistant journey) |
| `stop` (`useAssistant`)                         | `AssistantChat`         | `assistant-reopened-timeline.spec.ts`: a "think first" stopped partway                      |
| `retry` (`useAssistant`)                        | `AssistantChat`         | `assistant.spec.ts`: once the API works again, Retry asks "hello" again                     |
| `apply` (`useAssistant`)                        | `AssistantWorkspace`    | `assistant-proposes-changes.spec.ts`: clicking Apply                                        |
| `dismiss` (`useAssistant`)                      | `AssistantWorkspace`    | `assistant-proposes-changes.spec.ts`: clicking Dismiss                                      |
| `open` a Conversation (`useHistory`)            | `AssistantHistory`      | `assistant-conversations.spec.ts`: clicking the "policy" conversation in History            |
| `open` a new one (`useHistory`)                 | `AssistantHistory`      | `assistant-conversations.spec.ts`: clicking "New conversation"                              |
| `open` a new one (`useHistory`), from Not found | `AssistantConversation` | `assistant-conversations.spec.ts`: opening /assistant/nope, then "Start a new conversation" |
| `retry` (`useHistory`)                          | `AssistantHistory`      | `assistant-conversations.spec.ts`: History fails to load, then Retry                        |
| `rename` (`useHistory`)                         | `AssistantHistory`      | `assistant-rename-delete.spec.ts`: renaming "search for policy" to "Policy review"          |
| `remove` (`useHistory`)                         | `AssistantHistory`      | `assistant-rename-delete.spec.ts`: deleting "search for policy"                             |
| `retry` (`useCurrentConversation`)              | `AssistantConversation` | `assistant-conversations.spec.ts`: a conversation fails to load, then Retry                 |
