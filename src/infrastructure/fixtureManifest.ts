import { readFile } from 'node:fs/promises'
import type { ReadManifest } from '../server/readManifest'

// Reads the Manifest from the fixture file (the server's `ReadManifest`), or from this file: a JSON list of feature ids.
// The file is read on every call, so editing it takes effect without a restart. Its path is resolved from the working
// directory (the repo root), not this module, which a production build moves.
export const fixtureManifest =
  (file = 'src/infrastructure/manifest.json'): ReadManifest =>
  async () =>
    JSON.parse(await readFile(file, 'utf8'))
