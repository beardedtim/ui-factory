import { describe, expect, it } from 'vitest'
import type { Document } from './search.logic'
import { findDocumentsContract } from './findDocuments.logic.contract'
import { fixtureDocuments } from './fixtureDocuments.edge'

findDocumentsContract('the fixture documents', async (documents) => fixtureDocuments(documents))

describe('the fixture documents', () => {
  const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
  const annualReport: Document = { id: '2', title: 'Annual Report', type: 'Report', snippet: 'Covers the travel policy.' }
  const onboarding: Document = { id: '3', title: 'Onboarding Guide', type: 'Guide', snippet: 'Your first week.' }
  const find = fixtureDocuments([leavePolicy, annualReport, onboarding])

  it('finds every document whose title or snippet contains the Query', async () => {
    expect(await find('policy')).toEqual([leavePolicy, annualReport])
  })

  it("finds the same documents whatever the Query's case", async () => {
    expect(await find('POLICY')).toEqual([leavePolicy, annualReport])
  })

  it('finds nothing for an empty Query', async () => {
    expect(await find('')).toEqual([])
  })

  it('holds the fixture documents unless it is given others', async () => {
    expect((await fixtureDocuments()('travel')).map(({ title }) => title)).toEqual(['Travel Guidelines'])
  })
})
