import { afterEach, describe, expect, it, vi } from 'vitest'
import { Refused, type AssistantEvent, type OpenWorkspace, type Widget, type Workspace } from '../assistant/assistant.logic'
import type { ModelSaid } from '../assistant/askModel.logic'
import { replyTools, type Engine } from '../assistant/engine.logic'
import { fakeModel } from '../assistant/fakeModel.logic'
import { modelEngine } from '../assistant/modelEngine.logic'
import { inMemoryStore, ownAssistantApi } from '../assistant/ownAssistantApi.logic'
import { scriptEngine } from '../assistant/scriptEngine.logic'
import { fakeDocuments } from '../search/fakeDocuments.logic'
import { lookingUpDocuments, searchScript } from '../search/searchScript.logic'
import { allOff, type DevSwitches } from '../shell/devSwitches.logic'
import { foundDocuments } from '../shell/foundDocuments.logic'
import { servedWidgets } from '../shell/servedWidgets.logic'
import type { Document } from './document.logic'
import { documentScript, openingDocument } from './documentScript.logic'
import { documentWidget, servedDocumentWidget, type FoundIn } from './documentWidget.logic'
import { fakeReadDocument } from './fakeReadDocument.logic'

const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: {
    format: 'markdown',
    text:
      'On the 14th of May, the website was down from 09:10 to 11:12.\n\n## What happened\n\nThe certificate expired ' +
      'overnight.\n\n## What we changed\n\n- The status page moved to a separate provider.',
  },
}
const theOutage = { id: '9', title: 'Incident Report: Website Outage', type: 'Report', summary: 'The website was down for two hours.' }

// The test's own rule of what the assistant has found: the documents each state lists as `found`. The app's rule is
// handed to Documents by the shell (src/shell/foundDocuments.logic.ts).
const found: FoundIn = (seen) => seen.flatMap((state) => (state.found as { id: string; title: string }[]) ?? [])
// The assistant has seen something that listed the outage report.
const seenTheOutage: Widget[] = [{ widget: 'list', found: [{ id: '9', title: 'Incident Report: Website Outage' }] }]

const served = (fails = false) =>
  servedDocumentWidget({ read: fakeReadDocument({ documents: [outage] }), switches: { 'documents.fails': fails }, found })

// The assistant's open action, taken with these arguments, once it has seen these states.
const opening = (args: Record<string, unknown>, seen: Widget[] = seenTheOutage, fails = false) =>
  served(fails).actions.open.take(args, seen)

describe('Document is a Widget by one declaration', () => {
  it("the assistant's tools read a document out of sight, a Lookup, and open one, each by its id", () => {
    const tools = replyTools([served()], (state) => ({ type: 'workspace.update', id: 'w1', version: 1, ...state }))

    expect(tools.map(({ name, widget, parameters }) => ({ name, widget, required: parameters.required }))).toEqual([
      { name: 'read_document', widget: 'document', required: ['id'] },
      { name: 'open_document', widget: 'document', required: ['id'] },
    ])
  })

  it('words the Proposal: the document the assistant wants to open', () => {
    expect(documentWidget.proposes({ widget: 'document', document: theOutage })).toBe(
      "The assistant wants to open 'Incident Report: Website Outage'",
    )
  })

  it('applies a Proposal as the Edit that opens the document, by its id', () => {
    expect(documentWidget.applies({ id: 'w1', widget: 'document', document: theOutage })).toEqual({
      widget: 'document',
      document: '9',
    })
  })
})

describe('Document as the Assistant API serves it', () => {
  it("opens a document the assistant has found: the Widget refers to it, without its text", async () => {
    expect(await (opening({ id: '9' }) as () => Promise<Widget>)()).toEqual({ widget: 'document', document: theOutage })
  })

  it("opens nothing it hasn't found in this Conversation, and the model is told so", () => {
    expect(opening({ id: '9' }, [])).toBe(
      "Not opened: you haven't found a document with the id 9 in this conversation, so nothing was opened. Tell the " +
        "user you haven't found that document, and offer to search for it.",
    )
  })

  it('is not taken without an id', () => {
    expect(opening({})).toBeUndefined()
    expect(opening({ id: '  ' })).toBeUndefined()
  })

  it("fails while documents.fails is on, and when no document has the id", async () => {
    await expect((opening({ id: '9' }, seenTheOutage, true) as () => Promise<Widget>)()).rejects.toThrow()
    const gone = [{ widget: 'list', found: [{ id: '99', title: 'Gone' }] }]
    await expect((opening({ id: '99' }, gone) as () => Promise<Widget>)()).rejects.toThrow()
  })

  it('tells the model what became of the document it opened', () => {
    const { told } = served().actions.open.shows!
    const state = { widget: 'document', document: theOutage }

    expect(told({ outcome: 'shown', state })).toBe(
      'The Workspace now shows the document, in place of what it showed before. ' +
        'Reading Document: "Incident Report: Website Outage". The website was down for two hours.',
    )
    expect(told({ outcome: 'proposed', state })).toMatch(
      /^Not opened: the user changed the Workspace themselves while you were answering, so it still shows what they chose\. Opening "Incident Report: Website Outage" is offered to them/,
    )
    expect(told({ outcome: 'failed' })).toBe(
      "The document couldn't be opened: reading documents is not working right now, so nothing was opened. Tell the " +
        "user you couldn't open it, and answer without it.",
    )
  })

  it('the assistant sees the open document by its title and summary', () => {
    expect(served().seen({ widget: 'document', document: theOutage })).toBe(
      'The Workspace beside the chat shows a document. ' +
        'Reading Document: "Incident Report: Website Outage". The website was down for two hours.',
    )
  })

  it("applying the assistant's Proposal is the user's Edit that opens the document", async () => {
    expect(await served().edit({ widget: 'document', document: '9' }, { id: 'w1', version: 2, widget: 'search' })).toEqual({
      widget: 'document',
      document: theOutage,
    })
  })

  it('refuses opening a document no document has the id of; an Edit without one is no part of it', async () => {
    await expect(served().edit({ widget: 'document', document: '99' }, { id: 'w1', version: 2, widget: 'search' })).rejects.toThrow(
      Refused,
    )
    expect(served().edit({ widget: 'document' }, { id: 'w1', version: 2, widget: 'search' })).toBeUndefined()
  })
})

// The app's own Assistant API as the app's wiring puts it together: the Widgets it serves a user whose Manifest lists
// Search, or leaves it off, over the fake documents, Document opening only what the app's rule says the assistant has
// found, with these Dev switches and the scripted Engine, with its parts for both Widgets, or another; every Question
// of one app shares its store.
function theApp({ search = true } = {}) {
  const store = inMemoryStore()
  const read = fakeReadDocument({ documents: [outage] })
  const scripted = (switches: DevSwitches) =>
    scriptEngine({
      switches: () => switches,
      scripts: [documentScript({ found: foundDocuments, lookUp: lookingUpDocuments }), searchScript({ open: openingDocument })],
    })
  const api = (switches: DevSwitches = allOff, engine: Engine = scripted(switches)) =>
    ownAssistantApi({
      engine,
      widgets: () => servedWidgets(search ? ['search', 'assistant'] : ['assistant'], { find: fakeDocuments(), read, switches }),
      store,
    })
  // The Events of the Reply to this Question, in this Conversation, with this Workspace snapshot.
  const ask = async (question: string, asking: Asking = {}) => {
    const events: AssistantEvent[] = []
    for await (const event of api(asking.switches, asking.engine).ask(question, asking.workspace, asking.conversation))
      events.push(event)
    return events
  }
  // A Conversation in which the scripted assistant showed Search for this Query: its id, and its Workspace.
  const searchedFor = async (query: string) => {
    const events = await ask(`search for ${query}`)
    const conversation = events[0]?.type === 'conversation.start' ? events[0].id : ''
    return { conversation, workspace: (await api().getConversation(conversation))!.workspace! }
  }
  return { api, ask, searchedFor }
}
type Asking = { conversation?: string; workspace?: Workspace; switches?: DevSwitches; engine?: Engine }

// What changed in the Workspace in these Events: its updates and Proposals.
const workspaceEvents = (events: AssistantEvent[]) => events.filter(({ type }) => type.startsWith('workspace.'))
const replyText = (events: AssistantEvent[]) =>
  events.flatMap((event) => (event.type === 'text.delta' ? [event.text] : [])).join('')

afterEach(() => vi.useRealTimers())

describe('the assistant opens a document for you', () => {
  it('opening a document it found: "show me the outage report" opens it in the Workspace, in place of Search', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')

    const events = await app.ask('show me the outage report', { conversation, workspace })

    expect(workspaceEvents(events)).toEqual([
      { type: 'workspace.update', id: workspace.id, version: 2, widget: 'document', document: theOutage },
    ])
    expect(replyText(events)).toBe("Here's **Incident Report: Website Outage**.")
  })

  it('"open the outage report", in any case, opens it too', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')

    const events = await app.ask('Open the Outage Report', { conversation, workspace })

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ widget: 'document', document: theOutage })])
  })

  it('only one thing per answer: "search for report and open the outage report" shows the search only, and says it can show one at a time', async () => {
    const events = await theApp().ask('search for report and open the outage report')

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'search', query: 'report' })])
    expect(replyText(events)).toBe(
      'I showed the search for "report". I can show only one thing at a time: ask me again to open **Incident Report: Website Outage**.',
    )
  })

  it('a document it hasn\'t found yet: "open the outage report" before any search searches for it first, out of sight, then opens it', async () => {
    const events = await theApp().ask('open the outage report')

    expect(events.filter(({ type }) => type.startsWith('step.'))).toEqual([
      expect.objectContaining({ type: 'step.start', title: 'Searching for "outage"' }),
      expect.objectContaining({ type: 'step.end', title: 'Searched for "outage" · 1 document' }),
    ])
    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'document', document: theOutage })])
    expect(replyText(events)).toBe("Here's **Incident Report: Website Outage**.")
  })

  it('a document it can\'t find: "open the budget memo" searches for it, finds nothing, opens nothing, and says it hasn\'t found it', async () => {
    const events = await theApp().ask('open the budget memo')

    expect(events.filter(({ type }) => type.startsWith('step.'))).toEqual([
      expect.objectContaining({ type: 'step.start', title: 'Searching for "budget"' }),
      expect.objectContaining({ type: 'step.end', title: 'Searched for "budget" · no documents' }),
    ])
    expect(workspaceEvents(events)).toEqual([])
    expect(replyText(events)).toBe("I haven't found \"budget memo\" in this conversation. Search for it first, then I can open it.")
  })

  it('with Search off, "search for report and open the outage report" searches out of sight, then opens the document, its one show', async () => {
    const events = await theApp({ search: false }).ask('search for report and open the outage report')

    expect(events.filter(({ type }) => type.startsWith('step.'))).toEqual([
      expect.objectContaining({ type: 'step.start', title: 'Searching for "report"' }),
      expect.objectContaining({ type: 'step.end', title: 'Searched for "report" · 5 documents' }),
    ])
    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'document', document: theOutage })])
    expect(replyText(events)).toBe('I searched for "report" and opened **Incident Report: Website Outage**.')
  })

  it('opening while I changed the Workspace: keeps my search, proposes the document, and applying the Proposal opens it', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    vi.useFakeTimers()
    const reply = app.ask('open the outage report', { conversation, workspace, switches: { ...allOff, 'assistant.slow': true } })

    // The Reply has begun, but the assistant has not opened the document yet.
    await vi.advanceTimersByTimeAsync(100)
    const mine = await app.api().editWorkspace(workspace.id, { widget: 'search', query: 'outage' })
    await vi.advanceTimersByTimeAsync(3000)
    const events = await reply
    vi.useRealTimers()

    const proposal = { id: workspace.id, widget: 'document', document: theOutage }
    expect(workspaceEvents(events)).toEqual([{ type: 'workspace.proposal', ...proposal }])
    expect(documentWidget.proposes(proposal)).toBe("The assistant wants to open 'Incident Report: Website Outage'")
    expect((await app.api().getConversation(conversation))?.workspace).toEqual(mine)

    expect(await app.api().editWorkspace(workspace.id, documentWidget.applies(proposal))).toEqual({
      id: workspace.id,
      version: 3,
      widget: 'document',
      document: theOutage,
    })
  })

  it('only one thing per answer, whichever Widget came first: the model is told it can show only one at a time', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const model = fakeModel(
      { says: [{ type: 'tool call', id: 'call_1', name: 'open_document', arguments: { id: '9' } }] },
      { says: [{ type: 'tool call', id: 'call_2', name: 'show_search', arguments: { query: 'policy' } }] },
      { says: [{ type: 'text', text: 'Done.' }] },
    )

    const events = await app.ask('open the outage report and search for policy', { conversation, workspace, engine: modelEngine(model.ask) })

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'document' })])
    expect(model.asked[2]?.messages.at(-1)?.content).toBe(
      'Not shown: you already showed something in the Workspace in this answer, and it shows only one thing at a ' +
        'time. Do not try again: tell the user you can show only one thing at a time, and answer them.',
    )
  })

  it('the assistant knows what is open: "what is this?" answers from its title and summary', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const [opened] = workspaceEvents(await app.ask('show me the outage report', { conversation, workspace }))

    const events = await app.ask('what is this?', { conversation, workspace: opened as unknown as OpenWorkspace })

    expect(replyText(events)).toBe("You're reading **Incident Report: Website Outage** (Report). The website was down for two hours.")
  })

  it('the model is told what is open: the document, by its title and summary', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const [opened] = workspaceEvents(await app.ask('show me the outage report', { conversation, workspace }))
    const model = fakeModel({ says: [{ type: 'text', text: 'The outage report.' }] })

    await app.ask('what is this?', { conversation, workspace: opened as unknown as OpenWorkspace, engine: modelEngine(model.ask) })

    expect(JSON.stringify(model.asked[0]?.messages)).toContain(
      'The Workspace beside the chat shows a document. Reading Document: \\"Incident Report: Website Outage\\". The website was down for two hours.',
    )
  })

  it('reopening the Conversation: its Workspace still shows the document', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    await app.ask('show me the outage report', { conversation, workspace })

    expect((await app.api().getConversation(conversation))?.workspace).toEqual({
      id: workspace.id,
      version: 2,
      widget: 'document',
      document: theOutage,
    })
  })

  it("the document can't be loaded: while documents.fails is on, nothing opens, and the assistant says it couldn't open it", async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')

    const events = await app.ask('show me the outage report', { conversation, workspace, switches: { ...allOff, 'documents.fails': true } })

    expect(workspaceEvents(events)).toEqual([])
    expect(replyText(events)).toBe("I couldn't open **Incident Report: Website Outage**: reading documents isn't working right now.")
  })
})

describe('the assistant opens only documents found in this Conversation, whoever searched', () => {
  // A model that opens the outage report by its id, then answers; and what it was told of the opening.
  function opensTheOutage() {
    const call: ModelSaid = { type: 'tool call', id: 'call_1', name: 'open_document', arguments: { id: '9' } }
    const model = fakeModel({ says: [call] }, { says: [{ type: 'text', text: 'Done.' }] })
    return { engine: modelEngine(model.ask), told: () => model.asked[1]?.messages.at(-1)?.content }
  }

  it("before any search: nothing opens, and the model is told it hasn't found that document", async () => {
    const model = opensTheOutage()

    const events = await theApp().ask('open the outage report', { engine: model.engine })

    expect(workspaceEvents(events)).toEqual([])
    expect(model.told()).toBe(
      "Not opened: you haven't found a document with the id 9 in this conversation, so nothing was opened. Tell the " +
        "user you haven't found that document, and offer to search for it.",
    )
  })

  it("after a search that didn't find it: nothing opens", async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('policy')

    const events = await app.ask('open the outage report', { conversation, workspace, engine: opensTheOutage().engine })

    expect(workspaceEvents(events)).toEqual([])
  })

  it('a search the user typed in the Workspace counts as found', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('policy')
    const typed = await app.api().editWorkspace(workspace.id, { widget: 'search', query: 'outage' })

    const events = await app.ask('open it', { conversation, workspace: typed, engine: opensTheOutage().engine })

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'document', document: theOutage })])
  })

  it('a search the user typed earlier in the Workspace still counts, once they typed another', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('policy')
    await app.api().editWorkspace(workspace.id, { widget: 'search', query: 'outage' })
    const typed = await app.api().editWorkspace(workspace.id, { widget: 'search', query: 'policy' })

    const events = await app.ask('open the outage report', { conversation, workspace: typed, engine: opensTheOutage().engine })

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ widget: 'document', document: theOutage })])
  })

  it('a Lookup counts as found: the model looks the outage report up out of sight, then opens it, in the same Reply', async () => {
    const model = fakeModel(
      { says: [{ type: 'tool call', id: 'call_1', name: 'search_documents', arguments: { query: 'outage' } }] },
      { says: [{ type: 'tool call', id: 'call_2', name: 'open_document', arguments: { id: '9' } }] },
      { says: [{ type: 'text', text: 'Done.' }] },
    )

    const events = await theApp().ask('open the outage report', { engine: modelEngine(model.ask) })

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'document', document: theOutage })])
  })

  it('a Lookup in an earlier Reply still counts', async () => {
    const app = theApp()
    const model = fakeModel(
      { says: [{ type: 'tool call', id: 'call_1', name: 'search_documents', arguments: { query: 'outage' } }] },
      { says: [{ type: 'text', text: 'There was an outage.' }] },
    )
    const [start] = await app.ask('was there an outage?', { engine: modelEngine(model.ask) })
    const conversation = start?.type === 'conversation.start' ? start.id : ''

    const events = await app.ask('open the outage report', { conversation, engine: opensTheOutage().engine })

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'document', document: theOutage })])
  })

  it('a search the assistant could only propose counts: it was told what it would find', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('policy')
    const typed = await app.api().editWorkspace(workspace.id, { widget: 'search', query: 'leave' })
    const model = fakeModel(
      { says: [{ type: 'tool call', id: 'call_1', name: 'show_search', arguments: { query: 'outage' } }] },
      { says: [{ type: 'text', text: 'I suggested a search.' }] },
    )
    const proposed = await app.ask('search for outage', { conversation, workspace, engine: modelEngine(model.ask) })
    expect(workspaceEvents(proposed)).toEqual([expect.objectContaining({ type: 'workspace.proposal', widget: 'search', query: 'outage' })])

    const events = await app.ask('open the outage report', { conversation, workspace: typed, engine: opensTheOutage().engine })

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'document', document: theOutage })])
  })

  it('a search the Workspace showed earlier in the Conversation still counts, once it shows another', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const typed = await app.api().editWorkspace(workspace.id, { widget: 'search', query: 'policy' })

    const events = await app.ask('open the outage report', { conversation, workspace: typed, engine: opensTheOutage().engine })

    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ widget: 'document', document: theOutage })])
  })
})

// The Steps among these Events.
const steps = (events: AssistantEvent[]) => events.filter(({ type }) => type.startsWith('step.'))
// The titles of these Events' Steps, as they start and end.
const stepTitles = (events: AssistantEvent[]) =>
  events.flatMap((event) => (event.type === 'step.start' || event.type === 'step.end' ? [event.title] : []))

describe('the assistant reads a document to answer', () => {
  it('reading out of sight: "what does the outage report say?" reads it in a Step, answers from its text, and leaves the Workspace as it was', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')

    const events = await app.ask('what does the outage report say?', { conversation, workspace })

    expect(steps(events)).toEqual([
      expect.objectContaining({ type: 'step.start', title: "Reading 'Incident Report: Website Outage'" }),
      { type: 'step.end', id: expect.any(String), title: "Read 'Incident Report: Website Outage'" },
    ])
    expect(replyText(events)).toBe(
      '**Incident Report: Website Outage** says: "On the 14th of May, the website was down from 09:10 to 11:12."',
    )
    expect(workspaceEvents(events)).toEqual([])
    expect((await app.api().getConversation(conversation))?.workspace).toEqual(workspace)
  })

  it("a document it hasn't found yet: it searches for it first, out of sight, then reads it", async () => {
    const events = await theApp().ask('What does the outage report say')

    expect(stepTitles(events)).toEqual([
      'Searching for "outage"',
      'Searched for "outage" · 1 document',
      "Reading 'Incident Report: Website Outage'",
      "Read 'Incident Report: Website Outage'",
    ])
  })

  it('reading what is open: "what does it say about the status page?" reads the open document, and answers from it', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const [opened] = workspaceEvents(await app.ask('show me the outage report', { conversation, workspace }))

    const events = await app.ask('what does it say about the status page?', {
      conversation,
      workspace: opened as unknown as OpenWorkspace,
    })

    expect(stepTitles(events)).toEqual([
      "Reading 'Incident Report: Website Outage'",
      "Read 'Incident Report: Website Outage'",
    ])
    expect(replyText(events)).toBe(
      '**Incident Report: Website Outage** says: "The status page moved to a separate provider."',
    )
    expect(workspaceEvents(events)).toEqual([])
  })

  it('reading what is open inside Search: "what does it say about the status page?" reads the document open there, and answers from it', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const reading = await app.api().editWorkspace(workspace.id, { widget: 'search', document: '9' })

    const events = await app.ask('what does it say about the status page?', { conversation, workspace: reading })

    expect(stepTitles(events)).toEqual([
      "Reading 'Incident Report: Website Outage'",
      "Read 'Incident Report: Website Outage'",
    ])
    expect(replyText(events)).toBe(
      '**Incident Report: Website Outage** says: "The status page moved to a separate provider."',
    )
    expect(workspaceEvents(events)).toEqual([])
  })

  it('a document it can\'t find: "what does the budget memo say?" searches for it, finds nothing, reads nothing, and says it hasn\'t found it', async () => {
    const events = await theApp().ask('what does the budget memo say?')

    expect(stepTitles(events)).toEqual(['Searching for "budget"', 'Searched for "budget" · no documents'])
    expect(replyText(events)).toBe("I haven't found \"budget memo\" in this conversation. Search for it first, then I can read it.")
  })

  it("a document the Workspace shows that the assistant hasn't found in this Conversation: it reads nothing, and says it hasn't found it", async () => {
    const shown: Workspace = { id: 'w1', version: 1, widget: 'search', query: 'outage', results: [{ ...theOutage, snippet: 'The website was down.' }] }

    const events = await theApp().ask('what does the outage report say?', { workspace: shown })

    expect(steps(events)).toEqual([])
    expect(replyText(events)).toBe("I haven't found **Incident Report: Website Outage** in this conversation.")
  })

  it("the document can't be read: while documents.fails is on, the Step says so, and so does the assistant", async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')

    const events = await app.ask('what does the outage report say?', {
      conversation,
      workspace,
      switches: { ...allOff, 'documents.fails': true },
    })

    expect(steps(events)).toEqual([
      expect.objectContaining({ type: 'step.start', title: "Reading 'Incident Report: Website Outage'" }),
      expect.objectContaining({ type: 'step.end', title: "Couldn't read 'Incident Report: Website Outage'", failed: true }),
    ])
    expect(replyText(events)).toBe(
      "I couldn't read **Incident Report: Website Outage**: reading documents isn't working right now, so I can only " +
        'go by its title.',
    )
  })
})

describe('what the model is told when it reads a document', () => {
  // A model that reads the outage report by its id, then answers; and what it was told of the reading.
  function readsTheOutage() {
    const call: ModelSaid = { type: 'tool call', id: 'call_1', name: 'read_document', arguments: { id: '9' } }
    const model = fakeModel({ says: [call] }, { says: [{ type: 'text', text: 'Done.' }] })
    return { engine: modelEngine(model.ask), told: () => model.asked[1]?.messages.at(-1)?.content }
  }

  it("the document's whole text, in a Step, while the Workspace is unchanged", async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const model = readsTheOutage()

    const events = await app.ask('what does the outage report say?', { conversation, workspace, engine: model.engine })

    expect(stepTitles(events)).toEqual([
      "Reading 'Incident Report: Website Outage'",
      "Read 'Incident Report: Website Outage'",
    ])
    expect(workspaceEvents(events)).toEqual([])
    expect(model.told()).toBe(
      'The whole text of "Incident Report: Website Outage", which only you see:\n\n' +
        'On the 14th of May, the website was down from 09:10 to 11:12.\n\n## What happened\n\nThe certificate expired ' +
        'overnight.\n\n## What we changed\n\n- The status page moved to a separate provider.',
    )
  })

  it('reads a document open as the Document Widget, and the Workspace still shows it', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const [opened] = workspaceEvents(await app.ask('show me the outage report', { conversation, workspace }))
    const model = readsTheOutage()

    const events = await app.ask('what happened?', { conversation, workspace: opened as unknown as OpenWorkspace, engine: model.engine })

    expect(model.told()).toMatch(/^The whole text of "Incident Report: Website Outage"/)
    expect(workspaceEvents(events)).toEqual([])
    expect((await app.api().getConversation(conversation))?.workspace).toEqual(expect.objectContaining({ widget: 'document', document: theOutage }))
  })

  it('reads a document the user opened in Search', async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('policy')
    await app.api().editWorkspace(workspace.id, { widget: 'search', query: 'outage' })
    const reading = await app.api().editWorkspace(workspace.id, { widget: 'search', document: '9' })
    const model = readsTheOutage()

    await app.ask('what happened?', { conversation, workspace: reading, engine: model.engine })

    expect(model.told()).toMatch(/^The whole text of "Incident Report: Website Outage"/)
  })

  it("a document it hasn't found: no Step, and the model is told to say so and offer to search", async () => {
    const model = readsTheOutage()

    const events = await theApp().ask('what does the outage report say?', { engine: model.engine })

    expect(steps(events)).toEqual([])
    expect(model.told()).toBe(
      "Not read: you haven't found a document with the id 9 in this conversation, so nothing was read. Tell the " +
        "user you haven't found that document, and offer to search for it.",
    )
  })

  it("the document can't be read: the model is told to say so, and answer as best it can", async () => {
    const app = theApp()
    const { conversation, workspace } = await app.searchedFor('report')
    const model = readsTheOutage()

    const events = await app.ask('what does the outage report say?', {
      conversation,
      workspace,
      switches: { ...allOff, 'documents.fails': true },
      engine: model.engine,
    })

    expect(stepTitles(events)).toEqual([
      "Reading 'Incident Report: Website Outage'",
      "Couldn't read 'Incident Report: Website Outage'",
    ])
    expect(model.told()).toBe(
      "The document couldn't be read: reading documents is not working right now, so nothing was read. Do not try " +
        "again: tell the user you couldn't read it, and answer as best you can without it.",
    )
  })
})
