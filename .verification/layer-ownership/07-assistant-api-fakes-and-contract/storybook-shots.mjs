// Step 5 of layer-ownership ticket 07: renders every Assistant widget story in a running Storybook, waits for its play
// function, and fails on an error display or page error. Screenshots a few.
// Run `pnpm exec storybook dev -p 6107 --ci --no-open`, then:  node .verification/layer-ownership/07-assistant-api-fakes-and-contract/storybook-shots.mjs
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
const base = 'http://localhost:6107'
const index = await (await fetch(`${base}/index.json`)).json()
const stories = Object.values(index.entries).filter((e) => e.type === 'story' && /^widgets-assistant/.test(e.id))
const shots = new Set([
  'widgets-assistantchat--text-streams-in',
  'widgets-assistantchat--the-stream-drops',
  'widgets-assistantconversation--reopened-conversation-shows-its-timeline',
  'widgets-assistanthistory--newest-first-marking-the-current-one',
  'widgets-assistantworkspace--the-assistant-opens-search',
])
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } })
const problems = []
page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`))
for (const { id } of stories) {
  await page.goto(`${base}/iframe.html?id=${id}&viewMode=story`)
  await page.waitForFunction(() => document.querySelector('#storybook-root')?.childElementCount > 0, null, { timeout: 15000 })
  await page.waitForTimeout(2500)
  const failed = await page.evaluate(() => document.body.classList.contains('sb-show-errordisplay'))
  if (failed) problems.push(`${id}: error display`)
  if (shots.has(id)) await page.screenshot({ path: `${dir}5-${id.replace('widgets-', '')}.png` })
  console.log(`${id}: ${failed ? 'ERROR' : 'renders'}`)
}
await browser.close()
console.log(problems.length ? `Problems:\n${problems.join('\n')}` : `All ${stories.length} Assistant widget stories render, no errors`)
process.exit(problems.length ? 1 : 0)
