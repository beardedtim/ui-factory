# The Assistant API is one HTTP endpoint that streams our own Events as Server-Sent Events

The Assistant talks to exactly one seam, the Assistant API at a configured base URL, so the scripted mock can be
swapped for the real LLM agent by changing configuration only. Asking a Question is `POST <base URL>/questions`
with a JSON body `{ "question": string, "conversation"?: string, "workspace"?: Context snapshot }` (see
Conversations and Context snapshot below). The answer is a `text/event-stream` response of our own Events:
provider-neutral, stream-shaped from day one, and easy to extend. The user's Edits of the Workspace, and loading,
renaming and deleting Conversations for History, are plain requests to the same base URL (see Edits and Conversations below).

## Events

Each Event is one server-sent event: its `event:` field is the Event's type, its `data:` field a JSON object with the
rest of the Event.

| Type                 | Data                                                       | Meaning                                                                                                  |
| -------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `conversation.start` | `{ "id": string, "title": string }`                        | The API made a new Conversation for this Question; sent first (see Conversations below).                 |
| `message.start`      | `{ "id": string }`                                         | A Reply begins.                                                                                          |
| `text.delta`         | `{ "text": string }`                                       | More text for the Reply, in GitHub-flavoured markdown; append it.                                        |
| `message.end`        | `{}`                                                       | The Reply is complete.                                                                                   |
| `error`              | `{ "message": string }`                                    | The assistant could not answer; no more Events follow.                                                   |
| `workspace.update`   | `{ "id": string, "version": number, "widget": string, … }` | The assistant opens or changes the Widget in the Workspace.                                              |
| `workspace.proposal` | `{ "id": string, "widget": string, … }`                    | The assistant wants to change the Widget, but the user changed it during the Reply (see Proposals below). |

The Reply's Steps, `step.start` and `step.end`, its Thinking, `thinking.delta`, and how text, Steps and Thinking make
its Timeline, are in [ADR 0002](./0002-reply-timeline-and-steps.md).

A Reply streams: its text comes as many small `text.delta` Events, and the UI applies each Event as it arrives, so
the user reads the Reply as it is written and sees the Workspace change while the assistant is still talking. For
example, the mock's whole answer to "hello", asked in an existing Conversation, a few words per `text.delta`:

```
event: message.start
data: {"id":"7f0c…"}

event: text.delta
data: {"text":"I can search "}

event: text.delta
data: {"text":"the documents for "}

event: text.delta
data: {"text":"you. Try \"search "}

event: text.delta
data: {"text":"for policy\"."}

event: message.end
data: {}
```

The Reply's text is GitHub-flavoured markdown, which the UI formats, even while it streams. It never renders raw HTML
in it: that shows as text. Links open in a new tab. Images show as their text: the UI loads nothing a Reply points
at. A Question is plain text, and the UI shows it as typed.

### Workspace Events

The Workspace has one spot for a Widget, and only the assistant opens one there. The Assistant API is the single
source of truth for it: `workspace.update` carries the Widget's name and its _whole_ state, never a change to apply,
and the UI shows exactly that, running nothing of its own. A later `workspace.update` replaces the Widget. The UI
routes each one by `widget` to the Widget that handles it, and ignores an update for a Widget it does not have, so
new Widgets never break an older UI either.

The API makes the Workspace, and gives it its `id`, the first time the assistant opens a Widget there; every
`workspace.update` carries that `id`, and the UI sends it back with later Questions and Edits (see below). Until then
the Workspace has no id and the UI sends none. A UI never makes up a Workspace id.

Every change of the Widget, the assistant's or the user's, bumps the Workspace's `version`, a number the API keeps:
`workspace.update` and the answer to an Edit carry it, and the UI sends it back, untouched, in the Context snapshot of
each Question, so the API knows which state the Question saw. The UI never compares or makes up versions either.

| Widget     | Data                                                                                                                                                                                       | Shows                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `search`   | `{ "id": string, "version": number, "widget": "search", "query": string, "results": Document[], "document"?: { id, title, type, summary } }`, each Document `{ id, title, type, snippet }` | The Query, and its results as on `/search`; or, with `"document"`, that document in their place |
| `document` | `{ "id": string, "version": number, "widget": "document", "document": { id, title, type, summary } }`                                                                                      | That document, under the heading "Document", as on `/search`, with no close or back button      |

`"document"` is the one the user opened among the results, by reference: never its text. Which document is open is
the API's to say, like the Query: the UI shows the one the latest `workspace.update` or answer to an Edit names, and
reads its text as `/search` does, by its id. The assistant's own search has none, so it closes the document.

The assistant opens a `document` in place of whatever the Workspace showed, as it opens Search, and only one it has
found in the Conversation: one the assistant has seen there, among a search's results or open, whoever searched, in
the Workspace or in its own searches out of sight (a Lookup, or a search it could only propose). The user cannot
change it, but by applying the assistant's Proposal to open it (see Edits below), or by asking for something else.
Like Search's `"document"`, it is a reference, and the UI reads the text by its id. To answer from a document's whole
text, the assistant reads it out of sight instead, by the same rule: a Step, "Reading '<title>'", with no Workspace
Event, so its text never reaches the Workspace.

The results come through the stream because what a search is belongs to the Assistant API; the mock searches the
same documents as `/search`, so both agree for the same Query. A Workspace Event may come anywhere in the Reply, where
the script calls for it; the mock sends it after the Reply's first words. For example, the mock's answer to "search
for zzzz":

```
event: message.start
data: {"id":"3b9e…"}

event: text.delta
data: {"text":"I found no "}

event: workspace.update
data: {"id":"5d1c…","version":1,"widget":"search","query":"zzzz","results":[]}

event: text.delta
data: {"text":"documents for \"zzzz\"."}

event: message.end
data: {}
```

### Proposals

The assistant never overwrites what the user just did. When the assistant would change the Widget, the API first
checks the Workspace's version against the one the Question's snapshot carries: if they match, it sends
`workspace.update` as above; if the user changed the Widget since (an Edit that reached the API after the Question was
sent), it keeps the user's state, does not bump the version, and sends the assistant's change as `workspace.proposal`
instead, carrying the Workspace's `id` and the Widget's whole proposed state, in the same shape as `workspace.update`
but without a `version`, since the API does not keep it. The Reply's text is the same either way. The rule is the
same whichever Widget the assistant would show: a Proposal to open a `document` while the user changed their search
keeps the search, and applying it puts the document in its place.

The UI keeps the user's state and pins a notice above the Widget offering the Proposal, with Apply and Dismiss; while
the Workspace is collapsed its toggle shows a dot. Apply sends the proposed state to the API as the user's own Edit
(see Edits below); Dismiss sends nothing, so the API keeps the user's state. Only the latest Proposal is open: a later
`workspace.proposal` replaces it, and sending a new Question clears it. The UI routes Proposals by `widget` as it does
updates, and ignores one for a Widget it does not have. For example, the mock's answer to "search for report", asked
with the snapshot at version 1, after the user's Edit made it version 2:

```
event: message.start
data: {"id":"9a41…"}

event: text.delta
data: {"text":"I found 5 "}

event: workspace.proposal
data: {"id":"5d1c…","widget":"search","query":"report","results":[{"id":"6","title":"Annual Report 2025",…},…]}

event: text.delta
data: {"text":"documents for \"report\"."}

event: message.end
data: {}
```

`message.end` and `error` end the Reply: the UI stops reading the stream there and ignores anything after them. The UI
ignores any Event type it does not know, so new Events never break an older UI.

### Stop, and Replies that do not complete

While a Reply is pending, Stop takes the place of Send. Stop cancels the request (the UI aborts its `fetch`, which
closes the stream), and the Reply stays as far as it came, marked "Stopped"; the user can ask again at once. Nothing
else is sent: closing the stream is how the API hears of it. Only Stop cancels: a user who leaves the Conversation
mid-Reply (for another one, a new one, or by deleting it) does not stop it, so the UI reads the Reply to its end, out of
sight, and the API keeps it as usual.

A Question that ends without `message.end` is one of two cases, told apart by whether `message.start` arrived:

- **Nothing arrived**: the request failed before streaming (any non-2xx status, or no connection), or the stream
  ended or sent `error` before `message.start`. The Question got no Reply: the chat says "Something went wrong, try
  again", with Retry.
- **Response interrupted**: the stream broke, ended or sent `error` after `message.start`. The partial Reply stays,
  marked "Response interrupted", with Retry.

Retry asks the same Question again, in place, and the Reply starts afresh. A Workspace Event that arrived before the
stream broke has already changed the Workspace, and stays.

The mock's flag files, in the repo root, make each case easy to see by hand, with no restart: `.assistant-fails` fails
every request, `.assistant-slow` sends each Event 300 milliseconds after the one before, and `.assistant-drops` ends the
stream halfway through the Reply's text, without `message.end`. (It ends the stream rather than breaking the
connection, since a broken connection can lose the Events just before it; the UI treats both the same.)
Since layer-ownership 02 these are Dev switches, and since fast-e2e 03 env vars or a test's cookies ([ADR 0009](./0009-dev-switches-by-env-and-request.md)).

## Edits

The user can change the Widget too, but only through the Assistant API, so it stays the single source of truth: an
Edit is `PUT <base URL>/workspaces/<id>`, `<id>` being the Workspace's id from `workspace.update`, with the part of
the Widget the user sets. The API applies it, keeps the result as the Widget's state, and answers `200` with the
Workspace's whole state as JSON, in the same shape as the `workspace.update` data. The UI shows that answer; any
non-2xx status means the Edit failed and the API kept the Widget as it was (`404` for a Workspace it does not know,
`400` for an Edit it refuses, `409` if the Workspace changed while the Edit was being made, by the assistant or by a
later Edit that was answered first, so that the API never keeps a state made from one that is out of date).
An Edit is never a Question: it starts no Turn and streams nothing. There is nothing to Edit before the assistant
opens a Widget, so the Workspace always has its id by then.

| Widget     | Edit                                                 | Answer                                                                                                                                                     |
| ---------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search`   | `{ "widget": "search", "query": string }`            | `{ "id": string, "version": number, "widget": "search", "query": string, "results": Document[] }`                                                          |
| `search`   | `{ "widget": "search", "document": string \| null }` | The same, with the Query and results it held, and `"document"` the one with that id, or none for `null` (Back to results)                                  |
| `document` | `{ "widget": "document", "document": string }`       | `{ "id": string, "version": number, "widget": "document", "document": { id, title, type, summary } }`, the one with that id, whatever the Workspace showed |

A new Query closes the document. Opening one fails while `documents.fails` is on, and is refused if no document has
the id. The `document` Edit is only how the user applies the assistant's Proposal to open a document: the Workspace
offers no other way to make it. While the API has not answered the Edit that opens a document, the UI shows the document loading; if the Edit
fails, it says the document couldn't be loaded, and Try again sends the Edit again.

The mock makes a new Workspace when it searches for a Question that carries none, and keeps each one in server
memory by its id, with its version, updated by the assistant's searches and the user's Edits alike; a restart forgets
them. It checks the version when its stream reaches the Workspace Event, so an Edit made earlier in the Reply turns its
search into a Proposal. Its Edit
searches as `/search` does, so `.search-fails` and `.search-slow` work on it (an empty Query searches nothing), and
`.assistant-fails` fails it like every other request. Since layer-ownership 02 these are Dev switches, and since fast-e2e 03 env vars or a test's cookies ([ADR 0009](./0009-dev-switches-by-env-and-request.md)).

## Context snapshot

Each Question carries what the user is looking at, so the assistant can answer about it: once a Widget is open,
`"workspace"` is the Workspace's whole state, `id` and `version` included, as the API last sent it (by `workspace.update` or as the
answer to the latest Edit), never what the user has typed but the API has not answered yet:

```json
{
  "question": "what am I looking at?",
  "conversation": "c41e…",
  "workspace": {
    "id": "5d1c…",
    "version": 2,
    "widget": "search",
    "query": "report",
    "results": [{ "id": "6", "title": "…" }]
  }
}
```

With nothing open there is no Workspace yet, and the Question has no `"workspace"`. The API changes the Workspace the
snapshot names, or else its Conversation's, and makes a new one when there is none. The mock answers "what am I
looking at?" from the snapshot.

## Conversations

The API keeps each Conversation, its Turns and its Workspace, and makes it, with its id, when its first Question is
sent; the UI never makes up a Conversation id either. A Question with no `"conversation"` starts a new one: the API
makes it, titles it with the Question cut to about 40 characters (ending with "…" when cut), and sends
`conversation.start` with its id and title before any other Event. The UI then carries that id as `"conversation"` on
each later Question of the Conversation. A Question naming a Conversation the API does not know is refused with `404`.
A Question that fails before streaming, or is stopped before `conversation.start`, makes no Conversation, so asking
again starts it then. One stopped or interrupted after `conversation.start` leaves the Conversation, listed in History
with its title, but without that Turn (see `"turns"` below): reopened, its chat is empty until the user asks again.

For example, the mock's whole answer to "hello", the first Question on `/assistant`:

```
event: conversation.start
data: {"id":"c41e…","title":"hello"}

event: message.start
data: {"id":"7f0c…"}

event: text.delta
data: {"text":"I can search "}

…

event: message.end
data: {}
```

The Workspace belongs to its Conversation: the API makes it in the Conversation where the assistant first opens a
Widget, and it keeps its own `id` on `workspace.update`, so neither the Workspace Events nor the Edits change.

History and reopening a Conversation are two plain requests:

| Request                             | Answer                                                                                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET <base URL>/conversations`      | `200` with `[{ "id": string, "title": string }]`, newest (most recently started) first                                                       |
| `GET <base URL>/conversations/<id>` | `200` with `{ "id", "title", "turns": [{ "question": string, "parts": Part[] }], "workspace": Workspace state or null }`; `404` if unknown |

`"turns"` are the answered Turns, oldest first (a stopped or interrupted Reply is not kept, so Retry leaves no
trace of it), each with its Reply's Timeline as `"parts"`, its text, Steps and Thinking in order (see Kept Turns in
[ADR 0002](./0002-reply-timeline-and-steps.md)); `"workspace"` is the Workspace's whole state, `id` and `version`
included, as in `workspace.update`, or `null` until the assistant opens a Widget there. Any other non-2xx status means
the request failed.

The UI's addresses follow: `/assistant` is a new, empty Conversation, and `/assistant/<id>` the Conversation with that
id, loaded afresh from the API each time the user goes to it (by History, Back or Forward, or a reload). When
`conversation.start` arrives on `/assistant`, the UI replaces the address with `/assistant/<id>`, so Back does not
return to the empty Conversation, and the chat carries on there without loading anything. Each `conversation.start`
lists History again, so the new Conversation shows, marked current; if the user went elsewhere before it arrived, the
UI stays where they went, stops reading that Reply, and History still shows the Conversation.

The user renames and deletes Conversations from History, through the API too, which stays their single source of
truth: History shows a new title, or drops a deleted Conversation, only once the API answers that it made the change.

| Request                                                          | Answer                                                                                                    |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `PATCH <base URL>/conversations/<id>` with `{ "title": string }` | `200` with `{ "id": string, "title": string }`, the title trimmed; `400` if it is empty; `404` if unknown |
| `DELETE <base URL>/conversations/<id>`                           | `204`; `404` if unknown                                                                                   |

Deleting a Conversation deletes its Turns and its Workspace with it: the API then answers `404` to opening it, to a
Question in it, and to an Edit of its Workspace. Any other non-2xx status means the request failed and the API changed
nothing; History stays as it was and says the change could not be saved. The UI never sends an empty title: it keeps
the old one. Deleting the Conversation on screen goes to `/assistant`, replacing the deleted Conversation's address so
Back does not return to it; what counts is the Conversation on screen when the API answers, so a user who went
elsewhere meanwhile stays there.

The mock keeps its Conversations in server memory only, like its Workspaces; a restart forgets them, and keeping them
for good is the real Assistant API's business. `.assistant-fails` fails its Conversation requests too. Since layer-ownership 02 these are Dev switches, and since fast-e2e 03 env vars or a test's cookies ([ADR 0009](./0009-dev-switches-by-env-and-request.md)).

## Configuration

The base URL is the server's `ASSISTANT_API_URL` setting, read at runtime; by default it is `/api/assistant`, the
mock assistant served by this app. The browser calls the base URL directly, so an Assistant API on another origin
must allow this app's origin with CORS.

## Considered Options

- **TanStack server functions** for the mock: simplest in this app, but their wire format is TanStack's, so the real
  agent could not speak it. A plain HTTP API is a contract any server can implement.
- **A provider's own stream format** (e.g. Anthropic's or OpenAI's events): would tie the UI to one LLM vendor and
  give it no place for Workspace Events.
- **WebSockets**: two-way, but one Question gets one streamed answer, which SSE over a plain `fetch` covers, through
  any HTTP proxy, and visible in the browser's network tab.
- **Workspace Events as changes** (e.g. "set the Query"): smaller, but the UI would have to hold and patch its own
  copy of the Widget, and a missed Event would leave it wrong. The whole state is small and always right.
- **The UI running the search** for a Query the assistant names: but then the Widget could show other results than
  the ones the assistant talks about.
- **The UI searching the documents itself for the user's Edits** (as `/search` does): but then the API would not
  know what the user is looking at, and the Widget could show results the assistant never saw.
- **An Edit as a Question** (e.g. a hidden "search for report"): it would start a Turn and stream a Reply nobody asked
  for; a plain request answered with the whole state is all an Edit needs.
- **The mock answering from its own memory** instead of the Context snapshot: the snapshot makes each Question say
  what the user saw when they asked, so a real agent needs no lookup to answer, and the contract is visible in the
  network tab.
- **The UI making up the Workspace id** (e.g. `crypto.randomUUID()` per page): but the API is the single source of
  truth for the Workspace, so it should be the one to make it; and `crypto.randomUUID()` exists only in a secure
  context.
- **A request to create the Workspace**, or its id on `message.start`: an extra round trip, or an id for every Reply
  whether a Widget opens or not; nothing can use the Workspace before a Widget opens in it.
- **The UI deciding whether to propose** (e.g. it noticed the user typed during the Reply): but then the UI would
  have its own idea of the Workspace's state, and a real agent could still overwrite an Edit the UI had not seen yet.
  The API holds the state, so the API decides; the version is how it tells what the Question saw.
- **Merging the assistant's change with the user's**: nothing to merge in a Widget whose state is one Query, and
  silently picking either one loses the other; the user chooses.
- **A toast for the Proposal**: it could vanish before the user sees it; a notice pinned above the Widget stays until
  the user acts on it or asks again.
- **The API keeping the Proposal** (e.g. an "apply proposal" request): Apply is the user setting the Widget, which an
  Edit already does; a Proposal the API has to remember would need its own expiry and id.
- **A request to create the Conversation** (e.g. `POST /conversations` before the first Question): an extra round
  trip, and an empty Conversation in History whenever the user opens `/assistant` without asking anything. Making it
  on the first Question means History only ever holds Conversations with something in them.
- **The Conversation id on `message.start`**, or in a response header: a header is not part of the Event stream a
  real agent speaks, and `message.start` comes with every Reply, not just the first; an Event of its own is sent once
  and says what happened.
- **A Question endpoint per Conversation** (`POST /conversations/<id>/questions`): it would need a second endpoint for
  the first Question, before there is an id; one endpoint with an optional `"conversation"` covers both.
- **The UI keeping Conversations** (e.g. in local storage): then the API, the single source of truth for the
  Workspace, would not be for the Turns beside it, and a Conversation would not follow the user to another browser.
- **Renaming and deleting optimistically** (History changing at once, undone if the request fails): snappier, but
  History would show a state the API may never have had; with the API as the single source of truth, History waits
  for its answer.
- **`PUT` for a rename**, with the whole Conversation: the user changes only the title, and the Turns are the API's
  to keep; `PATCH` with just the title says that.
- **Showing a Reply only once it is complete** (as at first): simpler, but the user waits in silence, cannot stop a
  Reply they do not need, and does not see the Workspace change while the assistant talks.
- **Stop as a request of its own** (e.g. `DELETE /questions/<id>`): it would need an id for the Question before its
  stream starts; cancelling the request says the same, and is what any HTTP server sees when a client goes away.
- **Stop that only stops reading**, leaving the request open: the API would go on working on a Reply nobody reads.
- **Dropping a partial Reply when the stream breaks** (as at first): the user loses what they already read; keeping it,
  marked, and offering Retry loses nothing.
- **The API keeping stopped and interrupted Replies** as Turns: a Conversation reloaded after Retry would show the
  Question twice; the API keeps only answered Turns, as before.
- **Proxying through the app's server** to the configured URL: hides CORS, but adds a hop that every Event must pass
  through; not needed while the Assistant API can allow our origin.
