import { FeatureCards } from '../components/FeatureCards'
import { useManifest } from '../hooks/useManifest'
import { useFeatureLinks } from './featureLinks'

export function AvailableFeaturesCards() {
  return <FeatureCards links={useFeatureLinks(useManifest())} />
}
