// Records Manual Test Step 5 of fast-e2e ticket 06: each moved state's story in Storybook (`pnpm storybook --port 6106`).
// Run from the repo root: node <this file> <output dir> <story id>...
import { chromium } from 'playwright'
const [dir, ...ids] = process.argv.slice(2)
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } })
const page = await context.newPage()
for (const id of ids) {
  await page.goto(`http://localhost:6106/?path=/story/${id}`)
  await page.frameLocator('#storybook-preview-iframe').locator('#storybook-root > *').first().waitFor()
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${dir}/5-${id.split('--')[1]}.png` })
  console.log('shot', id)
}
const video = page.video()
await context.close(); await video.saveAs(`${dir}/5-storybook-moved-states.webm`); await video.delete(); await browser.close()
