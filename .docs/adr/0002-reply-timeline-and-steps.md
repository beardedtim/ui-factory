# A Reply is a Timeline of text, Steps and Thinking, worded by the Assistant API

Extends [ADR 0001](./0001-assistant-api.md): the Assistant API now also tells the user what the assistant does to
answer, each lookup a Step, shown in the Reply where it happened. The UI shows any Step without knowing what ran: the
API writes its wording, so a new tool on the agent's side needs no change to the UI.

## The Timeline

A Reply is a Timeline: an ordered list of parts, here text, Steps and Thinking, shown in the order their Events
arrive, each below the one before. `text.delta` adds to the last part while it is text; after any other part, it starts
a new text part below it. `thinking.delta` does the same for Thinking. Each text part is formatted as markdown on its
own, as the whole Reply was before.

## Step Events

| Type         | Data                                                                                    | Meaning                                                                                      |
| ------------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `step.start` | `{ "id": string, "title": string }`                                                     | The assistant begins a Step, e.g. `Searching for "policy"`; it shows running, with a spinner. |
| `step.end`   | `{ "id": string, "title": string, "detail"?: string[], "failed"?: boolean }`            | The Step with this `id` is done, worded afresh, or `failed`.                                 |

The `title` is the whole line the user reads: `step.end` replaces the one `step.start` gave, e.g. `Searched for
"policy" · 5 documents` or `Search for "policy" failed`. The `detail` is what the Step found, one line each, such as the
titles of the documents; the user expands the Step to see it, and an empty `detail` reads "Nothing found". A Step
without `detail` has nothing to expand. A `step.end` for an `id` that never started adds the Step where it ends. Step
ids are the API's own, unique within a Reply. For example, the mock's whole answer to "research zzzz", asked in an
existing Conversation (text a few words per `text.delta`, as before):

```
event: message.start
data: {"id":"7f0c…"}

event: text.delta
data: {"text":"Let me look "}

event: text.delta
data: {"text":"that up."}

event: step.start
data: {"id":"a1b2…","title":"Searching for \"zzzz\""}

event: step.end
data: {"id":"a1b2…","title":"Searched for \"zzzz\" · no documents","detail":[]}

event: text.delta
data: {"text":"I found no "}

event: text.delta
data: {"text":"documents about \"zzzz\"."}

event: message.end
data: {}
```

A failed Step does not end the Reply: the assistant carries on and still sends `message.end`. A Reply that ends
otherwise, stopped or interrupted, behaves as in ADR 0001; a Step still running then shows no spinner, worded as it
began. A UI that does not know the Step Events ignores them, as it does any Event it does not know, and shows the text.

## Thinking

| Type             | Data                 | Meaning                                                                    |
| ---------------- | -------------------- | -------------------------------------------------------------------------- |
| `thinking.delta` | `{ "text": string }` | More of the assistant's Thinking, for the Thinking part now being written. |

Thinking is a part of the Timeline like text and Steps: a Reply may have none or many, before, between or after the
others, in any order. The UI shows it as plain text, never as markdown, under "Thinking…" with a spinner, open, while it
is the last part of a Reply still arriving. Once the next part starts or the Reply ends, stopped and interrupted too, it
reads "Thought" and collapses, and the user can expand it to read it again. No duration is shown. Whether a Thinking part
is still being written is not kept: it follows from its place, the last part of a Reply still arriving. A UI that does
not know `thinking.delta` ignores it, and shows the rest of the Reply.

## Kept Turns

The API keeps each answered Turn with its Reply's whole Timeline, so a reopened Conversation shows each Reply as it was:
its Thinking, its Steps and its text, in order. In `GET <base URL>/conversations/<id>` (see Conversations in ADR 0001)
each of the `"turns"` is `{ "question": string, "parts": Part[] }`, each part one of:

| Part                                                                        | Is                                                    |
| --------------------------------------------------------------------------- | ----------------------------------------------------- |
| `{ "type": "thinking", "text": string }`                                    | Some Thinking, all of it, as plain text.              |
| `{ "type": "step", "title": string, "detail"?: string[], "failed"?: true }` | A Step as it ended: its `step.end`, without its `id`. |
| `{ "type": "text", "text": string }`                                        | Some of the Reply's text, as markdown.                |

The parts are the ones the Events made, as the Timeline above makes them: runs of `thinking.delta` or `text.delta` put
together, each Step where it started, worded as it ended. For example, the mock's kept Turn for "research zzzz":

```json
{
  "question": "research zzzz",
  "parts": [
    { "type": "text", "text": "Let me look that up." },
    { "type": "step", "title": "Searched for \"zzzz\" · no documents", "detail": [] },
    { "type": "text", "text": "I found no documents about \"zzzz\"." }
  ]
}
```

A reopened Conversation draws its Timeline from these parts the same way a live Reply draws it from its Events, so both
look the same: each Thinking part reads "Thought" and each Step is collapsed, as they are once a live Reply moves past
them, and the text shows in full. A kept Step is done, or failed, never running or unfinished: only an answered Reply is
kept, so its Steps all ended (one the assistant never ended is kept as it began). Stopped and interrupted Replies are still not kept, as in ADR 0001.

## The mock

The scripted mock answers "research X", in any case, by looking X up: a Step that searches, finding every match, the
same documents `/search` finds for X, then, if it found any, a second Step that reads the first, then text that answers
from what it found. It never touches the Workspace; "search for X" stays the way to show a search there, and takes no
Step. While `.search-fails` exists its search Step fails, and the Reply says it could not look that up. While
`.assistant-slow` exists a Step ends 1.5 seconds after it starts, instead of 300 milliseconds, so it can be seen
running; while `.assistant-drops` exists the stream ends while the first Step is running. Since layer-ownership 02 these are Dev switches, and since fast-e2e 03 env vars or a test's cookies ([ADR 0009](./0009-dev-switches-by-env-and-request.md)).

It answers "think first", in any case, with Thinking, a Step that searches for "policy", text saying what it found, more
Thinking, and more text, each a few words per Event, so every place Thinking can take in a Reply can be seen without a
real model.

The mock keeps each Turn as it sends `message.end`, folding the Events it sent into parts, which any engine's Events
can go through, so a scripted Reply and a real model's are kept the same way. The API and the UI fold Events with the
same code, the Timeline's (`timeline.logic`): the rules above are written once, so a reopened Reply cannot differ from
the live one. Only the kept shape is the API's own: the fold's parts are turned into kept parts, without ids or status.

## Considered Options

- **Specific Events per tool** (e.g. `search.start` with a Query, and the UI wording it): richer UI per tool, but every
  new tool on the agent's side would need a UI release first. Generic Steps worded by the API work for any tool now;
  specific UI for specific Steps may come later, routed like Widgets.
- **The Reply's text and its Steps kept apart** (e.g. the Steps in a list above the text): simpler to hold, but the
  user could not see what the assistant said before and after each lookup, in the order it happened.
- **A Step's detail as markdown**: freer, but a list of lines is all a lookup needs, and it keeps the Step a compact
  line the UI lays out itself.
- **Hiding a running Step's spinner from the Reply's status alone**, leaving the Step itself "running": the Step would
  still say it runs in a Reply that is over. Instead, when a Reply ends stopped or interrupted, the UI marks each Step
  still running as unfinished.
- **Thinking as a field of the Reply** (one block above its text, as some chat UIs show it): simpler, but a model may
  think again after a Step, and the user would not see where; as a part of the Timeline it shows where it happened.
- **A `thinking.end` Event**, or a status kept on the Thinking part: the next part starting, or the Reply ending, already
  says the Thinking is done, so an Event for it would only be one more thing to get out of step.
- **Keeping a Turn's Reply as its text only** (as at first, a `"reply"` string): simpler, but a reopened Conversation
  would lose how the assistant reached each answer.
- **Keeping a Turn's Events** and replaying them on reopening: one shape for both, but every UI would have to replay a
  stream to show a Conversation, and the API would keep thousands of small deltas; parts are what the user sees.
- **Keeping a Step's `id` and status** in its part: the `id` only ties a `step.end` to its `step.start`, and an answered
  Reply's Steps all ended, so `failed` says all the status there is.
- **Keeping both `"reply"` and `"parts"`**: no other reader needs the text alone, and two shapes could disagree.
- **The API and the UI each folding Events their own way**, so the kept shape would never follow the UI's model: that
  is what we did at first, and the two folds drifted: the API dropped a Step that ended without starting, which the UI
  showed. The fold now belongs to the Timeline, not to the UI, and the kept shape is still the API's own, made from the
  fold by one conversion.
