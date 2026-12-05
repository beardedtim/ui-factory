// Records the browser-visible Manual Test Steps (2, 4, 5). Run from the repo root, with nothing else on port 3100:
//   node .verification/foundations/08-unknown-urls-show-not-found/record.mjs
// It starts its own dev server (the same `vite dev` that `task dev` runs) and fails if it logs the
// TanStack Router `notFoundComponent` warning.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
const errors = []
let serverLog = ''

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
  env: { ...process.env, FEATURES: 'search,assistant' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
server.stderr.on('data', (data) => (serverLog += data))
await new Promise((resolve) => server.stdout.on('data', (data) => (serverLog += data) && String(data).includes('ready') && resolve()))
const url = 'http://localhost:3100'
const browser = await chromium.launch()

// Opens `path` in a fresh page, runs `act`, saving <name>.webm and <name>.png.
async function record(name, path, act) {
  const context = await browser.newContext({
    recordVideo: { dir, size: { width: 1280, height: 720 } },
    viewport: { width: 1280, height: 720 },
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`))
  const response = await page.goto(`${url}${path}`)
  await act(page, response)
  await page.screenshot({ path: `${dir}${name}.png` })
  await page.waitForTimeout(1000)
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  console.log(`${name}: as expected`)
}

const main = (page) => page.getByRole('main')
async function expectNotFound(page) {
  await main(page).getByRole('heading', { name: 'Page not found' }).waitFor({ state: 'visible', timeout: 5000 })
  if (!(await main(page).innerText()).includes("There's nothing at this address.")) throw new Error('Missing line')
  if ((await page.getByRole('navigation').getByRole('link').allInnerTexts()).join() !== 'Search,Assistant')
    throw new Error('Expected the nav with Search and Assistant')
}

try {
  await record('2-unknown-address', '/no-such-page', async (page, response) => {
    if (response.status() !== 404) throw new Error(`Expected 404, got ${response.status()}`)
    await expectNotFound(page)
  })
  await record('4-unknown-under-feature', '/search/anything', expectNotFound)
  await record('5-go-home', '/no-such-page', async (page) => {
    await main(page).getByRole('link', { name: 'Go home' }).click()
    await main(page).getByRole('link', { name: 'Search' }).waitFor({ state: 'visible', timeout: 5000 })
    if (new URL(page.url()).pathname !== '/') throw new Error(`Expected /, got ${page.url()}`)
  })
  const favicon = await fetch(`${url}/favicon.ico`)
  if (favicon.status !== 200) throw new Error(`Expected favicon 200, got ${favicon.status}`)
  console.log('1-favicon: as expected')
} finally {
  await browser.close()
  server.kill()
}
if (serverLog.includes('notFoundComponent')) errors.push('dev server logged the notFoundComponent warning')
console.log(errors.length ? `Errors:\n${errors.join('\n')}` : 'Every step as expected, no warning, no page errors')
process.exit(errors.length ? 1 : 0)
