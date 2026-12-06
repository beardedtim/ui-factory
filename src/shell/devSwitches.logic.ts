// The Dev switches: each makes the app fail or slow down on purpose, so that state can be tried by hand or by a test.
export type DevSwitches = {
  'search.fails': boolean
  'search.slow': boolean
  'assistant.fails': boolean
  'assistant.slow': boolean
  'assistant.drops': boolean
  'documents.fails': boolean
}

// Every Dev switch off: the app as it really is.
export const allOff: DevSwitches = {
  'search.fails': false,
  'search.slow': false,
  'assistant.fails': false,
  'assistant.slow': false,
  'assistant.drops': false,
  'documents.fails': false,
}

// The env var that turns each Dev switch on for every request, as the developer starts the app: `SEARCH_SLOW=1 task dev`.
const envVars: Record<keyof DevSwitches, string> = {
  'search.fails': 'SEARCH_FAILS',
  'search.slow': 'SEARCH_SLOW',
  'assistant.fails': 'ASSISTANT_FAILS',
  'assistant.slow': 'ASSISTANT_SLOW',
  'assistant.drops': 'ASSISTANT_DROPS',
  'documents.fails': 'DOCUMENTS_FAILS',
}

type Env = Record<string, string | undefined>

// An env var turns its switch on when set to anything but empty, `0` or `false`.
const isOn = (value = '') => !['', '0', 'false'].includes(value)

// The Dev switches for one request: those the env vars turn on, and those the request's own cookies do, each named
// `dev-switch.<switch>=on` (an end-to-end test sets them in its own browser, so no other test sees them).
export function devSwitches(env: Env, request?: Request): DevSwitches {
  const cookies = request?.headers.get('cookie')?.split(/;\s*/) ?? []
  const on = (name: keyof DevSwitches) => isOn(env[envVars[name]]) || cookies.includes(`dev-switch.${name}=on`)
  return Object.fromEntries(Object.keys(allOff).map((name) => [name, on(name as keyof DevSwitches)])) as DevSwitches
}

// How slow the slow switches are, in milliseconds: the wait before each Event of a Reply and before a Step's end while
// `assistant.slow` is on, and how long a search takes while `search.slow` is on.
export type Paces = { event: number; step: number; search: number }

// The paces the env vars set (`ASSISTANT_SLOW_EVENT_MS`, `ASSISTANT_SLOW_STEP_MS`, `SEARCH_SLOW_MS`), each today's if
// unset: 300 ms per Event, 1.5 s per Step, 2 s per search. The end-to-end suite sets short ones in `.env.e2e`.
export const devPaces = (env: Env): Paces => ({
  event: Number(env.ASSISTANT_SLOW_EVENT_MS || 300),
  step: Number(env.ASSISTANT_SLOW_STEP_MS || 1500),
  search: Number(env.SEARCH_SLOW_MS || 2000),
})
