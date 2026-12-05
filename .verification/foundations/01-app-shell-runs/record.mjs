// Records the app shell running. Start `task dev` first, then run from the repo root:
//   node .verification/foundations/01-app-shell-runs/record.mjs
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
const browser = await chromium.launch()
const context = await browser.newContext({ recordVideo: { dir, size: { width: 1280, height: 720 } } })
const page = await context.newPage()
const errors = []
page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
page.on('pageerror', (error) => errors.push(error.message))

await page.goto('http://localhost:3000/')
await page.getByRole('heading', { name: 'UI Factory' }).waitFor()
await page.waitForTimeout(1500)
await page.screenshot({ path: `${dir}home.png` })

const video = page.video()
await context.close()
await video.saveAs(`${dir}home.webm`)
await video.delete()
await browser.close()

console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'Header shown, no console errors')
process.exit(errors.length ? 1 : 0)
