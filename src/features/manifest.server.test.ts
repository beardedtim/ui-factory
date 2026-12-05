import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readManifest } from './manifest.server'

afterEach(() => vi.unstubAllEnvs())

async function fixtureListing(manifest: unknown) {
  const fixture = join(await mkdtemp(join(tmpdir(), 'manifest-')), 'manifest.json')
  await writeFile(fixture, JSON.stringify(manifest))
  return fixture
}

describe('readManifest', () => {
  it('lists the features in the fixture', async () => {
    vi.stubEnv('FEATURES', undefined)
    await expect(readManifest()).resolves.toEqual(['search', 'assistant'])
  })

  it('lists only the features named in FEATURES', async () => {
    vi.stubEnv('FEATURES', 'search')
    await expect(readManifest()).resolves.toEqual(['search'])
  })

  it('lists no features when FEATURES is empty', async () => {
    vi.stubEnv('FEATURES', '')
    await expect(readManifest()).resolves.toEqual([])
  })

  it('ignores features the app does not know in FEATURES', async () => {
    vi.stubEnv('FEATURES', 'search, foo,search , assistant')
    await expect(readManifest()).resolves.toEqual(['search', 'assistant'])
  })

  it('ignores features the app does not know in the fixture', async () => {
    vi.stubEnv('FEATURES', undefined)
    const fixture = await fixtureListing(['foo', 'assistant', ' search', 'assistant'])
    await expect(readManifest(fixture)).resolves.toEqual(['assistant', 'search'])
  })

  it('fails when the fixture is missing', async () => {
    vi.stubEnv('FEATURES', undefined)
    await expect(readManifest('src/features/missing.json')).rejects.toThrow()
  })
})
