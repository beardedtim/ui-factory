// Records a Manual Test Step of fast-e2e ticket 02: starts the server from the last build (`vite preview`), asks a
// Question at /assistant, and saves a video and a screenshot of the Reply. Any env var given passes to the server.
// With RECORD_DEV=1 it starts `vite dev` (as `task dev` does) instead of the build.
// Run from the repo root, after `task build:e2e` or `task build:production`, with nothing on the port:
//   node .verification/fast-e2e/02-env-files-per-build-mode/record.mjs <name> <port> <question> <text the Reply shows>
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const [name, port, question, expected] = process.argv.slice(2)
const dir = new URL('.', import.meta.url).pathname
const url = `http://localhost:${port}`

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', process.env.RECORD_DEV ? 'dev' : 'preview', '--port', port, '--strictPort'], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
const exited = new Promise((resolve) => server.on('exit', resolve))
await new Promise((resolve) => server.stdout.on('data', (d) => String(d).includes(url) && resolve()))

const browser = await chromium.launch()
const context = await browser.newContext({ recordVideo: { dir, size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } })
const page = await context.newPage()
let code = 1
try {
  await page.goto(`${url}/assistant`)
  await page.waitForFunction(() => Object.keys(document.querySelector('header') ?? {}).some((k) => k.startsWith('__reactFiber')))
  const box = page.getByRole('textbox', { name: 'Message' })
  await box.fill(question)
  await box.press('Enter')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden({ timeout: 120000 })
  const reply = page.getByRole('list', { name: 'Messages' }).locator('> li').nth(1)
  await expect(reply).toContainText(expected)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${dir}${name}.png` })
  console.log(`${name}: the Reply reads: ${(await reply.innerText()).slice(0, 300)}`)
  code = 0
} finally {
  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}${name}.webm`)
  await video.delete()
  await browser.close()
  server.kill()
  await exited
  process.exit(code)
}
