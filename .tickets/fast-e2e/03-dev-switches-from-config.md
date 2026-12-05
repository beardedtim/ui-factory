# 03: Dev switches from config, not files

**User value:** the developer turns on Dev switches with env vars when starting the app, and each end-to-end test sets
its own Dev switches without touching any file, with short delays, so no test slows or breaks another and the
switched tests take a fraction of their time.

**Blocked by:** 02-env-files-per-build-mode

## User Stories

**As a** developer trying error and waiting states by hand, **I want** to set Dev switches with env vars when I start
`task dev`, **so that** there is no switches file to edit and forget to turn off before committing.

**As an** end-to-end test, **I want** to declare the Dev switches I need for myself only, **so that** other tests and
other servers never see them.

**As a** developer or agent, **I want** the suite's slow switches to use short delays, **so that** the suite does not
spend a minute waiting on purpose.

Scenario: A Dev switch by env var
Given the developer starts the app with search slowed by env var (such as `SEARCH_SLOW=1 task dev`)
When they search on `/search`
Then the searching indicator shows for 2 seconds before the results, as with today's `search.slow`

Scenario: Every Dev switch has an env var
Given the developer starts the app with one of the switches on: search fails, search slow, assistant fails,
assistant slow, assistant drops
When they try that state
Then the app fails, slows or drops just as today's switch does

Scenario: No switches file
When the developer looks for `config/dev.yaml` or `DEV_SWITCHES_FILE`
Then neither exists, and the app reads no file for Dev switches

Scenario: `task dev` keeps today's delays
Given the developer turns on assistant slow with no pace set
When they ask a Question
Then the Reply arrives a few words every 300 milliseconds, and each Step runs for 1.5 seconds, as today

Scenario: A test's Dev switches are its own
Given one test runs with search fails
When another test searches on the same server at the same time
Then the other test's search succeeds

Scenario: The suite's delays are short
Given `.env.e2e` sets short paces for the slow switches
When a test with assistant slow or search slow runs
Then it still sees the Reply stream in or the searching indicator, but waits a small part of today's time

Scenario: Switches are honoured only where allowed
Given the app runs from a production build, or from a build whose env file does not allow Dev switches
When a request asks for a Dev switch
Then it is ignored

## Manual Test Steps

1. `SEARCH_SLOW=1 task dev`, search on `/search` → the searching indicator for about 2 seconds, then the results.
2. Start `task dev` with each other switch's env var and try its state → failed search with Retry; "Something went
   wrong, try again"; a Reply streaming in slowly with Step spinners; "Response interrupted".
3. `task dev` with no switch → nothing fails or slows; `config/dev.yaml` is gone.
4. `task e2e` → every test passes, still one worker at a time; the statistics show the switched tests (such as the
   research and thinking ones) much faster than the baseline from ticket 01.
5. Read the glossary → **Dev switch** describes env vars and per-test switches, with no file.

## Decisions

- No files for Dev switches: env vars for people running `task dev`, per test (sent with each request) in the suite.
- `config/dev.yaml` and `DEV_SWITCHES_FILE` go away.
- Slow switches have a configurable pace; `task dev` keeps today's (300 ms per Event, 1.5 s per Step, 2 s per search);
  `.env.e2e` sets short ones.
- Dev switches are honoured only where the build's env file allows them; never in production (ticket 02).
- The suite stays at one worker here; ticket 05 makes it parallel.
