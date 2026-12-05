import { featureIds, type FeatureId, type Manifest } from '../core/manifest'
import type { ReadManifest } from './readManifest'

// The Manifest answer: the features the Manifest lists that the app knows, each once, in the Manifest's order.
export const manifestAnswer = async (read: ReadManifest): Promise<Manifest> => knownFeatures(await read())

const isKnown = (id: string): id is FeatureId => (featureIds as readonly string[]).includes(id)

const knownFeatures = (ids: string[]): Manifest => [...new Set(ids.map((id) => id.trim()).filter(isKnown))]
