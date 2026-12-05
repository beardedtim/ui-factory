import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { basePort, serversAt } from './e2e/servers'

// layer-ownership ticket 12: each worktree's end-to-end run uses the five ports from the base in its e2e/.ports.
describe("the end-to-end suite's ports", () => {
  const dir = mkdtempSync(join(tmpdir(), 'e2e-ports-'))

  it('come from the base port in the file, when there is one', () => {
    const file = join(dir, 'ports')
    writeFileSync(file, '3300\n')

    expect(basePort(file)).toBe(3300)
  })

  it('are the usual ones, from 3200, when there is no file', () => {
    expect(basePort(join(dir, 'none'))).toBe(3200)
  })

  it('fail, naming the file, when it does not hold a port', () => {
    const file = join(dir, 'not-a-port')
    writeFileSync(file, 'soon\n')

    expect(() => basePort(file)).toThrow(`${file} should hold one port number, such as 3300`)
  })

  it('give the four dev servers the base and the next three, and the other assistant the fifth', () => {
    expect(serversAt(3300)).toEqual({
      all: { url: 'http://localhost:3300', features: 'search,assistant' },
      searchOnly: { url: 'http://localhost:3301', features: 'search' },
      assistantOnly: { url: 'http://localhost:3302', features: 'assistant' },
      otherAssistant: {
        url: 'http://localhost:3303',
        features: 'assistant',
        assistantApiUrl: 'http://localhost:3304/assistant',
      },
    })
  })
})
