import { describe, expect, it } from 'vitest'
import type { AssistantEvent, Workspace } from './assistant.logic'
import type { FoundDocument } from '../search/search.logic'
import { declaredWorkspace, receiveProposal, updateWorkspace } from './workspace.logic'

// The Widgets declared in these tests: Search alone.
const declared = ['search']

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const salesReport: FoundDocument = { id: '2', title: 'Sales Report', type: 'Report', snippet: 'Sales by region.' }

const showingPolicy: Workspace = { id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] }

describe('the assistant opens Search', () => {
  it('opens the Search widget with the Query and its results, in the Workspace the API named, at its version', () => {
    const event: AssistantEvent = {
      type: 'workspace.update',
      id: 'w1',
      version: 1,
      widget: 'search',
      query: 'policy',
      results: [leavePolicy],
    }

    expect(updateWorkspace(undefined, event, declared)).toEqual(showingPolicy)
  })
})

describe('the assistant changes the search', () => {
  it('holds the new Query and its results, and the new version, in place of the old ones', () => {
    const event: AssistantEvent = {
      type: 'workspace.update',
      id: 'w1',
      version: 2,
      widget: 'search',
      query: 'report',
      results: [salesReport],
    }

    expect(updateWorkspace(showingPolicy, event, declared)).toEqual({
      id: 'w1',
      version: 2,
      widget: 'search',
      query: 'report',
      results: [salesReport],
    })
  })
})

describe('no matches', () => {
  it('opens the Search widget with the Query and no results', () => {
    const event: AssistantEvent = {
      type: 'workspace.update',
      id: 'w1',
      version: 1,
      widget: 'search',
      query: 'zzzz',
      results: [],
    }

    expect(updateWorkspace(undefined, event, declared)).toEqual({
      id: 'w1',
      version: 1,
      widget: 'search',
      query: 'zzzz',
      results: [],
    })
  })
})

describe('an event for an unknown widget', () => {
  it('leaves the Workspace unchanged', () => {
    const event = { type: 'workspace.update', widget: 'chart', series: [1, 2] } as unknown as AssistantEvent

    expect(updateWorkspace(showingPolicy, event, declared)).toBe(showingPolicy)
    expect(updateWorkspace(undefined, event, declared)).toBeUndefined()
  })

  it('leaves the Workspace unchanged for a widget name that is only a property of every object', () => {
    const event = { type: 'workspace.update', widget: 'toString' } as unknown as AssistantEvent

    expect(updateWorkspace(showingPolicy, event, declared)).toBe(showingPolicy)
  })
})

describe('Events that are not for the Workspace', () => {
  it('leave the Workspace unchanged', () => {
    expect(updateWorkspace(showingPolicy, { type: 'text.delta', text: 'I found' }, declared)).toBe(showingPolicy)
    expect(updateWorkspace(showingPolicy, { type: 'message.end' }, declared)).toBe(showingPolicy)
  })
})

describe("the assistant's Proposal", () => {
  const proposal: AssistantEvent = {
    type: 'workspace.proposal',
    id: 'w1',
    widget: 'search',
    query: 'report',
    results: [salesReport],
  }

  it('the user edits during the reply: holds what the assistant wants the Search widget to be', () => {
    expect(receiveProposal(undefined, proposal, declared)).toEqual({
      id: 'w1',
      widget: 'search',
      query: 'report',
      results: [salesReport],
    })
  })

  it('the user edits during the reply: leaves the Workspace unchanged', () => {
    expect(updateWorkspace(showingPolicy, proposal, declared)).toBe(showingPolicy)
  })

  it('a newer proposal replaces the one before', () => {
    const budget: AssistantEvent = { ...proposal, query: 'budget', results: [] }

    expect(receiveProposal(receiveProposal(undefined, proposal, declared), budget, declared)).toEqual({
      id: 'w1',
      widget: 'search',
      query: 'budget',
      results: [],
    })
  })

  it('a proposal for an unknown widget, and any other Event, change nothing', () => {
    const held = receiveProposal(undefined, proposal, declared)
    const chart = { type: 'workspace.proposal', id: 'w1', widget: 'chart' } as unknown as AssistantEvent

    expect(receiveProposal(held, chart, declared)).toBe(held)
    expect(receiveProposal(held, { type: 'message.end' }, declared)).toBe(held)
  })
})

describe("a Widget the app doesn't have", () => {
  const update: AssistantEvent = { type: 'workspace.update', id: 'w2', version: 1, widget: 'search', query: 'report', results: [] }
  const proposal: AssistantEvent = { type: 'workspace.proposal', id: 'w1', widget: 'search', query: 'report', results: [] }

  it('with no declaration for the Widget an Event names, the Workspace and the open Proposal stay as they were', () => {
    const held = { id: 'w1', widget: 'search', query: 'audit', results: [] }

    expect(updateWorkspace(showingPolicy, update, [])).toBe(showingPolicy)
    expect(updateWorkspace(undefined, update, [])).toBeUndefined()
    expect(receiveProposal(held, proposal, [])).toBe(held)
    expect(receiveProposal(undefined, proposal, [])).toBeUndefined()
  })

  it('a Workspace the Assistant API kept is nothing without a declaration for its Widget, and itself with one', () => {
    expect(declaredWorkspace(showingPolicy, [])).toBeUndefined()
    expect(declaredWorkspace(showingPolicy, declared)).toBe(showingPolicy)
    expect(declaredWorkspace(undefined, declared)).toBeUndefined()
  })
})
