import { expect, test, type APIRequestContext } from '@playwright/test'
import { servers } from './servers'

// The entry script a server's page loads: a bundle under /assets/ from a build, Vite's own modules from `vite dev`.
const entryScript = async (request: APIRequestContext, url: string) =>
  (await (await request.get(url)).text()).match(/<script type="module"[^>]*src="([^"]+)"/)?.[1]

// fast-e2e ticket 04: the suite runs against the e2e build, made at the start of the run, not against `vite dev`.
test('every server the suite runs against serves the same build, its scripts bundled', async ({ request }) => {
  const scripts = await Promise.all(Object.values(servers).map(({ url }) => entryScript(request, url)))

  expect(scripts[0]).toMatch(/^\/assets\/.+\.js$/)
  expect(scripts).toEqual([scripts[0], scripts[0], scripts[0]])
})
