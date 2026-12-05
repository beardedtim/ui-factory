import { featureLinks, type FeatureLink } from './featureLinks.logic'
import { useAddresses, useManifest } from './outside.session'

// A link to each feature this user may use: what the nav and the home page's cards show.
export const useFeatureLinks = (): FeatureLink[] => featureLinks(useManifest(), useAddresses())
