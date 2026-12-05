// Records the browser-visible Manual Test Steps (1-4). Run from the repo root, with nothing else on ports 3100-3101:
//   node .verification/foundations/05-switched-off-features-redirect-home/record.mjs
// It starts its own dev servers (the same `vite dev` that `task dev` runs), one per FEATURES setting.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
const browser = await chromium.launch()
const errors = []

async function devServer(port, features) {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', String(port), '--strictPort'], {
    env: { ...process.env, FEATURES: features },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  return { url: `http://localhost:${port}`, stop: () => server.kill() && exited }
}

// Opens `url` in a fresh page, saving <name>.webm and <name>.png; `see` checks what the user sees.
async function record(name, url, see, contextOptions = {}) {
  const context = await browser.newContext({
    recordVideo: { dir, size: { width: 1280, height: 720 } },
    viewport: { width: 1280, height: 720 },
    ...contextOptions,
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`))
  page.on('console', (message) => message.type() === 'error' && errors.push(`${name}: ${message.text()}`))
  await page.goto(url)
  await see(page)
  await page.screenshot({ path: `${dir}${name}.png` })
  await page.waitForTimeout(1000)
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  console.log(`${name}: as expected`)
}

const main = (page) => page.getByRole('main')

function expectPath(page, path) {
  const actual = new URL(page.url()).pathname + new URL(page.url()).search
  if (actual !== path) throw new Error(`Expected address ${path}, got ${actual}`)
}

// The home page: exactly these cards, and nothing else in the page (no toast, no message).
async function expectHomeWith(page, cards) {
  await main(page).getByRole('link', { name: cards[0] }).waitFor({ state: 'visible', timeout: 5000 })
  expectPath(page, '/')
  const text = (await main(page).innerText()).trim()
  if (text !== cards.join('\n')) throw new Error(`Expected home with only ${cards}, got ${JSON.stringify(text)}`)
  const messages = await page.locator('[role=alert], [role=status], [data-scope=toast]').count()
  if (messages) throw new Error(`Expected no message, found ${messages}`)
}

// Steps 1, 2 and 4: FEATURES=search.
const searchOnly = await devServer(3100, 'search')
try {
  await record('1-assistant-off-goes-home', `${searchOnly.url}/assistant`, (page) => expectHomeWith(page, ['Search']))

  await record('2-search-opens', `${searchOnly.url}/search`, async (page) => {
    await main(page).getByRole('heading', { name: 'Search', level: 2 }).waitFor({ state: 'visible', timeout: 5000 })
    expectPath(page, '/search')
  })

  await record(
    '4-javascript-disabled',
    `${searchOnly.url}/assistant`,
    (page) => expectHomeWith(page, ['Search']),
    { javaScriptEnabled: false },
  )
} finally {
  await searchOnly.stop()
}

// Step 3: FEATURES=assistant.
const assistantOnly = await devServer(3101, 'assistant')
try {
  await record('3-search-off-with-query-goes-home', `${assistantOnly.url}/search?q=policy`, (page) =>
    expectHomeWith(page, ['Assistant']),
  )
} finally {
  await assistantOnly.stop()
}

await browser.close()
console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Every step as expected, no console errors')
process.exit(errors.length ? 1 : 0)
