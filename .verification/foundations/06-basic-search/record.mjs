// Records the browser-visible Manual Test Steps (1-5). Run from the repo root, with nothing else on port 3100:
//   node .verification/foundations/06-basic-search/record.mjs
// It starts its own dev server (the same `vite dev` that `task dev` runs).
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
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
async function record(name, path, see, contextOptions = {}) {
  const context = await browser.newContext({
    recordVideo: { dir, size: { width: 1280, height: 720 } },
    viewport: { width: 1280, height: 720 },
    ...contextOptions,
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`))
  page.on('console', (message) => message.type() === 'error' && errors.push(`${name}: ${message.text()}`))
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

async function expectEachResultShowsTitleTypeAndSnippet(page) {
  const first = results(page).first()
  const text = await first.innerText()
  for (const part of ['Annual Leave Policy', 'Policy', 'How many days off you get each year and how to book them.']) {
    if (!text.includes(part)) throw new Error(`First result is missing "${part}": ${text}`)
  }
}

function expectPath(page, expected) {
  const { pathname, search } = new URL(page.url())
  if (pathname + search !== expected) throw new Error(`Expected address ${expected}, got ${pathname + search}`)
}

try {
  // Steps 1-4: type, change case, check the address bar, reload.
  await record('1-4-search-as-you-type', '/search', async (page) => {
    await hydrated(page)
    await box(page).pressSequentially('policy', { delay: 80 })
    await expectTitles(page, policyTitles)
    await expectEachResultShowsTitleTypeAndSnippet(page)
    await shot(page, '1-policy-results')

    await box(page).fill('')
    await box(page).pressSequentially('POLICY', { delay: 80 })
    await page.waitForURL(/q=POLICY/)
    await expectTitles(page, policyTitles)
    await shot(page, '2-POLICY-results')

    await box(page).fill('')
    await box(page).pressSequentially('policy', { delay: 80 })
    await page.waitForURL(/q=policy/)
    expectPath(page, '/search?q=policy')
    await shot(page, '3-address-bar')

    await page.reload()
    await hydrated(page)
    if ((await box(page).inputValue()) !== 'policy') throw new Error('The box lost the query on reload')
    await expectTitles(page, policyTitles)
    await shot(page, '4-after-reload')
  })

  // Typing quickly: only the whole word is searched, so only one server-function call is made.
  await record('typing-quickly', '/search', async (page) => {
    await hydrated(page)
    const calls = []
    page.on('request', (request) => request.url().includes('/_serverFn/') && calls.push(request.url()))
    await box(page).pressSequentially('report', { delay: 30 })
    await page.waitForURL(/q=report/)
    await expectTitles(page, reportTitles)
    await page.waitForTimeout(500)
    if (calls.length !== 1) throw new Error(`Typing quickly searched ${calls.length} times, expected 1`)
    await shot(page, 'typing-quickly')
  })

  // Step 5: a shared link renders its results on the server.
  await record(
    '5-javascript-disabled',
    '/search?q=report',
    async (page) => {
      if ((await box(page).inputValue()) !== 'report') throw new Error('The box does not show the query')
      await expectTitles(page, reportTitles)
      await shot(page, '5-javascript-disabled')
    },
    { javaScriptEnabled: false },
  )
} finally {
  server.kill()
  await exited
}

await browser.close()
console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Every step as expected, no console errors')
process.exit(errors.length ? 1 : 0)
