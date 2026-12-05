import type { FeatureId, Manifest } from '../core/manifest'

const featureLinks: Record<FeatureId, { title: string; href: string }> = {
  search: { title: 'Search', href: '/search' },
  assistant: { title: 'Assistant', href: '/assistant' },
}

export const linksTo = (manifest: Manifest) => manifest.map((id) => featureLinks[id])
