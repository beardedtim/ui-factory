import { describe, expect, it } from 'vitest'
import { replyTools } from '../assistant/engine.logic'
import { fakeDocuments } from './fakeDocuments.logic'
import { searchActions } from './search.logic'
import { searchWidget, servedSearchWidget } from './searchWidget.logic'

const switches = { 'search.fails': false, 'search.slow': false }
const served = () => servedSearchWidget({ find: fakeDocuments(), switches })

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
    const edited = await served().edit({ widget: 'search', query: 'brand' })

    expect(edited).toMatchObject({ widget: 'search', query: 'brand' })
    expect((edited?.results as { title: string }[]).map(({ title }) => title)).toEqual(['Brand Guidelines'])
  })

  it('an Edit without a Query is no part of Search', () => {
    expect(served().edit({ widget: 'search' })).toBeUndefined()
  })

  it('the search action is not taken without a Query', () => {
    expect(served().actions.search.take({})).toBeUndefined()
    expect(served().actions.search.take({ query: '   ' })).toBeUndefined()
  })
})
