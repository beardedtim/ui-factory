import type { FeatureId, Manifest } from '../core/manifest'
import { useAddresses } from '../hooks/useAddresses'

const titles: Record<FeatureId, string> = { search: 'Search', assistant: 'Assistant' }

// A link to each feature in the Manifest, at the address the app gives it.
export function useFeatureLinks(manifest: Manifest) {
  const { features } = useAddresses()
  return manifest.map((id) => ({ title: titles[id], href: features[id] }))
}
