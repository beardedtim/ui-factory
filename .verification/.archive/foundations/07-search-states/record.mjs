// Records the browser-visible Manual Test Steps (1-5). Run from the repo root, with nothing else on port 3100:
//   node .verification/foundations/07-search-states/record.mjs
// It starts its own dev server (the same `vite dev` that `task dev` runs), and creates and deletes the fail flag
// `.search-fails` in the repo root for steps 4-5.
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

// The fixture documents whose title or snippet contains "policy", ignoring case (see 06).
const policyTitles = [
  'Annual Leave Policy',
  'Remote Working Policy',
  'Expenses Policy',
  'Travel Guidelines',
  'Data Protection Policy',
]

// Runs one step in a fresh page, saving <name>.webm; `see` checks what the user sees and takes screenshots.
// `allowedErrors` matches the console errors the step expects (a failing search logs one).
async function record(name, path, see, allowedErrors = /^$/) {
  const context = await browser.newContext({
    recordVideo: { dir, size: { width: 1280, height: 720 } },
    viewport: { width: 1280, height: 720 },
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

const shot = (page, name) => page.screenshot({ path: `${dir}${name}.png` })
const box = (page) => page.getByRole('searchbox', { name: 'Search' })
const results = (page) => page.getByRole('main').getByRole('listitem')

// Hydrated: React owns the server-rendered header, so typing reaches React (see 04's record.mjs).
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

// Waits up to 5s for this exact text, then checks that no results show.
async function expectOnly(page, text) {
  await page.getByRole('main').getByText(text, { exact: true }).waitFor({ timeout: 5000 })
  if (await results(page).count()) throw new Error(`Expected no results with "${text}"`)
}

function expectPath(page, expected) {
  const { pathname, search } = new URL(page.url())
  if (pathname + search !== expected) throw new Error(`Expected address ${expected}, got ${pathname + search}`)
}

try {
  // Steps 1-3: the prompt, no matches, and clearing the box.
  await record('1-3-prompt-no-results-clear', '/search', async (page) => {
    await expectOnly(page, 'Search the documents')
    await shot(page, '1-prompt')

    await hydrated(page)
    await box(page).pressSequentially('zzzz', { delay: 80 })
    await page.waitForURL(/q=zzzz/)
    await expectOnly(page, 'No results for "zzzz"')
    await shot(page, '2-no-results')

    await box(page).fill('')
    await box(page).pressSequentially('policy', { delay: 80 })
    await expectTitles(page, policyTitles)
    await box(page).fill('')
    await page.waitForURL((address) => !address.search)
    expectPath(page, '/search')
    await expectOnly(page, 'Search the documents')
    await shot(page, '3-cleared')
  })

  // Steps 4-5: the search fails, then works again after Retry, without reloading the page.
  await record(
    '4-5-fail-and-retry',
    '/search',
    async (page) => {
      await hydrated(page)
      writeFileSync(failFlag, '')
      await box(page).pressSequentially('policy', { delay: 80 })
      await page.waitForURL(/q=policy/)
      await expectOnly(page, 'Search failed, try again')
      await page.getByRole('button', { name: 'Retry' }).waitFor()
      await shot(page, '4-search-failed')

      rmSync(failFlag)
      await page.waitForTimeout(500)
      const calls = []
      page.on('request', (request) => request.url().includes('/_serverFn/') && calls.push(request.url()))
      await page.getByRole('button', { name: 'Retry' }).click()
      await expectTitles(page, policyTitles)
      expectPath(page, '/search?q=policy')
      if (calls.length !== 1) throw new Error(`Retry searched ${calls.length} times, expected 1`)
      await shot(page, '5-after-retry')
    },
    /500 \(Internal Server Error\)|Search failed/,
  )
} finally {
  rmSync(failFlag, { force: true })
  server.kill()
  await exited
}

await browser.close()
console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Every step as expected, no console errors')
process.exit(errors.length ? 1 : 0)
