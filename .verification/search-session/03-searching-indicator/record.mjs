// Records the browser-visible Manual Test Steps (1-8). Run from the repo root, with nothing else on port 3100 and no
// `.search-slow` or `.search-fails` file:
//   node .verification/search-session/03-searching-indicator/record.mjs
// It starts its own dev server (the same `vite dev` that `task dev` runs), and creates and deletes the flags
// `.search-slow` (every search takes 2 seconds) and `.search-fails` (every search fails) in the repo root.
import { spawn } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
const slowFlag = '.search-slow'
const failFlag = '.search-fails'
const browser = await chromium.launch()
const errors = []

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
const exited = new Promise((resolve) => server.on('exit', resolve))
const url = 'http://localhost:3100'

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
async function record(name, see, allowedErrors = /^$/) {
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
  await page.goto(`${url}/search`)
  await hydrated(page)
  await watchForOverlap(page)
  await see(page)
  const overlaps = await page.evaluate(() => window.__overlaps)
  if (overlaps) throw new Error(`${name}: "Searching…" showed together with results ${overlaps} time(s)`)
  await page.waitForTimeout(1000)
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  console.log(`${name}: as expected`)
}

// Counts every DOM change after which "Searching…" and any result are on screen together.
const watchForOverlap = (page) =>
  page.evaluate(() => {
    window.__overlaps = 0
    const main = document.querySelector('main')
    new MutationObserver(() => {
      const searching = main.querySelector('[role=status]')?.textContent === 'Searching…'
      if (searching && main.querySelector('li')) window.__overlaps++
    }).observe(main, { subtree: true, childList: true, characterData: true })
  })

const shot = (page, name) => page.screenshot({ path: `${dir}${name}.png`, caret: 'initial' })
const box = (page) => page.getByRole('searchbox', { name: 'Search' })
const main = (page) => page.getByRole('main')
const results = (page) => main(page).getByRole('listitem')
const status = (page) => main(page).getByRole('status')
const type = (page, text) => box(page).pressSequentially(text, { delay: 60 })
const replace = async (page, text) => {
  await box(page).fill('')
  await type(page, text)
}

const hydrated = (page) =>
  page.waitForFunction(() => Object.keys(document.querySelector('header')).some((key) => key.startsWith('__reactFiber')))

const titlesOf = (page) => results(page).locator('.chakra-card__title').allTextContents()

// Waits up to 5s for the results to be exactly these titles, in this order.
async function expectTitles(page, titles) {
  for (let tries = 0; tries < 50 && JSON.stringify(await titlesOf(page)) !== JSON.stringify(titles); tries++) {
    await page.waitForTimeout(100)
  }
  const shown = await titlesOf(page)
  if (JSON.stringify(shown) !== JSON.stringify(titles)) throw new Error(`Expected results ${titles}, got ${shown}`)
}

// "Searching…" shows, in place of anything else.
async function expectSearching(page) {
  await status(page).getByText('Searching…').waitFor({ timeout: 2000 })
  const shown = await titlesOf(page)
  if (shown.length) throw new Error(`While searching, expected no results, got ${shown}`)
}

async function expectNotSearching(page) {
  const text = await status(page).textContent()
  if (text !== '') throw new Error(`Expected an empty status, got "${text}"`)
}

async function expectGone(page, text) {
  if (await main(page).getByText(text, { exact: true }).count()) throw new Error(`Expected "${text}" to be gone`)
}

// Times how long "Searching…" shows, from now until it goes.
async function searchingFor(page) {
  const start = Date.now()
  await status(page).getByText('Searching…').waitFor({ state: 'detached', timeout: 5000 })
  return Date.now() - start
}

function expectAbout2s(ms, what) {
  if (ms < 1200 || ms > 3500) throw new Error(`${what} took ${ms} ms, expected about 2 s`)
}

try {
  writeFileSync(slowFlag, '')

  // Steps 1-3: searching in place of the prompt, then in place of earlier results; an earlier Query shows at once.
  await record('1-3-prompt-then-earlier-results', async (page) => {
    await main(page).getByText('Search the documents', { exact: true }).waitFor()
    await expectNotSearching(page)
    await shot(page, '1-prompt')

    await type(page, 'policy')
    await expectSearching(page)
    await expectGone(page, 'Search the documents')
    await shot(page, '2-searching-in-place-of-prompt')
    expectAbout2s(await searchingFor(page), 'Step 2 searching')
    await expectTitles(page, policyTitles)

    await replace(page, 'report')
    await expectSearching(page)
    await shot(page, '3a-searching-in-place-of-policy-results')
    expectAbout2s(await searchingFor(page), 'Step 3 searching')
    await expectTitles(page, reportTitles)

    await replace(page, 'policy')
    await page.waitForURL(/q=policy/)
    await expectTitles(page, policyTitles)
    await expectNotSearching(page)
    await page.waitForTimeout(2500)
    await expectNotSearching(page)
    await shot(page, '3b-earlier-query-at-once')
  })

  // Steps 4-5: searching in place of no results, and clearing the box while a search runs.
  await record('4-5-no-results-then-clear', async (page) => {
    await type(page, 'zzzz')
    await main(page).getByText('No results for "zzzz"', { exact: true }).waitFor({ timeout: 5000 })
    await replace(page, 'policy')
    await expectSearching(page)
    await expectGone(page, 'No results for "zzzz"')
    await shot(page, '4-searching-in-place-of-no-results')
    await expectTitles(page, policyTitles)

    await replace(page, 'report')
    await expectSearching(page)
    await box(page).fill('')
    await main(page).getByText('Search the documents', { exact: true }).waitFor()
    await expectNotSearching(page)
    await page.waitForTimeout(2500)
    await expectNotSearching(page)
    if ((await titlesOf(page)).length) throw new Error('Expected no results after clearing')
    await shot(page, '5-cleared-while-searching')
  })

  // Step 6: a slow failure, then Retry, starting from earlier "report" results; then the same for a Query whose
  // cached results are behind the failure.
  await record(
    '6-fail-then-retry',
    async (page) => {
      await type(page, 'report')
      await expectTitles(page, reportTitles)
      writeFileSync(failFlag, '')
      await replace(page, 'policy')
      await expectSearching(page)
      expectAbout2s(await searchingFor(page), 'Step 6 failing search')
      await main(page).getByText('Search failed, try again', { exact: true }).waitFor()
      await shot(page, '6a-failed')

      rmSync(failFlag)
      await page.getByRole('button', { name: 'Retry' }).click()
      await expectSearching(page)
      await expectGone(page, 'Search failed, try again')
      await shot(page, '6b-searching-in-place-of-failure')
      await expectTitles(page, policyTitles)

      // "report" is cached; its background refresh fails, then Retry searches in place of the failure.
      writeFileSync(failFlag, '')
      await replace(page, 'report')
      await main(page).getByText('Search failed, try again', { exact: true }).waitFor({ timeout: 5000 })
      rmSync(failFlag)
      await page.getByRole('button', { name: 'Retry' }).click()
      await expectSearching(page)
      await expectGone(page, 'Search failed, try again')
      await expectTitles(page, reportTitles)
    },
    /500 \(Internal Server Error\)|Search failed/,
  )

  // Step 7: "Searching…" is a status in the accessibility tree, the same element before and during a search.
  await record('7-accessibility', async (page) => {
    const before = await status(page).elementHandle()
    await type(page, 'policy')
    await expectSearching(page)
    const snapshot = await main(page).ariaSnapshot()
    if (!snapshot.includes('status: Searching…')) throw new Error(`No "Searching…" status in:\n${snapshot}`)
    if (!(await before.evaluate((node) => node.isConnected && node.textContent === 'Searching…')))
      throw new Error('Expected the status that was already on the page to say "Searching…"')
    console.log(`7: accessibility tree while searching:\n${snapshot.split('\n').slice(0, 4).join('\n')}`)
    await expectTitles(page, policyTitles)
  })

  // Step 8: without the flag, searches are fast again, with no restart.
  rmSync(slowFlag)
  await record('8-fast-again', async (page) => {
    const start = Date.now()
    await type(page, 'policy')
    await expectTitles(page, policyTitles)
    const ms = Date.now() - start
    if (ms > 1500) throw new Error(`Fast search took ${ms} ms`)
    await expectNotSearching(page)
    await shot(page, '8-fast-again')
  })
} finally {
  rmSync(slowFlag, { force: true })
  rmSync(failFlag, { force: true })
  server.kill()
  await exited
}

await browser.close()
console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Every step as expected, no console errors')
process.exit(errors.length ? 1 : 0)
