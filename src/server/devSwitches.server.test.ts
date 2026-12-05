import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { devSwitches } from './devSwitches.server'

const allOff = {
  'search.fails': false,
  'search.slow': false,
  'assistant.fails': false,
  'assistant.slow': false,
  'assistant.drops': false,
}

// A Dev switch file with this text, in a fresh folder.
async function devFile(text: string) {
  const path = join(await mkdtemp(join(tmpdir(), 'dev-')), 'dev.yaml')
  await writeFile(path, text)
  return path
}

// A comment line, or several, then this switch, off.
const commentedOff = (name: string) => new RegExp(`(^|\\n)(# [^\\n]+\\n)+${name.replace('.', '\\.')}: false\\n`)

describe('config/dev.yaml', () => {
  it('documents every switch, all off', async () => {
    const text = await readFile(join(import.meta.dirname, '../../config/dev.yaml'), 'utf8')
    expect(parse(text)).toEqual(allOff)
    expect(text).toMatch(commentedOff('search.fails'))
    expect(text).toMatch(commentedOff('search.slow'))
    expect(text).toMatch(commentedOff('assistant.fails'))
    expect(text).toMatch(commentedOff('assistant.slow'))
    expect(text).toMatch(commentedOff('assistant.drops'))
  })
})

describe('devSwitches', () => {
  it('reads the switches from the file', async () => {
    const file = await devFile('search.fails: true\nsearch.slow: false\nassistant.drops: true\n')
    expect(devSwitches(file)).toEqual({ ...allOff, 'search.fails': true, 'assistant.drops': true })
  })

  it('reads the file again each time, so a saved change applies to the next request', async () => {
    const file = await devFile('search.fails: false\n')
    expect(devSwitches(file)['search.fails']).toBe(false)
    await writeFile(file, 'search.fails: true\n')
    expect(devSwitches(file)['search.fails']).toBe(true)
  })

  it('a missing file means all off', () => {
    expect(devSwitches(join(tmpdir(), 'no-such-dev.yaml'))).toEqual(allOff)
  })

  it('an empty file means all off', async () => {
    expect(devSwitches(await devFile(''))).toEqual(allOff)
  })

  it('a file that is not valid YAML fails, naming the file', async () => {
    const file = await devFile('search.fails: [true\n')
    expect(() => devSwitches(file)).toThrow(`${file} is not valid YAML: `)
  })
})

describe('each run reads its own switches file', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('reads the file DEV_SWITCHES_FILE names', async () => {
    vi.stubEnv('DEV_SWITCHES_FILE', await devFile('search.fails: true\n'))
    expect(devSwitches()).toEqual({ ...allOff, 'search.fails': true })
  })

  it('a DEV_SWITCHES_FILE that does not exist means all off', () => {
    vi.stubEnv('DEV_SWITCHES_FILE', join(tmpdir(), 'no-such-dev.yaml'))
    expect(devSwitches()).toEqual(allOff)
  })
})
