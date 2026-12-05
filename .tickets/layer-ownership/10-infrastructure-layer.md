# 10: The infrastructure Layer

**User value:** the infrastructure owner owns every adapter to an outside system (the model providers, the
documents, the Manifest source, the Dev switches file) behind interfaces in core, so adding or replacing one touches
only their Layer and the app's wiring.

**Blocked by:** 02-dev-switches, 09-server-layer

## User Stories

**As the** infrastructure owner, **I want** each outside system's adapter in my Layer, implementing an interface in
core, **so that** I can swap one without anyone else changing code.

**As the** server owner, **I want** to stop knowing how Ollama, Together, the document fixture or the switches file
work, **so that** my Layer is only about the Assistant API.

Scenario: Each outside system has one adapter
When the developer lists the infrastructure Layer
Then it holds Ollama, Together, the documents, the Manifest source and the Dev switches file, one folder or file each

Scenario: Providers speak one neutral language
When the developer reads core
Then it defines how a model is asked: messages, tools, and what streams back (thinking, text, tool calls)
And neither Ollama's nor Together's own message shape appears outside their adapter

Scenario: A new provider touches only infrastructure and the app's wiring
Given a developer adds a stand-in provider that answers every Question with one fixed sentence
When they add its adapter to infrastructure and pick it in the app's wiring
Then the assistant replies with that sentence
And no file in core, engines, server, or any other Layer changed

Scenario: Only infrastructure and server touch the outside
Given a file outside infrastructure, server and app that imports `node:*`
When the developer runs `task boundaries`
Then it fails

Scenario: Ollama works as before
Given `ASSISTANT_ENGINE=ollama` and Ollama running
When the user asks "what does our travel policy say?" and "show me the reports"
Then the Reply thinks, looks up, shows a search, and remembers the Conversation, as before

Scenario: Together works as before
Given the developer runs `task dev:together`, approving it
When the user asks "write a haiku about documents"
Then the thinking streams and folds to "Thought", and the haiku streams in, as before
And the key is still loaded only by that task

Scenario: Search, the Manifest and the Dev switches work as before
When the user searches, the Manifest switches a feature off, or a Dev switch is set
Then the app behaves as before

## Manual Test Steps

1. `ls src/infrastructure` → Ollama, Together, documents, Manifest source, Dev switches.
2. `grep -rn "tool_name\|tool_calls" src --include='*.ts'` outside infrastructure → nothing.
3. Add a stand-in provider to infrastructure that always answers "Hello from the stand-in.", pick it in the app's
   wiring, `task dev`, ask anything → that sentence; `git status` → only infrastructure and the app's wiring changed.
   Revert.
4. `task check:infrastructure` → passes, using fake Ollama and Together servers, never the live key.
5. With Ollama: `ASSISTANT_ENGINE=ollama task dev`, ask "what does our travel policy say?" then "show me the reports"
   → thinking, a lookup Step, a shown search, as before.
6. Developer only: `task dev:together` (approve), ask "write a haiku about documents" → as before.
7. `FEATURES=search task dev`, open /assistant → sent home. Set `search.fails: true` → search fails. Set it back.
8. `task check` and `task e2e` → pass.

## Decisions

- infrastructure: server-side adapters to outside systems (model providers, the documents, the Manifest source, the
  Dev switches file), each implementing an interface in core; imports core and shared; may use `node:*` and the
  network.
- One Layer with a folder per outside system, owned as a whole; split only if a team wants one part.
- How a model is asked is defined in core, in neutral terms; each provider converts to its own shape inside its
  adapter. It must stay neutral: the provider will change often, and a change of provider must touch only
  infrastructure and the app's wiring.
- Picking the provider from `ASSISTANT_ENGINE`, and its settings from the environment, is the app's wiring.
- The Together key's protections from assistant-engine 07 stay exactly as they are.
