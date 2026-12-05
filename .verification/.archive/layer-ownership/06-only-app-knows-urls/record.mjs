// Records the browser-visible Manual Test Steps 1 and 2 of layer-ownership ticket 06. Run from the repo root, with
// nothing on port 3120:  node .verification/layer-ownership/06-only-app-knows-urls/record.mjs
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const dir = new URL('.', import.meta.url).pathname
const url = 'http://localhost:3120'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3120', '--strictPort', '--bypass-lock'], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
await new Promise((resolve) => server.stdout.on('data', (d) => String(d).includes('ready') && resolve()))
const exited = new Promise((resolve) => server.on('exit', resolve))
const browser = await chromium.launch()
const errors = []
const hydrated = (page) =>
  page.waitForFunction(() => Object.keys(document.querySelector('header') ?? {}).some((k) => k.startsWith('__reactFiber')))

async function record(name, path, see) {
  const context = await browser.newContext({ recordVideo: { dir, size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  await page.goto(`${url}${path}`)
  await hydrated(page)
  await see(page)
  await page.waitForTimeout(800)
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  console.log(`${name}: as expected`)
}
const shot = (page, name) => page.screenshot({ path: `${dir}${name}.png` })

let code
try {
  await record('1-nav-and-cards', '/', async (page) => {
    const nav = page.getByRole('navigation')
    await expect(nav.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/search')
    await expect(nav.getByRole('link', { name: 'Assistant' })).toHaveAttribute('href', '/assistant')
    const main = page.getByRole('main')
    await expect(main.getByRole('link', { name: /Search/ })).toHaveAttribute('href', '/search')
    await expect(main.getByRole('link', { name: /Assistant/ })).toHaveAttribute('href', '/assistant')
    await shot(page, '1-home')
  })
  await record('2-history-address', '/assistant', async (page) => {
    await page.getByRole('textbox', { name: 'Message' }).fill('hello')
    await page.getByRole('textbox', { name: 'Message' }).press('Enter')
    const history = page.getByRole('complementary', { name: 'History' })
    const link = history.getByRole('link', { name: 'hello' })
    await expect(link).toHaveAttribute('href', /^\/assistant\/[0-9a-f-]{36}$/)
    await page.goto(`${url}/assistant`)
    await hydrated(page)
    await history.getByRole('link', { name: 'hello' }).click()
    await expect(page).toHaveURL(/\/assistant\/[0-9a-f-]{36}$/)
    console.log(`2: History opened ${new URL(page.url()).pathname}`)
    await shot(page, '2-opened-from-history')
  })
  console.log(errors.length ? `Page errors:\n${errors.join('\n')}` : 'Every step as expected, no page errors')
  code = errors.length ? 1 : 0
} finally {
  await browser.close()
  server.kill()
  await exited
}
process.exit(code)
