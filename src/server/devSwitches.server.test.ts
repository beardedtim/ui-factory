import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { describe, expect, it } from 'vitest'
import { devPaces, devSwitches } from './devSwitches.server'

const allOff = {
  'search.fails': false,
  'search.slow': false,
  'assistant.fails': false,
  'assistant.slow': false,
  'assistant.drops': false,
}

// A request from a browser holding these cookies.
const withCookies = (cookie: string) => new Request('http://localhost/search', { headers: { cookie } })
const noCookies = new Request('http://localhost/search')

describe('Dev switches by env var, for the developer running task dev', () => {
  it('each switch has an env var that turns it on for every request', () => {
    expect(devSwitches({ SEARCH_FAILS: '1' }, noCookies)).toEqual({ ...allOff, 'search.fails': true })
    expect(devSwitches({ SEARCH_SLOW: '1' }, noCookies)).toEqual({ ...allOff, 'search.slow': true })
    expect(devSwitches({ ASSISTANT_FAILS: '1' }, noCookies)).toEqual({ ...allOff, 'assistant.fails': true })
    expect(devSwitches({ ASSISTANT_SLOW: 'true' }, noCookies)).toEqual({ ...allOff, 'assistant.slow': true })
    expect(devSwitches({ ASSISTANT_DROPS: 'true' }, noCookies)).toEqual({ ...allOff, 'assistant.drops': true })
  })

  it('with no env var set, or one set to 0 or empty, every switch is off', () => {
    expect(devSwitches({}, noCookies)).toEqual(allOff)
    expect(devSwitches({ SEARCH_FAILS: '0', SEARCH_SLOW: '', ASSISTANT_SLOW: 'false' }, noCookies)).toEqual(allOff)
  })
})

describe('Dev switches by request, for one end-to-end test', () => {
  it('a request turns on the switches its dev-switch cookies name, for itself only', () => {
    const request = withCookies('theme=dark; dev-switch.search.fails=on; dev-switch.assistant.slow=on')

    expect(devSwitches({}, request)).toEqual({ ...allOff, 'search.fails': true, 'assistant.slow': true })
    expect(devSwitches({}, noCookies)).toEqual(allOff)
  })

  it('a request adds its switches to those the env vars turn on', () => {
    expect(devSwitches({ SEARCH_SLOW: '1' }, withCookies('dev-switch.assistant.drops=on'))).toEqual({
      ...allOff,
      'search.slow': true,
      'assistant.drops': true,
    })
  })

  it('without a request, only the env vars count', () => {
    expect(devSwitches({ ASSISTANT_FAILS: '1' })).toEqual({ ...allOff, 'assistant.fails': true })
  })
})

describe('the slow switches pace', () => {
  it("keeps today's with no pace set: 300 ms per Event, 1.5 s per Step, 2 s per search", () => {
    expect(devPaces({})).toEqual({ event: 300, step: 1500, search: 2000 })
  })

  it('takes each pace, in milliseconds, from its env var', () => {
    expect(devPaces({ ASSISTANT_SLOW_EVENT_MS: '10', ASSISTANT_SLOW_STEP_MS: '50', SEARCH_SLOW_MS: '100' })).toEqual({
      event: 10,
      step: 50,
      search: 100,
    })
  })

  it('in the end-to-end suite (.env.e2e), is a small part of today\'s', () => {
    const e2e = devPaces(parseEnv(readFileSync(join(import.meta.dirname, '../../.env.e2e'), 'utf8')))

    expect(e2e.event).toBeLessThanOrEqual(300 / 5)
    expect(e2e.step).toBeLessThanOrEqual(1500 / 2)
    expect(e2e.search).toBeLessThanOrEqual(2000 / 2)
  })
})
