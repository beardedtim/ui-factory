# UI Factory

An app shell whose features (Search, Assistant) are switched on per user by a Manifest.

## Search

**Search session**:
The **Session** of Search: one ongoing search in one place on screen, with its current **Query** and the **Search
state** it shows. A **Page** may choose to mirror its **Query** in the URL.
_Avoid_: search context, search provider

**Query**:
The text a **Search session** is searching for. An empty **Query** means no search.
_Avoid_: search term, `q`

**Search state**:
What a **Search session** tells the user: the prompt, results, no results, or that the search failed, and whether
a search is running.
_Avoid_: search status, view state

**Found document**:
A **Document** as **Search** found it, shown as a result: its title and type, and a snippet of its text.
_Avoid_: search result document, hit

## Documents

**Document**:
One of the organisation's documents: its title, its type (such as Policy or Report), a short summary written with it,
and its whole text, formatted. Documents is core, on whatever the **Manifest** says: **Search** finds documents,
showing each as a result with a snippet; Documents shows one whole, read-only. The assistant opens one in the
**Workspace** only if it has found it in the **Conversation**: if it has seen it there, among a search's results or
open, whoever searched, in the **Workspace** or in its own searches out of sight.
_Avoid_: file, page, article, result (a result is how **Search** shows a **Document** it found)

**Documents session**:
The **Session** of Documents: the one **Document** open in one place on screen, if any, and its **Document state**. A
**Page** may choose to mirror which **Document** is open in the URL.
_Avoid_: document viewer, reader

**Document state**:
What a **Documents session** tells the user: no **Document** open, or that the open one is loading, shown, doesn't
exist, or couldn't be loaded.
_Avoid_: document status

## Assistant

**Assistant**:
The feature where the user chats with the assistant, at `/assistant`: the **History** of **Conversations**, the chat,
and the **Workspace**. Lower-case "the assistant" is the agent that replies.
_Avoid_: chatbot, copilot, agent (for the feature)

**Conversation**:
The **Turns** between the user and the assistant, oldest first, and the **Workspace** beside them. The **Assistant
API** makes it when its first **Question** is sent, and titles it with that **Question**, cut to about 40 characters.
The user may rename it, or delete it, its **Turns** and **Workspace** with it.
_Avoid_: chat, thread, session

**History**:
The list of the user's **Conversations**, newest first, beside the chat, from which the user goes back to one.
_Avoid_: sidebar, conversation list

**Turn**:
One **Question** and the assistant's **Reply** to it.
_Avoid_: exchange, round

**Question**:
What the user sends the assistant: plain text.
_Avoid_: prompt, user message, query (a **Query** is what a **Search session** searches for)

**Reply**:
What the assistant answers a **Question** with: a **Timeline** of formatted text (headings, lists, code, tables,
links), **Steps** and **Thinking**, shown as it is written. The user may stop it, which leaves it _stopped_ where it
was; one whose stream breaks before it is complete is _interrupted_, and the user may ask the **Question** again.
_Avoid_: response, answer, assistant message

**Timeline**:
The parts of a **Reply**, its text, its **Steps** and its **Thinking**, in the order they happened.
_Avoid_: transcript, message parts

**Step**:
One thing the assistant does to answer, such as a lookup, shown in the **Reply**'s **Timeline** as one line, worded by
the **Assistant API**: running, done with what it found, or failed. The user can look inside a done **Step** to see
what it found.
_Avoid_: tool call, action, activity

**Lookup**:
The assistant taking an action a **Widget** declares out of sight, for itself, to answer from what it finds, such as
searching the documents or reading one: a **Step** in the **Reply**, which never changes the **Workspace**. Showing is
the other way the assistant takes an action: in the **Workspace**, for the user to see, at most once per **Reply**.
_Avoid_: tool call, retrieval, search (for a **Lookup**)

**Thinking**:
What the assistant thinks before and between the other parts of its **Reply**, shown in the **Timeline** as plain text
while it is written, then folded away as "Thought" for the user to open and read again. A **Reply** may have none, or
several. Not the wait before a **Reply** begins, when the chat says only that the assistant is thinking.
_Avoid_: reasoning, chain of thought

**Workspace**:
The panel beside the chat where the assistant shows what it is working on, in one **Widget**, which the user can
change too. Each **Conversation** has its own; the **Assistant API** makes it, and gives it its id, when the assistant
first opens a **Widget** there.
_Avoid_: canvas, artifact panel, side panel

**Widget**:
What the assistant opens in the **Workspace**, by a name the **Assistant API** gives: Search, a **Search session**
whose **Query** the assistant sets and the user can change with an **Edit**; or Document, one **Document** the
assistant opened, which the user cannot change. A feature becomes one by a declaration in its own folder: its name, and
each action of its **Screen** the assistant may take, in words the model reads. Those actions are all the assistant's
tools for it. The assistant always has a **Lookup** the **Widget** declares; the **Manifest** decides only whether it
may show the **Widget** to a user, but Document, which is core and always shows.
_Avoid_: tool, panel, card, view (a **View** shows a **Widget**, but a **Widget** is not one)

**Edit**:
The user's own change to the **Widget** in the **Workspace**, such as typing a new **Query** or opening a
**Document** among the results. It goes to the **Assistant API**, never starts a **Turn**, and the **Widget** shows
what the API makes of it.
_Avoid_: user update, change request

**Proposal**:
The change the assistant wants to make to the **Widget** when the user made an **Edit** while it was replying: the
user's own state stays, and the user applies the **Proposal** as their own **Edit** or dismisses it. Only the latest
one is open, until the next **Question**.
_Avoid_: suggestion, conflict, pending update

**Context snapshot**:
What a **Question** carries about the **Workspace**, once it has a **Widget**: its id and the **Widget**'s state, as the
**Assistant API** holds it, so the assistant knows what the user is looking at.
_Avoid_: context, workspace state (for what a **Question** carries)

**Assistant API**:
The one HTTP API the **Assistant** talks to, at a configured base URL: it takes a **Question** and sends the **Reply**
back as **Events**. By default it is the app's own, which keeps the **Conversations** and whose **Engine** writes the
**Replies**.
_Avoid_: backend, LLM API, chat endpoint

**Engine**:
What writes the assistant's **Replies** behind the app's own **Assistant API**, from the **Question**, the **Turns**
before it and the **Context snapshot**, making **Lookups** and showing a **Widget** only with the tools it is given: the
scripted Engine (the mock assistant's script, and the default), or the model Engine, which asks a real model. Every
Engine keeps one Contract.
_Avoid_: backend, provider, LLM

**Conversation store**:
Where the app's own **Assistant API** keeps the **Conversations** it made and their **Workspaces**. The app hands it
one in memory, so a restart forgets them.
_Avoid_: database, repository, session store

**Event**:
One message in the stream the **Assistant API** sends back for a **Question**, such as more text or **Thinking** for the
**Reply**, a **Step** starting or ending, or the new state of the **Widget** in the **Workspace**.
_Avoid_: chunk, token, message

## Development

**Dev switch**:
One of the switches that makes the app fail or slow down on purpose, such as `search.fails`, so its error and waiting
states can be tried by hand or by a test. There is no switches file: the developer turns one on for every request with
its env var when starting the app (`SEARCH_SLOW=1 task dev`), and an end-to-end test turns one on for its own requests
only, as a cookie its browser sends. The slow switches have paces, also env vars: `task dev` keeps 300 ms per **Event**,
1.5 s per **Step** and 2 s per search, and `.env.e2e` sets short ones. A **Production build** has none
([ADR 0009](./adr/0009-dev-switches-by-env-and-request.md)).
_Avoid_: flag, feature flag (that is the **Manifest**)

**Build mode**:
What a build of the app is for, which says the env file it takes its settings from: the **E2e build** or the
**Production build**. The dev server is not a build, and reads no env file.
_Avoid_: environment, profile, stage

**E2e build**:
The build the end-to-end suite runs against, with the settings in the committed `.env.e2e`: the scripted assistant
writes its **Replies**, and the **Dev switches** apply.
_Avoid_: test build, staging build

**Production build**:
The build for a real deployment, with the settings in the gitignored `.env.production`: it has no **Dev switches** and
no scripted **Engine**, so it must name another.
_Avoid_: release build, prod build

## Working

**Working mode**:
How the agent works for one session, picked by the kind of person it works for: **Nuts and bolts** or **Look and
feel**. Each says what the agent may change and what evidence ends the work.
_Avoid_: mode (alone; a **Build mode** is something else), workflow, persona

**Nuts and bolts**:
The **Working mode** for someone who reads the code: the agent may change anything, and the diff is the review.
_Avoid_: engineering mode, dev mode

**Look and feel**:
The **Working mode** for someone who judges the product by using it: the agent may change only the **Views**, the
**Pages** and their stories, and ends with evidence they can see.
_Avoid_: product mode, design mode

**Restyle**:
A **Look and feel** change that gives screens a new look on the same logic, and ships.
_Avoid_: redesign, reskin

**Prototype**:
Stories titled `Prototypes/…` that show an idea the app doesn't offer yet, on fake data written in the story. Nothing
real sits behind one; it ends in a **Handoff ticket**.
_Avoid_: mock-up, mock (a mock is a test double)

**Handoff ticket**:
A ticket from **Look and feel** to **Nuts and bolts**: the user stories and Manual Test Steps, in the product's own
words, of work that needs real logic, linked to its **Prototype** if there is one.
_Avoid_: spec, request

## Code

**Role**:
What a file is, said in its name, which decides what it may import: logic, **Session**, **View**, **Page** or edge.
Every file of a feature has exactly one, and whoever owns a **Role** owns it across every feature.
_Avoid_: layer, tier, kind

**Screen**:
What a feature offers a person in one place: its state, such as the **Search state**, and the actions a person can
take on it, such as search and retry, each described in words.
_Avoid_: view model, props, view (a **View** draws a **Screen**)

**Session**:
One ongoing use of a feature in one place on screen, such as a **Search session**: it keeps the feature's state and
carries out its actions, and gives them as a live **Screen**. It is independent of the URL and of how it looks.
_Avoid_: hook, store, context, controller

**View**:
What draws a **Screen**, or part of one, and decides nothing: it keeps no state but state about the look, such as
open or closed.
_Avoid_: component, widget (a **Widget** is what the assistant opens)

**Page**:
What a person sees at one **Address**: the **Sessions** it starts, arranged as **Views**.
_Avoid_: route, screen (a **Screen** is what a **Session** gives)

**Framework**:
TanStack Start and Router: the routes, the server functions and the server's HTTP handlers. Only files whose **Role**
is edge use it; everything else is plain code.
_Avoid_: platform, runtime

**Address**:
Where a **Page** is in the app, such as `/search` or a **Conversation**'s `/assistant/<id>`. Only the shell knows
them: it hands them to **Sessions**, and **Views** and **Pages** are given them.
_Avoid_: URL, path, route (for the address itself)

**Guard files**:
The files that define the rules and the tools: the boundaries rules, the Taskfile, the TypeScript, ESLint, Vite,
Vitest, Playwright and Storybook config, `package.json` and the lockfile, the repo-root tests, and
`.claude/settings.json`. A change to them runs every check.
_Avoid_: config, infra

**Contract test**:
The one suite of tests that says what an interface promises, such as the **Assistant API** or asking a model, beside
the interface. Every implementation of the interface, and its **Fake**, runs it, so they cannot drift apart
unnoticed.
_Avoid_: integration test, shared spec

**Adapter**:
The one piece of code that talks to an outside system, such as Ollama or Together, doing what the app's logic asks
in its own words, such as "ask a model". It holds no decisions of its own: replacing the outside system is writing a
new **Adapter** and choosing it where the server is wired.
_Avoid_: client (the browser's), driver, provider, integration

**Fake**:
A stand-in for an interface, such as the **Assistant API**, that keeps its **Contract test**, with
switches that make it fail, wait or stream on demand. One per interface, for tests and stories only.
_Avoid_: mock, stub (a test's own one-off stand-in), story assistant
