import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readManifestContract } from '../server/readManifest.contract'
import { fixtureManifest } from './fixtureManifest'

// A Manifest fixture file of its own, listing these features, as the file's JSON.
async function fileListing(features: unknown) {
  const file = join(await mkdtemp(join(tmpdir(), 'manifest-')), 'manifest.json')
  await writeFile(file, JSON.stringify(features))
  return file
}

readManifestContract('the fixture Manifest', async (features) => fixtureManifest(await fileListing(features)))

describe('the fixture Manifest', () => {
  it('reads the fixture file in the repo unless it is given another', async () => {
    await expect(fixtureManifest()()).resolves.toEqual(['search', 'assistant'])
  })

  it('reads the file again on every call, so an edit takes effect without a restart', async () => {
    const file = await fileListing(['search'])
    const read = fixtureManifest(file)
    await read()
    await writeFile(file, JSON.stringify(['assistant']))

    await expect(read()).resolves.toEqual(['assistant'])
  })

  it('fails when the file is missing', async () => {
    await expect(fixtureManifest('src/infrastructure/missing.json')()).rejects.toThrow()
  })
})
