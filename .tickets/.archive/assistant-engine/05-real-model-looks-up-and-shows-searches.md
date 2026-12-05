# 05: The real model looks things up and shows searches

**User value:** a developer chatting with the real model sees it look up documents to answer, as steps in the
timeline, and open a search in the Workspace when asked to show one, knowing what the user is looking at.

**Blocked by:** 04-chat-with-a-real-model

## User Stories

**As a** user, **I want** the assistant to look up documents to answer me, and to show me a search when I ask for
one, **so that** its answers are based on the documents and I can see them myself.

Scenario: Looking up to answer
Given the app runs with the Ollama engine
When the user asks "what does our travel policy say?"
Then the Reply shows one or more steps such as "Searched for "travel policy" · 2 documents"
And the answer is about those documents
And the Workspace does not change

Scenario: Several lookups in one Reply
When the user asks a Question that needs more than one lookup
Then each lookup shows as its own step, in order, with the model's text and thinking between them

Scenario: Showing a search
When the user asks "show me the reports"
Then the Workspace opens Search with a Query the model chose, such as "report", and its results
And the Reply talks about what it shows

Scenario: Showing a search after the user edited it
Given the user changes the Workspace's Query while the model is replying
When the model shows a search
Then the user's search stays and the model's search is offered as a Proposal, as with the script

Scenario: Only one search shown per Reply
When the model tries to show a second search in the same Reply
Then the Workspace keeps the first, and the model goes on answering

Scenario: What am I looking at
Given the Workspace shows Search for "report"
When the user asks "what am I looking at?"
Then the Reply describes the "report" search and its documents

Scenario: Follow-ups know earlier lookups
Given the model looked up "travel policy" in an earlier Turn
When the user asks "which of those is newest?"
Then the Reply answers from the documents it found before

Scenario: Too many lookups
Given the model keeps looking things up
When a Reply reaches 8 steps
Then no more steps appear, and the model answers with what it has

Scenario: A lookup fails
Given searching the documents fails
When the model looks something up
Then the step shows as failed, and the model still answers

Scenario: The timeline is kept
When the user reopens a Conversation with lookups and a shown search
Then each Reply shows its thinking, steps and text as they were, and the Workspace the shown search

## Manual Test Steps

1. Start the app with `ASSISTANT_ENGINE=ollama task dev` and open `/assistant`.
2. Ask "what does our travel policy say?" → steps "Searched for …" appear in the Reply, the answer uses the found
   documents, the Workspace stays empty. Expand a step → the found titles.
3. Ask "show me the reports" → the Workspace opens Search with the model's Query and its results.
4. Ask "what am I looking at?" → the Reply describes that search.
5. Ask "which of those is newest?" → answered from the earlier results.
6. Ask "show me the policies", and type a new Query in the Workspace while the Reply streams → a Proposal shows with
   Apply and Dismiss.
7. Create `.search-fails`, ask "what does our travel policy say?" → a failed step, and the model still answers.
   Delete it.
8. Reload → every Reply's timeline as it was, and the Workspace shows the last search.
9. Run `task e2e` and `task check` → both pass, with no Ollama needed.

## Decisions

- The model has two tools. `search_documents` looks up documents in the same fake documents as `/search`, returns
  them to the model only, and shows as a step; it never changes the Workspace. `show_search` opens Search in the
  Workspace with a Query, by `workspace.update`, or `workspace.proposal` if the user edited it since the Question,
  exactly as the script does.
- `show_search` works at most once per Reply: a second call is refused and the model is told it already showed one.
- The system prompt tells the model to show a search when the user asks to see, find or search for something, and to
  look up documents when it needs facts to answer.
- At most 8 steps per Reply; then the model is told to answer with what it has.
- A failed lookup is a failed step; the model is told it failed and carries on.
- The Context snapshot goes into what the model is given, so it knows what the user is looking at; built in the same
  swappable place as ticket 04.
- Earlier Turns are replayed to the model with their tool calls and full results, in order, but not their thinking.
  The Assistant API keeps each Turn's raw model messages for this, privately; they are never sent to the UI.
- Out of scope: tools beyond these two, specific UI for particular steps.
