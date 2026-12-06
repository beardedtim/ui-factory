import type { Page } from '@playwright/test'

// The Dev switches, as the app names them. The suite imports nothing from the app, so it keeps its own list.
export type DevSwitch =
  | 'search.fails'
  | 'search.slow'
  | 'assistant.fails'
  | 'assistant.slow'
  | 'assistant.drops'
  | 'documents.fails'

// Turns this Dev switch on or off for this test only, from its browser's next request: the switch is a cookie of the
// test's own browser context, `dev-switch.<switch>=on`, which every request it makes to the suite's servers carries,
// page loads and fetches alike. Another test, with a browser context of its own, never sees it.
export async function setDevSwitch(page: Page, name: DevSwitch, on: boolean) {
  const cookie = `dev-switch.${name}`
  if (on) await page.context().addCookies([{ name: cookie, value: 'on', domain: 'localhost', path: '/' }])
  else await page.context().clearCookies({ name: cookie })
}
