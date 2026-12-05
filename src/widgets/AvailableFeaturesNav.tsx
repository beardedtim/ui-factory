import { NavLinks } from '../components/NavLinks'
import { useManifest } from '../hooks/useManifest'
import { linksTo } from './featureLinks'

export function AvailableFeaturesNav() {
  return <NavLinks links={linksTo(useManifest())} />
}
