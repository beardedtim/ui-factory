import { describe, expect, it } from 'vitest'
import { Refused, type AssistantEvent } from '../assistant/assistant.logic'
import type { Engine } from '../assistant/engine.logic'
import { fakeModel } from '../assistant/fakeModel.logic'
import { modelEngine } from '../assistant/modelEngine.logic'
import { inMemoryStore, ownAssistantApi } from '../assistant/ownAssistantApi.logic'
import { scriptEngine } from '../assistant/scriptEngine.logic'
import type { Document } from '../documents/document.logic'
import { documentScript, openingDocument } from '../documents/documentScript.logic'
import { fakeReadDocument } from '../documents/fakeReadDocument.logic'
import { fakeDocuments } from '../search/fakeDocuments.logic'
import { lookingUpDocuments, searchScript } from '../search/searchScript.logic'
import { allOff } from './devSwitches.logic'
import { foundDocuments } from './foundDocuments.logic'
import type { Manifest } from './manifest.logic'
import { servedWidgets } from './servedWidgets.logic'

const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: { format: 'markdown', text: '## What happened' },
}

// The app's own Assistant API for a user whose Manifest lists these features, with the Widgets the app serves them,
// over the fake documents, every Dev switch off, and the scripted Engine with its parts for both Widgets, as the app's
// wiring puts it together; or another Engine.
const theApp = (features: Manifest, engine?: Engine) =>
  ownAssistantApi({
    engine:
      engine ??
      scriptEngine({
        switches: () => allOff,
        scripts: [documentScript({ found: foundDocuments, lookUp: lookingUpDocuments }), searchScript({ open: openingDocument })],
      }),
    widgets: () => servedWidgets(features, { find: fakeDocuments(), read: fakeReadDocument({ documents: [outage] }), switches: allOff }),
    store: inMemoryStore(),
  })

// The Events of the Reply to this Question, in a new Conversation.
async function ask(features: Manifest, question: string, engine?: Engine) {
  const events: AssistantEvent[] = []
  for await (const event of theApp(features, engine).ask(question, undefined)) events.push(event)
  return events
}

const steps = (events: AssistantEvent[]) => events.filter(({ type }) => type.startsWith('step.'))
const workspaceEvents = (events: AssistantEvent[]) => events.filter(({ type }) => type.startsWith('workspace.'))
const replyText = (events: AssistantEvent[]) =>
  events.flatMap((event) => (event.type === 'text.delta' ? [event.text] : [])).join('')

// A model that answers at once; and what it was asked.
function answers() {
  const model = fakeModel({ says: [{ type: 'text', text: 'Hi.' }] })
  const asked = () => model.asked[0]!
  return { engine: modelEngine(model.ask), offered: () => asked().tools?.map(({ name }) => name), told: () => JSON.stringify(asked().messages) }
}

describe('with the Assistant but not Search, the assistant searches without a search page', () => {
  const assistantOnly: Manifest = ['assistant']

  it('"show me the outage report" searches out of sight, as a Step, then opens the document under "Document"', async () => {
    const events = await ask(assistantOnly, 'show me the outage report')

    expect(steps(events)).toEqual([
      expect.objectContaining({ type: 'step.start', title: 'Searching for "outage"' }),
      expect.objectContaining({ type: 'step.end', title: 'Searched for "outage" · 1 document' }),
    ])
    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'document' })])
    expect(replyText(events)).toBe("Here's **Incident Report: Website Outage**.")
  })

  it('"search for report" searches out of sight, as a Step, says what it found, and never shows Search', async () => {
    const events = await ask(assistantOnly, 'search for report')

    expect(steps(events)).toEqual([
      expect.objectContaining({ type: 'step.start', title: 'Searching for "report"' }),
      expect.objectContaining({ type: 'step.end', title: 'Searched for "report" · 5 documents' }),
    ])
    expect(workspaceEvents(events)).toEqual([])
    expect(replyText(events)).toBe(
      'I found 5 documents for "report": **Annual Report 2025**, **Quarterly Sales Report**, **Incident Report: ' +
        'Website Outage**, **Security Awareness Training** and **Accessibility Statement**.',
    )
  })

  it('the model is offered the search out of sight and opening a document, never showing Search, and is told nothing of it', async () => {
    const model = answers()

    await ask(assistantOnly, 'hello', model.engine)

    expect(model.offered()).toEqual(['search_documents', 'open_document'])
    expect(model.told()).toContain('Search gives you one tool, `search_documents`')
    expect(model.told()).not.toContain('show_search')
  })

  it('an Edit that would show Search in the Workspace is refused, and the Workspace keeps the document', async () => {
    const api = theApp(assistantOnly)
    const events: AssistantEvent[] = []
    for await (const event of api.ask('show me the outage report', undefined)) events.push(event)
    const [opened] = workspaceEvents(events)
    const workspace = opened?.type === 'workspace.update' ? opened.id : ''

    await expect(api.editWorkspace(workspace, { widget: 'search', query: 'report' })).rejects.toThrow(Refused)
  })
})

describe('with Search and the Assistant, nothing changes', () => {
  const both: Manifest = ['search', 'assistant']

  it('"search for report" shows Search in the Workspace', async () => {
    const events = await ask(both, 'search for report')

    expect(steps(events)).toEqual([])
    expect(workspaceEvents(events)).toEqual([expect.objectContaining({ type: 'workspace.update', widget: 'search', query: 'report' })])
  })

  it('the model is offered showing Search too, and told how', async () => {
    const model = answers()

    await ask(both, 'hello', model.engine)

    expect(model.offered()).toEqual(['search_documents', 'show_search', 'open_document'])
    expect(model.told()).toContain('`show_search` opens Search')
  })
})
