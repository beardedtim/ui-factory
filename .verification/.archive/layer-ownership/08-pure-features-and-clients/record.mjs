// Records the browser-visible Manual Test Step 4 of layer-ownership ticket 08: the app works as before after features
// became pure and the client moved to the clients Layer. Run from the repo root, with nothing on port 3130:
//   node .verification/layer-ownership/08-pure-features-and-clients/record.mjs
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const dir = new URL('.', import.meta.url).pathname
const url = 'http://localhost:3130'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3130', '--strictPort', '--bypass-lock'], {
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
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`))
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
const history = (page) => page.getByRole('complementary', { name: 'History' })
const workspace = (page) => page.getByRole('region', { name: 'Workspace' })
const box = (page) => page.getByRole('textbox', { name: 'Message' })
const ask = async (page, q) => {
  await box(page).fill(q)
  await box(page).press('Enter')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden()
}
const entry = (page, title) => history(page).getByRole('listitem').filter({ has: page.getByRole('link', { name: title }) })

let code
try {
  await record('4a-search', '/search', async (page) => {
    await page.getByRole('searchbox', { name: 'Search' }).fill('policy')
    await page.getByRole('searchbox', { name: 'Search' }).press('Enter')
    await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible()
    await shot(page, '4a-search-results')
  })
  await record('4b-ask-and-workspace', '/assistant', async (page) => {
    await ask(page, 'search for report')
    const search = workspace(page).getByRole('searchbox', { name: 'Search' })
    await expect(search).toHaveValue('report')
    await expect(workspace(page).getByRole('listitem').first()).toBeVisible()
    await shot(page, '4b-workspace-opens-report')
    await search.fill('policy')
    await expect(workspace(page).getByText('Leave Policy', { exact: false }).first()).toBeVisible()
    await shot(page, '4c-new-query-in-workspace')
  })
  await record('4d-rename-and-delete', '/assistant', async (page) => {
    await ask(page, 'search for policy')
    await history(page).getByRole('link', { name: 'New conversation' }).click()
    await ask(page, 'hello')
    await entry(page, 'search for policy').getByRole('button', { name: /^Rename / }).click()
    await history(page).getByRole('textbox', { name: 'Conversation title' }).fill('Policy review')
    await history(page).getByRole('textbox', { name: 'Conversation title' }).press('Enter')
    await expect(history(page).getByRole('link', { name: 'Policy review' })).toBeVisible()
    await shot(page, '4d-renamed')
    await entry(page, 'hello').getByRole('button', { name: /^Delete / }).click()
    await page.getByRole('alertdialog', { name: 'Delete this conversation?' }).getByRole('button', { name: 'Delete' }).click()
    await expect(history(page).getByRole('link', { name: 'hello' })).toHaveCount(0)
    await page.reload()
    await hydrated(page)
    await expect(history(page).getByRole('link', { name: 'Policy review' })).toBeVisible()
    await expect(history(page).getByRole('link', { name: 'hello' })).toHaveCount(0)
    await shot(page, '4e-deleted-after-reload')
  })
  console.log(errors.length ? `Errors:\n${errors.join('\n')}` : 'Every step as expected, no page or console errors')
  code = errors.length ? 1 : 0
} finally {
  await browser.close()
  server.kill()
  await exited
}
process.exit(code)
