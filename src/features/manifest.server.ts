import { readFile } from 'node:fs/promises'
import { featureIds, type FeatureId, type Manifest } from '../core/manifest'

// The BFF's Manifest: the FEATURES env var (comma-separated, empty means none) if set, else the fixture file.
// The fixture is read on every call, so editing or moving it takes effect without a restart. Its path is resolved
// from the working directory (the repo root), not this module, which a production build moves.
export async function readManifest(fixture = 'src/features/manifest.json'): Promise<Manifest> {
  const features = process.env.FEATURES
  return knownFeatures(features === undefined ? await readFixture(fixture) : features.split(','))
}

async function readFixture(fixture: string): Promise<string[]> {
  return JSON.parse(await readFile(fixture, 'utf8'))
}

const isKnown = (id: string): id is FeatureId => (featureIds as readonly string[]).includes(id)

const knownFeatures = (ids: string[]): Manifest => [...new Set(ids.map((id) => id.trim()).filter(isKnown))]
