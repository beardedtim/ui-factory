import { NavLinks } from '../components/NavLinks'
import { useManifest } from '../hooks/useManifest'
import { useFeatureLinks } from './featureLinks'

export function AvailableFeaturesNav() {
  return <NavLinks links={useFeatureLinks(useManifest())} />
}
