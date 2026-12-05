import { FeatureCards } from '../components/FeatureCards'
import { useManifest } from '../hooks/useManifest'
import { linksTo } from './featureLinks'

export function AvailableFeaturesCards() {
  return <FeatureCards links={linksTo(useManifest())} />
}
