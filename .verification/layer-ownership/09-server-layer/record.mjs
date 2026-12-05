// Records the browser-visible Manual Test Steps 4 and 5 of layer-ownership ticket 09: the app's own Assistant API, now
// in the server Layer, answers as before (scripted Replies, rename and delete, forgotten on restart) and with Ollama.
// Run from the repo root, with nothing on ports 3140-3141, Ollama running with ministral-3:14b pulled:
//   node .verification/layer-ownership/09-server-layer/record.mjs
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const dir = new URL('.', import.meta.url).pathname
function startServer(port, env = {}) {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', port, '--strictPort', '--bypass-lock'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, ...env },
  })
  const ready = new Promise((resolve) => server.stdout.on('data', (d) => String(d).includes('ready') && resolve()))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  return { url: `http://localhost:${port}`, ready, stop: async () => (server.kill(), await exited) }
}
const browser = await chromium.launch()
const errors = []
const hydrated = (page) =>
  page.waitForFunction(() => Object.keys(document.querySelector('header') ?? {}).some((k) => k.startsWith('__reactFiber')))
async function record(name, server, see) {
  const context = await browser.newContext({ recordVideo: { dir, size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`))
  await page.goto(`${server.url}/assistant`)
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
const history = (page) => page.getByRole('complementary', { name: 'History' })
const workspace = (page) => page.getByRole('region', { name: 'Workspace' })
const reply = (page, n) => page.getByRole('list', { name: 'Messages' }).locator('> li').nth(n)
const box = (page) => page.getByRole('textbox', { name: 'Message' })
const ask = async (page, q, timeout = 30000) => {
  await box(page).fill(q)
  await box(page).press('Enter')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden({ timeout })
}
const fresh = (page) => history(page).getByRole('link', { name: 'New conversation' }).click()
const entry = (page, title) => history(page).getByRole('listitem').filter({ has: page.getByRole('link', { name: title }) })

let scripted = startServer('3140')
await scripted.ready
let code = 1
try {
  await record('4a-scripted-replies', scripted, async (page) => {
    await ask(page, 'search for policy')
    await expect(workspace(page).getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(reply(page, 1)).toContainText('I found 5 documents for "policy"')
    await shot(page, '4a-search-for-policy')
    await fresh(page)
    await ask(page, 'research travel')
    await expect(reply(page, 1).getByRole('group', { name: /^Searched for "travel"/ })).toBeVisible()
    await shot(page, '4b-research-travel')
    await fresh(page)
    await ask(page, 'think first')
    await expect(reply(page, 1).getByText('Thought', { exact: true }).first()).toBeVisible()
    await expect(reply(page, 1)).toContainText('The closest is')
    await shot(page, '4c-think-first')
  })
  await record('4d-rename-delete-restart', scripted, async (page) => {
    await expect(history(page).getByRole('link', { name: 'think first' })).toBeVisible()
    await entry(page, 'search for policy').getByRole('button', { name: /^Rename / }).click()
    await history(page).getByRole('textbox', { name: 'Conversation title' }).fill('Policy review')
    await history(page).getByRole('textbox', { name: 'Conversation title' }).press('Enter')
    await expect(history(page).getByRole('link', { name: 'Policy review' })).toBeVisible()
    await entry(page, 'research travel').getByRole('button', { name: /^Delete / }).click()
    await page.getByRole('alertdialog', { name: 'Delete this conversation?' }).getByRole('button', { name: 'Delete' }).click()
    await expect(history(page).getByRole('link', { name: 'research travel' })).toHaveCount(0)
    await shot(page, '4d-renamed-and-deleted')
    await scripted.stop()
    scripted = startServer('3140')
    await scripted.ready
    await page.reload()
    await hydrated(page)
    await expect(history(page).getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Delete / }) })).toHaveCount(0)
    await shot(page, '4e-after-restart-history-empty')
  })
  await scripted.stop()
  const ollama = startServer('3141', { ASSISTANT_ENGINE: 'ollama' })
  await ollama.ready
  await record('5-ollama-looks-up', ollama, async (page) => {
    await ask(page, 'what does our travel policy say?', 240000)
    await expect(reply(page, 1).getByRole('group', { name: /^Searched for "/ }).first()).toBeVisible()
    const text = (await reply(page, 1).innerText()).replace(/\s+/g, ' ').slice(0, 300)
    console.log(`5: the model's Reply begins: ${text}`)
    await shot(page, '5-ollama-reply-with-lookup')
  })
  await ollama.stop()
  console.log(errors.length ? `Errors:\n${errors.join('\n')}` : 'Every step as expected, no page or console errors')
  code = errors.length ? 1 : 0
} finally {
  await browser.close()
}
process.exit(code)
