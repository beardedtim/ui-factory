import { describe, expect, it } from 'vitest'
import type { AssistantEvent, Workspace } from './assistant.logic'
import type { Document } from '../search/search.logic'
import { appliedEdit, receiveProposal, updateWorkspace } from './workspace.logic'

const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const salesReport: Document = { id: '2', title: 'Sales Report', type: 'Report', snippet: 'Sales by region.' }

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

    expect(updateWorkspace(undefined, event)).toEqual(showingPolicy)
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

    expect(updateWorkspace(showingPolicy, event)).toEqual({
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

    expect(updateWorkspace(undefined, event)).toEqual({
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

    expect(updateWorkspace(showingPolicy, event)).toBe(showingPolicy)
    expect(updateWorkspace(undefined, event)).toBeUndefined()
  })

  it('leaves the Workspace unchanged for a widget name that is only a property of every object', () => {
    const event = { type: 'workspace.update', widget: 'toString' } as unknown as AssistantEvent

    expect(updateWorkspace(showingPolicy, event)).toBe(showingPolicy)
  })
})

describe('Events that are not for the Workspace', () => {
  it('leave the Workspace unchanged', () => {
    expect(updateWorkspace(showingPolicy, { type: 'text.delta', text: 'I found' })).toBe(showingPolicy)
    expect(updateWorkspace(showingPolicy, { type: 'message.end' })).toBe(showingPolicy)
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
    expect(receiveProposal(undefined, proposal)).toEqual({
      id: 'w1',
      widget: 'search',
      query: 'report',
      results: [salesReport],
    })
  })

  it('the user edits during the reply: leaves the Workspace unchanged', () => {
    expect(updateWorkspace(showingPolicy, proposal)).toBe(showingPolicy)
  })

  it('a newer proposal replaces the one before', () => {
    const budget: AssistantEvent = { ...proposal, query: 'budget', results: [] }

    expect(receiveProposal(receiveProposal(undefined, proposal), budget)).toEqual({
      id: 'w1',
      widget: 'search',
      query: 'budget',
      results: [],
    })
  })

  it('a proposal for an unknown widget, and any other Event, change nothing', () => {
    const held = receiveProposal(undefined, proposal)
    const chart = { type: 'workspace.proposal', id: 'w1', widget: 'chart' } as unknown as AssistantEvent

    expect(receiveProposal(held, chart)).toBe(held)
    expect(receiveProposal(held, { type: 'message.end' })).toBe(held)
  })

  it('apply: is the Edit that sets the Search widget to the proposed Query', () => {
    expect(appliedEdit({ id: 'w1', widget: 'search', query: 'report', results: [salesReport] })).toEqual({
      widget: 'search',
      query: 'report',
    })
  })
})
