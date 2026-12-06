import { describe, expect, it } from 'vitest'
import { foundDocuments } from './foundDocuments.logic'

const outage = { id: '9', title: 'Incident Report: Website Outage' }
const salesReport = { id: '2', title: 'Quarterly Sales Report' }
const leavePolicy = { id: '1', title: 'Annual Leave Policy' }

describe('what the assistant has found in a Conversation: every document it has seen there, whoever searched', () => {
  it('nothing, while it has seen nothing', () => {
    expect(foundDocuments([])).toEqual([])
  })

  it("a search's results, the assistant's or the user's", () => {
    const report = { widget: 'search', query: 'report', results: [{ ...salesReport, type: 'Report', snippet: '…' }] }
    const policy = { widget: 'search', query: 'policy', results: [{ ...leavePolicy, type: 'Policy', snippet: '…' }] }

    expect(foundDocuments([report, policy])).toEqual([salesReport, leavePolicy])
  })

  it('a document the user opened in Search, and one the assistant opened', () => {
    const reading = { widget: 'search', query: 'outage', results: [], document: { ...outage, type: 'Report', summary: '…' } }
    const opened = { widget: 'document', document: { ...leavePolicy, type: 'Policy', summary: '…' } }

    expect(foundDocuments([reading, opened])).toEqual([outage, leavePolicy])
  })

  it('nothing from a Widget that shows no documents', () => {
    expect(foundDocuments([{ widget: 'chart', results: [outage] }])).toEqual([])
  })
})
