// Records the browser-visible Manual Test Steps (1-6). Run from the repo root, with nothing else on ports 3100-3102:
//   node .verification/foundations/04-manifest-drives-nav-and-home/record.mjs
// It starts its own dev servers (the same `vite dev` that `task dev` runs), one per FEATURES setting.
import { spawn } from 'node:child_process'
import { rename } from 'node:fs/promises'
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
const fixture = 'src/features/manifest.json'
const browser = await chromium.launch()
const errors = []

// features: the FEATURES env var, or undefined to leave it unset so the fixture is used.
async function devServer(port, features) {
  const env = { ...process.env, FEATURES: features }
  if (features === undefined) delete env.FEATURES
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', String(port), '--strictPort'], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  return { url: `http://localhost:${port}`, stop: () => server.kill() && exited }
}

// Runs one step in a fresh page, saving <name>.webm; `see` checks what the user sees and takes screenshots.
// expectedErrors: patterns for console errors the step is meant to cause; any other console error fails the run.
async function record(name, url, see, { expectedErrors = [], ...contextOptions } = {}) {
  const context = await browser.newContext({
    recordVideo: { dir, size: { width: 1280, height: 720 } },
    viewport: { width: 1280, height: 720 },
    ...contextOptions,
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`))
  page.on('console', async (message) => {
    if (message.type() !== 'error') return
    // React logs errors as a '%o' format string with the error as an argument, so check the arguments too.
    const args = await Promise.all(message.args().map((arg) => arg.evaluate((value) => String(value)).catch(() => '')))
    const text = [message.text(), ...args].join(' ').replace(/\s+/g, ' ').slice(0, 200)
    if (expectedErrors.some((pattern) => pattern.test(text))) console.log(`${name}: expected console error: ${text}`)
    else errors.push(`${name}: ${text}`)
  })
  await page.goto(url)
  await see(page)
  await page.waitForTimeout(1000)
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  console.log(`${name}: as expected`)
}

// Counts the browser's calls to server functions (the Manifest is the only one) while `act` runs.
async function serverFnCalls(page, act) {
  let calls = 0
  const count = (request) => request.url().includes('/_serverFn/') && calls++
  page.on('request', count)
  await act()
  await page.waitForTimeout(500)
  page.off('request', count)
  return calls
}

const shot = (page, name) => page.screenshot({ path: `${dir}${name}.png` })
const nav = (page) => page.getByRole('navigation')
const main = (page) => page.getByRole('main')

async function expectLinks(scope, names) {
  const links = await scope.getByRole('link').allTextContents()
  if (JSON.stringify(links) !== JSON.stringify(names)) throw new Error(`Expected links ${names}, got ${links}`)
}

async function expectVisible(locator) {
  await locator.waitFor({ state: 'visible', timeout: 5000 })
}

// Steps 1, 2, 5 and 6: the fixture lists search and assistant.
const all = await devServer(3100, undefined)
try {
  await record('1-all-features', all.url, async (page) => {
    await expectVisible(nav(page).getByRole('link', { name: 'Search' }))
    await expectLinks(nav(page), ['Search', 'Assistant'])
    await expectLinks(main(page), ['Search', 'Assistant'])
    await shot(page, '1-all-features')
  })

  // Not a manual step, so not recorded: a client-side navigation reuses the Manifest instead of fetching it again,
  // and replaces the page rather than adding a second copy of it.
  {
    const page = await browser.newPage()
    await page.goto(all.url)
    // Hydrated: React owns the server-rendered header. `window.__TSR_ROUTER__` alone is not enough: it exists before
    // React hydrates, and a navigation in that gap makes React render a second app below the server's HTML.
    await page.waitForFunction(() => Object.keys(document.querySelector('header')).some((key) => key.startsWith('__reactFiber')))
    const calls = await serverFnCalls(page, async () => {
      await page.evaluate(() => window.__TSR_ROUTER__.navigate({ to: '/search' }))
      await page.evaluate(() => window.__TSR_ROUTER__.navigate({ to: '/' }))
    })
    if (calls !== 0) throw new Error(`Client navigation fetched the Manifest ${calls} times`)
    const headers = await page.locator('header').count()
    if (headers !== 1) throw new Error(`Client navigation left ${headers} headers in the page, expected 1`)
    console.log('client navigation: reused the Manifest, no server-function calls, one header')
    await page.close()
  }

  await record('2-placeholder-pages', all.url, async (page) => {
    await main(page).getByRole('link', { name: 'Search' }).click()
    await expectVisible(main(page).getByRole('heading', { name: 'Search', level: 2 }))
    if ((await main(page).innerText()).trim() !== 'Search') throw new Error('Search page shows more than its title')
    await shot(page, '2-search-page')
    await page.waitForTimeout(1000)
    await page.goBack()
    await main(page).getByRole('link', { name: 'Assistant' }).click()
    await expectVisible(main(page).getByRole('heading', { name: 'Assistant', level: 2 }))
    if ((await main(page).innerText()).trim() !== 'Assistant') throw new Error('Assistant page shows more than its title')
    await shot(page, '2-assistant-page')
  })

  await record('5-manifest-fails', 'about:blank', async (page) => {
    await rename(fixture, `${fixture}.off`)
    try {
      await page.goto(all.url)
      await expectVisible(page.getByRole('heading', { name: "Couldn't load the app" }))
      if (await nav(page).count()) throw new Error('Nav shown while the Manifest failed')
      await shot(page, '5-manifest-fails')
    } finally {
      await rename(`${fixture}.off`, fixture)
    }
    await page.waitForTimeout(1000)
    const calls = await serverFnCalls(page, async () => {
      await page.getByRole('button', { name: 'Retry' }).click()
      await expectVisible(nav(page).getByRole('link', { name: 'Search' }))
    })
    if (calls !== 1) throw new Error(`Retry fetched the Manifest ${calls} times, expected 1`)
    await expectLinks(main(page), ['Search', 'Assistant'])
    await shot(page, '5-after-retry')
  }, {
    // The failed first load: the server function's 500 and the route error it causes.
    expectedErrors: [/ENOENT/, /status of 500/, /Error in route match/],
  })

  await record(
    '6-javascript-disabled',
    all.url,
    async (page) => {
      await expectLinks(nav(page), ['Search', 'Assistant'])
      await expectLinks(main(page), ['Search', 'Assistant'])
      await shot(page, '6-javascript-disabled')
    },
    { javaScriptEnabled: false },
  )
} finally {
  await all.stop()
}

// Step 3: FEATURES=search.
const searchOnly = await devServer(3101, 'search')
try {
  await record('3-search-only', searchOnly.url, async (page) => {
    await expectVisible(nav(page).getByRole('link', { name: 'Search' }))
    await expectLinks(nav(page), ['Search'])
    await expectLinks(main(page), ['Search'])
    await shot(page, '3-search-only')
  })
} finally {
  await searchOnly.stop()
}

// Step 4: FEATURES= (empty).
const none = await devServer(3102, '')
try {
  await record('4-no-features', none.url, async (page) => {
    await expectVisible(main(page).getByText('No features are available'))
    await expectLinks(nav(page), [])
    await shot(page, '4-no-features')
  })
} finally {
  await none.stop()
}

await browser.close()
console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Every step as expected, no console errors')
process.exit(errors.length ? 1 : 0)
