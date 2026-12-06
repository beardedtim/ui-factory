// Records the Atlas restyle: each screen of MANUAL_TEST_STEPS.md, as a video (<step>.webm) and a still (<step>.png),
// in this folder. Starts its own dev server (the `vite dev` that `task dev` runs) on port 3100. Run from the repo root,
// with nothing else on port 3100:
//   node .verification/restyles/2026-12-06-atlas-dark/record.mjs
import { spawn } from 'node:child_process'
import { expect } from '@playwright/test'
import { chromium } from 'playwright'

const url = 'http://localhost:3100'
const dir = new URL('.', import.meta.url).pathname
const size = { width: 1024, height: 640 }

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
const browser = await chromium.launch()
const errors = []

// Runs one step in a fresh page, saving <name>.webm and <name>.png. `allowedErrors`: console errors the step expects.
async function record(name, path, see, allowedErrors = /^$/) {
  const context = await browser.newContext({ recordVideo: { dir, size }, viewport: size })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`))
  page.on('console', (message) => message.type() === 'error' && !allowedErrors.test(message.text()) && errors.push(`${name}: ${message.text()}`))
  await page.goto(`${url}${path}`)
  // Waits until React owns the server-rendered page, so clicks and typing reach it.
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(800)
  await see(page)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${dir}${name}.png` })
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  console.log(`${name}: as expected`)
}

// The page itself never scrolls: it is exactly the window's height.
const fitsTheWindow = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(size.height)

try {
  await record('1-home', '/', async (page) => {
    await expect(page.getByRole('heading', { name: 'Atlas', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'What do you want to know?' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('link')).toHaveText(['Search', 'Assistant'])
    await expect(page).toHaveTitle('Atlas')
    await fitsTheWindow(page)
    await page.getByRole('main').getByRole('link', { name: 'Search' }).hover()
  })

  await record('2-search', '/search', async (page) => {
    const box = page.getByRole('searchbox', { name: 'Search' })
    await box.click()
    await box.pressSequentially('report', { delay: 120 })
    await expect(page.getByText('5 documents')).toBeVisible()
    await page.getByRole('button', { name: 'Incident Report: Website Outage' }).click()
    const pane = page.getByRole('complementary', { name: 'Document' })
    await expect(pane.getByRole('heading', { name: 'What happened' })).toBeVisible()
    await fitsTheWindow(page)
    // The document scrolls in its own pane, the results stay where they were.
    await pane.hover()
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(600)
    await expect(page.getByRole('heading', { name: 'Search', level: 2 })).toBeInViewport()
  })

  await record('3-search-states', '/search', async (page) => {
    const box = page.getByRole('searchbox', { name: 'Search' })
    await expect(page.getByText('Search the documents', { exact: true })).toBeVisible()
    await box.click()
    await box.pressSequentially('zzzz', { delay: 120 })
    await expect(page.getByText('No results for "zzzz"')).toBeVisible()
  })

  await record('4-assistant', '/assistant', async (page) => {
    await expect(page.getByText('How can I help?')).toBeVisible()
    await fitsTheWindow(page)
    const message = page.getByRole('textbox', { name: 'Message' })
    await message.click()
    await message.pressSequentially('search for policy', { delay: 80 })
    await message.press('Enter')
    const workspace = page.getByRole('region', { name: 'Workspace' })
    await expect(workspace.getByRole('heading', { name: 'Search' })).toBeVisible({ timeout: 15000 })
    await expect(page.getByRole('list', { name: 'Conversations' }).getByRole('link')).toHaveText(['search for policy'])
    await page.waitForTimeout(800)
    await workspace.getByRole('button', { name: 'Annual Leave Policy' }).click()
    await expect(workspace.getByRole('heading', { name: 'Annual Leave Policy' })).toBeVisible()
    await fitsTheWindow(page)
  })

  await record('5-not-found', '/no-such-page', async (page) => {
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await page.getByRole('link', { name: 'Go home' }).hover()
    // The page answers with status 404, as it should, and the browser logs that.
  }, /status of 404/)
} finally {
  await browser.close()
  server.kill()
}
console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Every step as expected, no console errors')
process.exit(errors.length ? 1 : 0)
