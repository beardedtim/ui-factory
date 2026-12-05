# 06: Only the app knows URLs

**User value:** the app owner can change any route's address in one place, and the widgets owner never has to touch
an address.

**Blocked by:** 03-every-file-belongs-to-a-layer

## User Stories

**As the** app owner, **I want** every address defined in the app Layer, **so that** moving a route touches only the
app.

**As the** widgets owner, **I want** the links my widgets show handed to me, **so that** my widgets show whatever
addresses the app uses.

Scenario: The nav and home cards link where they did
Given the user can use Search and the Assistant
When they open the home page
Then the nav and the cards link to /search and /assistant, as before

Scenario: History links where it did
Given a Conversation in History
When the user opens it
Then they go to /assistant/<its id>, as before

Scenario: Widgets know no address
When the developer searches the widgets Layer for `/search` or `/assistant`
Then no address is found outside stories and tests

Scenario: Changing an address in the app is enough
Given the app's address for Search changed to /find (as an experiment, then reverted)
When the user opens the home page
Then the nav and the card link to /find

## Manual Test Steps

1. `task dev`, open / → the nav and cards link to /search and /assistant.
2. Ask the Assistant a Question, then click it in History → the address is /assistant/<id>.
3. `grep -rn "'/search'\|'/assistant'" src/widgets --include='*.tsx' --include='*.ts'` (excluding stories) → nothing.
4. Change the Search link's address in the app Layer to /find → the nav and card show /find. Revert.
5. `task check` and `task e2e` → pass.

## Decisions

- Only the app Layer knows addresses; it hands the feature links and the address of a Conversation to widgets
  through context.
