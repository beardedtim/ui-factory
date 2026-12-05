// Shared by the assistant epic's record.mjs scripts. Starts a dev server (the `vite dev` that `task dev` runs) on
// port 3100, records each step to <name>.webm in the calling folder, and fails on any page or console error.
import { spawn } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

export { expect }
export const url = 'http://localhost:3100'
export const flags = ['.assistant-fails', '.assistant-slow', '.assistant-drops', '.search-fails', '.search-slow']
export const setFlag = (name) => writeFileSync(name, '')
export const clearFlag = (name) => rmSync(name, { force: true })

export async function startServer() {
  flags.forEach(clearFlag)
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  return { stop: async () => (server.kill(), await exited) }
}

export function recorder(dir) {
  const errors = []
  const browserPromise = chromium.launch()
  // Runs one step in a fresh page (or the given context), saving <name>.webm.
  async function record(name, see, { allowedErrors = /^$/, path = '/assistant', before } = {}) {
    const browser = await browserPromise
    const context = await browser.newContext({
      recordVideo: { dir, size: { width: 1280, height: 720 } },
      viewport: { width: 1280, height: 720 },
    })
    const page = await context.newPage()
    page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`))
    page.on(
      'console',
      (m) => m.type() === 'error' && !allowedErrors.test(m.text()) && errors.push(`${name}: ${m.text()}`),
    )
    before?.()
    await open(page, path)
    await see(page, context)
    await page.waitForTimeout(800)
    const video = page.video()
    await context.close()
    await video.saveAs(`${dir}${name}.webm`)
    await video.delete()
    console.log(`${name}: as expected`)
  }
  async function finish() {
    await (await browserPromise).close()
    console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Every step as expected, no console errors')
    return errors.length ? 1 : 0
  }
  return { record, finish, shot: (page, name) => page.screenshot({ path: `${dir}${name}.png`, caret: 'initial' }) }
}

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
export async function open(page, path = '/assistant') {
  await page.goto(`${url}${path}`)
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

export const history = (page) => page.getByRole('complementary', { name: 'History' })
export const chat = (page) => page.getByRole('region', { name: 'Chat' })
export const workspace = (page) => page.getByRole('region', { name: 'Workspace' })
export const workspaceToggle = (page) => page.getByRole('button', { name: 'Workspace' })
export const box = (page) => page.getByRole('textbox', { name: 'Message' })
export const send = (page) => page.getByRole('button', { name: 'Send' })
// Only the chat's own items: since ticket 08 a reply can hold lists of its own.
export const messages = (page) => page.getByRole('list', { name: 'Messages' }).locator('> li')
export async function ask(page, question) {
  await box(page).fill(question)
  await box(page).press('Enter')
}
export const defaultReply = 'I can search the documents for you. Try "search for policy".'
