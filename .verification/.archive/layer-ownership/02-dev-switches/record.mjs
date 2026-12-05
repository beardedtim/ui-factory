// Records the browser-visible Manual Test Steps of layer-ownership ticket 02 (Dev switches). Run from the repo root,
// with nothing on ports 3110-3112:  node .verification/layer-ownership/02-dev-switches/record.mjs
// Each server reads its own switches file through DEV_SWITCHES_FILE: this script never writes config/dev.yaml.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const dir = new URL('.', import.meta.url).pathname
const scratch = mkdtempSync(join(tmpdir(), 'dev-switches-'))
const ownFile = join(scratch, 'switches.yaml')
const committed = readFileSync('config/dev.yaml', 'utf8')
// Sets one switch in the recording's own copy of config/dev.yaml, keeping its comments.
const setSwitch = (name, on) => {
  const text = readFileSync(ownFile, 'utf8').replace(new RegExp(`^${name.replace('.', '\\.')}: \\w+$`, 'm'), `${name}: ${on}`)
  writeFileSync(ownFile, text)
}
writeFileSync(ownFile, committed)

function startServer(port, env) {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', port, '--strictPort', '--bypass-lock'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, ...env },
  })
  const ready = new Promise((resolve) => server.stdout.on('data', (d) => String(d).includes('ready') && resolve()))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  return { url: `http://localhost:${port}`, ready, stop: async () => (server.kill(), await exited) }
}
const own = startServer('3110', { DEV_SWITCHES_FILE: ownFile })
const byDefault = startServer('3111', { DEV_SWITCHES_FILE: '' })
const missing = startServer('3112', { DEV_SWITCHES_FILE: join(scratch, 'none.yaml') })
await Promise.all([own.ready, byDefault.ready, missing.ready])

const browser = await chromium.launch()
const errors = []
async function record(name, server, path, see) {
  const context = await browser.newContext({ recordVideo: { dir, size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  await page.goto(`${server.url}${path}`)
  await page.waitForFunction(() => Object.keys(document.querySelector('header') ?? {}).some((k) => k.startsWith('__reactFiber')))
  await see(page)
  await page.waitForTimeout(800)
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  console.log(`${name}: as expected`)
}
const shot = (page, name) => page.screenshot({ path: `${dir}${name}.png`, caret: 'initial' })
const main = (page) => page.getByRole('main')
const search = async (page, q) => {
  await page.getByRole('searchbox', { name: 'Search' }).fill(q)
  await page.getByRole('searchbox', { name: 'Search' }).press('Enter')
}
const ask = async (page, q) => {
  await page.getByRole('textbox', { name: 'Message' }).fill(q)
  await page.getByRole('textbox', { name: 'Message' }).press('Enter')
}
const chat = (page) => page.getByRole('region', { name: 'Chat' })
const messages = (page) => page.getByRole('list', { name: 'Messages' }).locator('> li')
const slowly = { timeout: 20000 }

let code
try {
  await record('2-search-fails', own, '/search', async (page) => {
    setSwitch('search.fails', true)
    await search(page, 'policy')
    await expect(main(page).getByText('Search failed, try again', { exact: true })).toBeVisible()
    await shot(page, '2a-search-failed')
    setSwitch('search.fails', false)
    await page.getByRole('button', { name: 'Retry' }).click()
    await expect(main(page).getByRole('listitem').first()).toBeVisible()
    await shot(page, '2b-retry-results')
  })
  await record('3-search-slow', own, '/search', async (page) => {
    setSwitch('search.slow', true)
    const start = Date.now()
    await search(page, 'policy')
    await expect(main(page).getByRole('status')).toHaveText('Searching…')
    await shot(page, '3-searching')
    await expect(main(page).getByRole('listitem').first()).toBeVisible(slowly)
    const took = Date.now() - start
    if (took < 1800) throw new Error(`results after ${took} ms, expected about 2 seconds`)
    console.log(`3: results after ${took} ms`)
    setSwitch('search.slow', false)
  })
  await record('4-assistant-fails', own, '/assistant', async (page) => {
    setSwitch('assistant.fails', true)
    await ask(page, 'hello')
    await expect(chat(page).getByText('Something went wrong, try again')).toBeVisible()
    await expect(chat(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await shot(page, '4a-something-went-wrong')
    await page.reload()
    await expect(page.getByText("Couldn't load conversations")).toBeVisible()
    await shot(page, '4b-history-fails')
    setSwitch('assistant.fails', false)
  })
  await record('5-assistant-slow', own, '/assistant', async (page) => {
    setSwitch('assistant.slow', true)
    await ask(page, 'research policy')
    await expect(messages(page).nth(1).getByRole('status', { name: 'Running' })).toBeVisible(slowly)
    await shot(page, '5a-step-running')
    await expect(page.getByRole('button', { name: 'Send' })).toBeVisible({ timeout: 60000 })
    await shot(page, '5b-complete')
    setSwitch('assistant.slow', false)
  })
  await record('6-assistant-drops', own, '/assistant', async (page) => {
    setSwitch('assistant.drops', true)
    await ask(page, 'hello')
    await expect(chat(page).getByText('Response interrupted')).toBeVisible()
    await expect(chat(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await shot(page, '6-interrupted')
    setSwitch('assistant.drops', false)
  })
  writeFileSync('.search-fails', '')
  await record('7-old-flag-does-nothing', own, '/search', async (page) => {
    await search(page, 'policy')
    await expect(main(page).getByRole('listitem').first()).toBeVisible()
    await shot(page, '7-results-despite-search-fails-file')
  })
  setSwitch('search.fails', true)
  await record('8a-own-file-fails', own, '/search', async (page) => {
    await search(page, 'policy')
    await expect(main(page).getByText('Search failed, try again', { exact: true })).toBeVisible()
    await shot(page, '8a-own-file-fails')
  })
  await record('8b-config-dev-yaml-still-off', byDefault, '/search', async (page) => {
    await search(page, 'policy')
    await expect(main(page).getByRole('listitem').first()).toBeVisible()
    await shot(page, '8b-default-file-works')
  })
  await record('9-missing-file-all-off', missing, '/assistant', async (page) => {
    await ask(page, 'hello')
    await expect(messages(page).nth(1)).toContainText('I can search the documents for you', slowly)
    await page.goto(`${missing.url}/search`)
    await page.waitForFunction(() => Object.keys(document.querySelector('header') ?? {}).some((k) => k.startsWith('__reactFiber')))
    await search(page, 'policy')
    await expect(main(page).getByRole('listitem').first()).toBeVisible()
    await shot(page, '9-missing-file-search-works')
  })
  if (readFileSync('config/dev.yaml', 'utf8') !== committed) throw new Error('config/dev.yaml changed')
  console.log(errors.length ? `Page errors:\n${errors.join('\n')}` : 'Every step as expected, no page errors; config/dev.yaml untouched')
  code = errors.length ? 1 : 0
} finally {
  const { rmSync } = await import('node:fs')
  rmSync('.search-fails', { force: true })
  await browser.close()
  await Promise.all([own.stop(), byDefault.stop(), missing.stop()])
}
process.exit(code)
