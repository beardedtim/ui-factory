// Records the browser-visible Manual Test Steps 1-3 of fast-e2e ticket 03: the app started as `task dev` starts it
// (`vite dev`), once per Dev switch given by its env var, and once with none.
// Run from the repo root, with nothing on ports 3160-3166:
//   node .verification/fast-e2e/03-dev-switches-from-config/record.mjs
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const dir = new URL('.', import.meta.url).pathname

function startDev(port, env) {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', port, '--strictPort', '--bypass-lock'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, ...env },
  })
  const ready = new Promise((resolve) => server.stdout.on('data', (d) => String(d).includes('ready') && resolve()))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  return { url: `http://localhost:${port}`, ready, stop: async () => (server.kill(), await exited) }
}

const browser = await chromium.launch()
const shot = (page, name) => page.screenshot({ path: `${dir}${name}.png` })
const hydrated = (page) =>
  page.waitForFunction(() => Object.keys(document.querySelector('header') ?? {}).some((k) => k.startsWith('__reactFiber')))

async function record(name, port, env, path, see) {
  const server = startDev(port, env)
  await server.ready
  const context = await browser.newContext({ recordVideo: { dir, size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  try {
    await page.goto(`${server.url}${path}`)
    await hydrated(page)
    await see(page)
    await page.waitForTimeout(800)
    console.log(`${name}: as expected`)
  } finally {
    const video = page.video()
    await context.close()
    await video.saveAs(`${dir}${name}.webm`)
    await video.delete()
    await server.stop()
  }
}

const searchBox = (page) => page.getByRole('searchbox', { name: 'Search' })
const main = (page) => page.getByRole('main')
const messageBox = (page) => page.getByRole('textbox', { name: 'Message' })
const chat = (page) => page.getByRole('region', { name: 'Chat' })
const ask = async (page, q) => {
  await messageBox(page).fill(q)
  await messageBox(page).press('Enter')
}

try {
  await record('1-search-slow', '3160', { SEARCH_SLOW: '1' }, '/search', async (page) => {
    await searchBox(page).fill('policy')
    const started = Date.now()
    await expect(main(page).getByText('Searching…')).toBeVisible()
    await shot(page, '1a-searching')
    await expect(main(page).getByRole('listitem').first()).toBeVisible({ timeout: 10000 })
    console.log(`  searching indicator, then results after ${((Date.now() - started) / 1000).toFixed(1)}s`)
    await shot(page, '1b-results')
  })
  await record('2a-search-fails', '3161', { SEARCH_FAILS: '1' }, '/search', async (page) => {
    await searchBox(page).fill('policy')
    await expect(main(page).getByText('Search failed, try again')).toBeVisible()
    await expect(main(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await shot(page, '2a-search-failed')
  })
  await record('2b-assistant-fails', '3162', { ASSISTANT_FAILS: '1' }, '/assistant', async (page) => {
    await ask(page, 'hello')
    await expect(chat(page).getByText('Something went wrong, try again')).toBeVisible()
    await expect(chat(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await shot(page, '2b-something-went-wrong')
  })
  await record('2c-assistant-slow', '3163', { ASSISTANT_SLOW: '1' }, '/assistant', async (page) => {
    await ask(page, 'research policy')
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
    await page.waitForTimeout(1200)
    await shot(page, '2c-streaming-with-step')
    await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden({ timeout: 30000 })
    await shot(page, '2c-complete')
  })
  await record('2d-assistant-drops', '3164', { ASSISTANT_DROPS: '1' }, '/assistant', async (page) => {
    await ask(page, 'hello')
    await expect(chat(page).getByText('Response interrupted')).toBeVisible()
    await shot(page, '2d-interrupted')
  })
  await record('3-no-switch', '3165', {}, '/search', async (page) => {
    await searchBox(page).fill('policy')
    const started = Date.now()
    await expect(main(page).getByRole('listitem').first()).toBeVisible()
    console.log(`  results after ${((Date.now() - started) / 1000).toFixed(1)}s, no failure`)
    await page.goto(page.url().replace(/\/search.*/, '/assistant'))
    await hydrated(page)
    await ask(page, 'hello')
    await expect(chat(page).getByText('I can search the documents for you.')).toBeVisible()
    await shot(page, '3-no-switch-reply')
  })
} finally {
  await browser.close()
}
