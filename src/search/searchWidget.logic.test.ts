import { describe, expect, it } from 'vitest'
import { Refused } from '../assistant/assistant.logic'
import { replyTools } from '../assistant/engine.logic'
import type { Document } from '../documents/document.logic'
import { fakeReadDocument } from '../documents/fakeReadDocument.logic'
import { fakeDocuments } from './fakeDocuments.logic'
import { searchActions } from './search.logic'
import { searchWidget, servedSearchWidget } from './searchWidget.logic'

const switches = { 'search.fails': false, 'search.slow': false, 'documents.fails': false }
const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: { format: 'markdown', text: '## What happened' },
}
const served = (switched = switches) =>
  servedSearchWidget({ find: fakeDocuments(), read: fakeReadDocument({ documents: [outage] }), switches: switched }, { shows: true })

// Search for "report" as the Workspace holds it, with one of its results.
const report = {
  id: 'w1',
  version: 1,
  widget: 'search',
  query: 'report',
  results: [{ id: '9', title: 'Incident Report: Website Outage', type: 'Report', snippet: 'Down for two hours.' }],
}

describe('Search is a Widget by one declaration', () => {
  it('names the Widget, and gives the Workspace its heading', () => {
    expect(searchWidget.name).toBe('search')
    expect(searchWidget.title).toBe('Search')
  })

  it('declares only actions of the Search Screen, each described in words the model reads', () => {
    expect(Object.keys(searchWidget.actions)).toEqual(['search'])
    expect(Object.keys(searchActions)).toContain('search')
    expect(searchWidget.actions.search.shows.description).toMatch(/^Show the user a search in the Workspace/)
    expect(searchWidget.actions.search.looksUp.description).toMatch(/^Look up the organisation's documents/)
  })

  it("the assistant's tools are the Screen's actions: the one that looks up, and the one that shows, and no other", () => {
    const tools = replyTools([served()], (state) => ({ type: 'workspace.update', id: 'w1', version: 1, ...state }))

    expect(tools.map(({ name, widget }) => ({ name, widget }))).toEqual([
      { name: 'search_documents', widget: 'search' },
      { name: 'show_search', widget: 'search' },
    ])
    expect(tools.map(({ parameters }) => parameters.required)).toEqual([['query'], ['query']])
  })

  it("words the Proposal: what the assistant wants to change the user's search to", () => {
    const proposed = { widget: 'search', query: 'report', results: [] }

    expect(searchWidget.proposes(proposed)).toBe('The assistant wants to change this search to "report"')
  })

  it('applies a Proposal as the Edit that sets its Query, without its results', () => {
    const proposed = { id: 'w1', widget: 'search', query: 'report', results: [{ id: '6' }] }

    expect(searchWidget.applies(proposed)).toEqual({ widget: 'search', query: 'report' })
  })
})

describe('Search as the Assistant API serves it', () => {
  it("the user's Edit sets the Query: the Widget's state is the Query with the documents it finds", async () => {
    const edited = await served().edit({ widget: 'search', query: 'brand' }, report)

    expect(edited).toMatchObject({ widget: 'search', query: 'brand' })
    expect((edited?.results as { title: string }[]).map(({ title }) => title)).toEqual(['Brand Guidelines'])
  })

  it('an Edit without a Query or a document is no part of Search', () => {
    expect(served().edit({ widget: 'search' }, report)).toBeUndefined()
  })

  it("opening a document is the user's Edit: the Query and results stay, and the Widget refers to the document, without its text", async () => {
    expect(await served().edit({ widget: 'search', document: '9' }, report)).toEqual({
      widget: 'search',
      query: 'report',
      results: report.results,
      document: { id: '9', title: 'Incident Report: Website Outage', type: 'Report', summary: 'The website was down for two hours.' },
    })
  })

  it('going back to the results is the Edit that closes the document', async () => {
    const reading = { ...report, document: { id: '9', title: 'Incident Report: Website Outage', type: 'Report', summary: '…' } }

    expect(await served().edit({ widget: 'search', document: null }, reading)).toEqual({
      widget: 'search',
      query: 'report',
      results: report.results,
    })
  })

  it('a new Query closes the document', async () => {
    const reading = { ...report, document: { id: '9', title: 'Incident Report: Website Outage', type: 'Report', summary: '…' } }

    expect(await served().edit({ widget: 'search', query: 'brand' }, reading)).not.toHaveProperty('document')
  })

  it("opening a document fails while documents.fails is on, and is refused if no document has its id", async () => {
    await expect(served({ ...switches, 'documents.fails': true }).edit({ widget: 'search', document: '9' }, report)).rejects.toThrow()
    await expect(served().edit({ widget: 'search', document: '99' }, report)).rejects.toThrow(Refused)
  })

  it('opens a document only in Search: an Edit of another Widget is no part of it', () => {
    expect(served().edit({ widget: 'search', document: '9' }, { id: 'w1', version: 1, widget: 'chart' })).toBeUndefined()
  })

  it("the assistant sees the document the user is reading, by its title and summary", () => {
    const reading = { ...report, document: { id: '9', title: 'Incident Report: Website Outage', type: 'Report', summary: 'Down for two hours.' } }

    expect(served().seen(reading)).toBe(
      'The Workspace beside the chat shows Search for "report", which finds: ' +
        '[{"id":"9","title":"Incident Report: Website Outage","type":"Report","snippet":"Down for two hours."}] ' +
        'Reading Document: "Incident Report: Website Outage". Down for two hours.',
    )
  })

  it('the search action is not taken without a Query', () => {
    expect(served().actions.search.take({}, [])).toBeUndefined()
    expect(served().actions.search.take({ query: '   ' }, [])).toBeUndefined()
  })
})
