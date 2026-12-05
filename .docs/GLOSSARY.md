# UI Factory

An app shell whose features (Search, Assistant) are switched on per user by a Manifest.

## Search

**Search session**:
One ongoing search in one place on screen: its current **Query** and the **Search state** it shows. It is
independent of the URL; a page may choose to mirror its **Query** there.
_Avoid_: search context, search provider

**Query**:
The text a **Search session** is searching for. An empty **Query** means no search.
_Avoid_: search term, `q`

**Search state**:
What a **Search session** tells the user: the prompt, results, no results, or that the search failed, and whether
a search is running.
_Avoid_: search status, view state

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
What the assistant answers a **Question** with, formatted (headings, lists, code, tables, links), and shown as it is
written. The user may stop it, which leaves it _stopped_ where it was; one whose stream breaks before it is complete is
_interrupted_, and the user may ask the **Question** again.
_Avoid_: response, answer, assistant message

**Workspace**:
The panel beside the chat where the assistant shows what it is working on, in one **Widget**, which the user can
change too. Each **Conversation** has its own; the **Assistant API** makes it, and gives it its id, when the assistant
first opens a **Widget** there.
_Avoid_: canvas, artifact panel, side panel

**Widget**:
What the assistant opens in the **Workspace**, by a name the **Assistant API** gives, such as Search: a **Search
session** whose **Query** the assistant sets and the user can change with an **Edit**.
_Avoid_: tool, panel, card, view

**Edit**:
The user's own change to the **Widget** in the **Workspace**, such as typing a new **Query**. It goes to the
**Assistant API**, never starts a **Turn**, and the **Widget** shows what the API makes of it.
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
back as **Events**. By default it is the app's own scripted mock assistant.
_Avoid_: backend, LLM API, chat endpoint

**Event**:
One message in the stream the **Assistant API** sends back for a **Question**, such as more text for the **Reply** or
the new state of the **Widget** in the **Workspace**.
_Avoid_: chunk, token, message
