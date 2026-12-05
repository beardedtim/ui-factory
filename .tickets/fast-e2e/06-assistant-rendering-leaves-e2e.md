# 06: Assistant rendering leaves the end-to-end suite

**User value:** how the assistant's Replies look at each moment is checked by stories and hook tests in seconds, and
the end-to-end suite keeps only the assistant's full user journeys, so it is shorter and faster with no less
confidence.

**Blocked by:** 03-dev-switches-from-config

## User Stories

**As a** developer, **I want** every check of how a Reply looks (Markdown, Thinking, Steps and their spinners, text
streaming in, an interrupted Reply) to be a story or hook test, **so that** I learn of a break in seconds, not minutes.

**As a** reviewer, **I want** each removed end-to-end scenario to have its new home in the same change, **so that** no
behaviour loses its test.

Scenario: Rendering is checked below the end-to-end suite
When the developer runs `task test`
Then stories or hook tests check: Markdown in a Reply, Thinking, Steps and their spinners, a Reply streaming in, Stop
partway, and "Response interrupted" with its Retry

Scenario: The end-to-end suite keeps the journeys
When the developer reads the assistant spec files
Then they hold only full user journeys: asking and getting a Reply, History (open, rename, delete), the Workspace's
search, Proposals, a reopened Conversation, each failure the user sees with its Retry, and the other assistant

Scenario: Nothing is lost
Given the list of assistant end-to-end scenarios before this change
When the reviewer checks each removed one
Then a story or hook test in the same change checks the same behaviour

## Manual Test Steps

1. Before the change, list every assistant e2e test and what it checks; record the list in the verification folder.
2. After the change, map each removed test to its story or hook test → none is unmapped.
3. Break the Markdown rendering on purpose (locally) → `task test` fails within seconds; revert.
4. `task e2e` → passes; the statistics show fewer tests and a lower total than before this ticket.
5. Open Storybook → the moved states (Thinking, Steps with spinners, streaming, interrupted) each have a story.

## Decisions

- The end-to-end suite holds only full user journeys; how something looks, or what one piece does moment to moment,
  belongs in stories or hook tests.
- Each removed e2e test and its replacement land in the same change.
