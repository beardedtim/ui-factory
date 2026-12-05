import { describe, expect, it } from 'vitest'
import { featureLinks } from './featureLinks.logic'

const addresses = { features: { search: '/find', assistant: '/ask' } }

describe('featureLinks', () => {
  it('links to each feature in the Manifest, in its order, at the Address it is given', () => {
    expect(featureLinks(['assistant', 'search'], addresses)).toEqual([
      { title: 'Assistant', href: '/ask' },
      { title: 'Search', href: '/find' },
    ])
  })

  it('leaves out a feature the Manifest leaves out', () => {
    expect(featureLinks(['search'], addresses)).toEqual([{ title: 'Search', href: '/find' }])
  })

  it('links nowhere when the Manifest lists no features', () => {
    expect(featureLinks([], addresses)).toEqual([])
  })
})
