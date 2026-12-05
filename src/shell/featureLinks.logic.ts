import type { Addresses } from './addresses.logic'
import type { FeatureId, Manifest } from './manifest.logic'

const titles: Record<FeatureId, string> = { search: 'Search', assistant: 'Assistant' }

// A link to a feature, as the nav and the home page's cards show it.
export type FeatureLink = { title: string; href: string }

// A link to each feature in the Manifest, in the Manifest's order, at the Address the app gives it.
export const featureLinks = (manifest: Manifest, { features }: Pick<Addresses, 'features'>): FeatureLink[] =>
  manifest.map((id) => ({ title: titles[id], href: features[id] }))
