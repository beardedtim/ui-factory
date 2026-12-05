// Records the browser-visible Manual Test Steps (2-12). Run from the repo root, with nothing else on port 3100:
//   node .verification/search-session/02-search-session/record.mjs
// It starts its own dev server (the same `vite dev` that `task dev` runs), and creates and deletes the fail flag
// `.search-fails` in the repo root for steps 10-12.
import { spawn } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
const failFlag = '.search-fails'
const browser = await chromium.launch()
const errors = []

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
const exited = new Promise((resolve) => server.on('exit', resolve))
const url = 'http://localhost:3100'

// The fixture documents whose title or snippet contains "policy" / "report", ignoring case.
const policyTitles = [
  'Annual Leave Policy',
  'Remote Working Policy',
  'Expenses Policy',
  'Travel Guidelines',
  'Data Protection Policy',
]
const reportTitles = [
  'Annual Report 2025',
  'Quarterly Sales Report',
  'Incident Report: Website Outage',
  'Security Awareness Training',
  'Accessibility Statement',
]

// Runs one step in a fresh page, saving <name>.webm; `see` checks what the user sees and takes screenshots.
// `allowedErrors` matches the console errors the step expects (a failing search logs one).
async function record(name, path, see, { allowedErrors = /^$/, javaScriptEnabled = true } = {}) {
  const context = await browser.newContext({
    recordVideo: { dir, size: { width: 1280, height: 720 } },
    viewport: { width: 1280, height: 720 },
    javaScriptEnabled,
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`))
  page.on(
    'console',
    (message) =>
      message.type() === 'error' && !allowedErrors.test(message.text()) && errors.push(`${name}: ${message.text()}`),
  )
  await page.goto(url + path)
  await see(page)
  await page.waitForTimeout(1000)
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  console.log(`${name}: as expected`)
}

const shot = (page, name) => page.screenshot({ path: `${dir}${name}.png`, caret: 'initial' })
const box = (page) => page.getByRole('searchbox', { name: 'Search' })
const results = (page) => page.getByRole('main').getByRole('listitem')
const type = (page, text) => box(page).pressSequentially(text, { delay: 80 })

// Hydrated: React owns the server-rendered header, so typing reaches React.
const hydrated = (page) =>
  page.waitForFunction(() => Object.keys(document.querySelector('header')).some((key) => key.startsWith('__reactFiber')))

// Waits up to 5s for the results to be exactly these titles, in this order.
async function expectTitles(page, titles) {
  const titlesOf = () => results(page).locator('.chakra-card__title').allTextContents()
  for (let tries = 0; tries < 50 && JSON.stringify(await titlesOf()) !== JSON.stringify(titles); tries++) {
    await page.waitForTimeout(100)
  }
  const shown = await titlesOf()
  if (JSON.stringify(shown) !== JSON.stringify(titles)) throw new Error(`Expected results ${titles}, got ${shown}`)
}

// Waits up to `timeout` ms for this exact text, then checks that no results show.
async function expectOnly(page, text, timeout = 5000) {
  await page.getByRole('main').getByText(text, { exact: true }).waitFor({ timeout })
  if (await results(page).count()) throw new Error(`Expected no results with "${text}"`)
}

function expectPath(page, expected) {
  const { pathname, search } = new URL(page.url())
  if (pathname + search !== expected) throw new Error(`Expected address ${expected}, got ${pathname + search}`)
}

async function expectBox(page, expected) {
  const value = await box(page).inputValue()
  if (value !== expected) throw new Error(`Expected "${expected}" in the box, got "${value}"`)
}

const failedSearch = { allowedErrors: /500 \(Internal Server Error\)|Search failed/ }

try {
  // Steps 2-4: results as you type, ignoring case, the URL, and Back leaving the page.
  await record('2-4-type-case-url-back', '/', async (page) => {
    await page.goto(`${url}/search`)
    await hydrated(page)
    await type(page, 'policy')
    await expectTitles(page, policyTitles)
    const first = results(page).first()
    await first.getByText('Policy', { exact: true }).waitFor()
    await first.getByText('How many days off you get each year and how to book them.').waitFor()
    await shot(page, '2-policy-results')

    await box(page).fill('')
    await type(page, 'POLICY')
    await page.waitForURL(/q=POLICY/)
    await expectTitles(page, policyTitles)
    await shot(page, '3-POLICY-results')

    await box(page).fill('')
    await type(page, 'policy')
    await page.waitForURL(/q=policy/)
    expectPath(page, '/search?q=policy')
    await shot(page, '4-address-bar')
    await page.goBack()
    await page.waitForURL((address) => address.pathname === '/')
    expectPath(page, '/')
  })

  // Step 5: reloading a search.
  await record('5-reload', '/search?q=policy', async (page) => {
    await page.reload()
    await expectBox(page, 'policy')
    await expectTitles(page, policyTitles)
    await shot(page, '5-reloaded')
  })

  // Step 6: a shared link without JavaScript.
  await record(
    '6-no-javascript',
    '/search?q=report',
    async (page) => {
      await expectBox(page, 'report')
      await expectTitles(page, reportTitles)
      await shot(page, '6-no-javascript')
    },
    { javaScriptEnabled: false },
  )

  // Steps 7-9: the prompt, no matches, and clearing the box.
  await record('7-9-prompt-no-results-clear', '/search', async (page) => {
    await expectOnly(page, 'Search the documents')
    await shot(page, '7-prompt')
    await hydrated(page)
    await type(page, 'zzzz')
    await expectOnly(page, 'No results for "zzzz"')
    await shot(page, '8-no-results')
    await box(page).fill('')
    await type(page, 'policy')
    await expectTitles(page, policyTitles)
    await box(page).fill('')
    await page.waitForURL((address) => !address.search)
    expectPath(page, '/search')
    await expectOnly(page, 'Search the documents')
    await shot(page, '9-cleared')
  })

  // Steps 10-12: a failing search shows at once, also on reload, and Retry recovers once the flag is gone.
  await record(
    '10-12-fail-reload-retry',
    '/search',
    async (page) => {
      await hydrated(page)
      writeFileSync(failFlag, '')
      await type(page, 'policy')
      // "Straight away": the pause after typing, then one failed request; no automatic retries.
      await expectOnly(page, 'Search failed, try again', 1500)
      await page.getByRole('button', { name: 'Retry' }).waitFor()
      await shot(page, '10-search-failed')

      await page.reload()
      await expectBox(page, 'policy')
      await expectOnly(page, 'Search failed, try again')
      await page.getByRole('button', { name: 'Retry' }).waitFor()
      await shot(page, '11-reloaded-failure')

      await hydrated(page)
      rmSync(failFlag)
      await page.waitForTimeout(500)
      await expectOnly(page, 'Search failed, try again')
      await page.getByRole('button', { name: 'Retry' }).click()
      await expectTitles(page, policyTitles)
      await shot(page, '12-after-retry')
    },
    failedSearch,
  )
} finally {
  rmSync(failFlag, { force: true })
  server.kill()
  await exited
}

await browser.close()
console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Every step as expected, no console errors')
process.exit(errors.length ? 1 : 0)
