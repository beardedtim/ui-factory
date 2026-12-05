// Records Manual Test Step 9. Run from the repo root, with nothing else on port 6106:
//   node .verification/search-session/03-searching-indicator/storybook.mjs
// It starts Storybook (as `task storybook` does, on its own port), and opens the Search widget's two searching
// stories, checking that "Searching…" shows in place of the earlier results, and in place of the prompt.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const dir = new URL('.', import.meta.url).pathname
const server = spawn('pnpm', ['exec', 'storybook', 'dev', '-p', '6106', '--exact-port', '--ci', '--no-open'], {
  stdio: 'ignore',
  detached: true,
})
// Waits until Storybook answers.
for (let ready = false; !ready; ) {
  ready = await fetch('http://localhost:6106').then((response) => response.ok, () => false)
  if (!ready) await new Promise((resolve) => setTimeout(resolve, 1000))
}

const browser = await chromium.launch()
try {
  const context = await browser.newContext({
    recordVideo: { dir, size: { width: 1280, height: 720 } },
    viewport: { width: 1280, height: 720 },
  })
  const page = await context.newPage()
  const story = page.frameLocator('#storybook-preview-iframe')
  const status = story.getByRole('status')

  // Each searching story's play function ends while its search is still running.
  await page.goto('http://localhost:6106/?path=/story/widgets-documentsearch--says-it-is-searching-in-place-of-earlier-results')
  const sidebar = page.locator('#storybook-explorer-tree')
  await sidebar.getByText('Says It Is Searching In Place Of Earlier Results', { exact: true }).waitFor({ timeout: 60000 })
  await sidebar.getByText('Says It Is Searching In Place Of The Prompt', { exact: true }).waitFor()
  await status.getByText('Searching…').waitFor({ timeout: 30000 })
  if (await story.getByRole('listitem').count()) throw new Error('Expected no results while searching')
  await page.screenshot({ path: `${dir}9a-storybook-in-place-of-earlier-results.png` })

  await sidebar.getByText('Says It Is Searching In Place Of The Prompt', { exact: true }).click()
  await status.getByText('Searching…').waitFor({ timeout: 30000 })
  if (await story.getByText('Search the documents').count()) throw new Error('Expected no prompt while searching')
  await page.screenshot({ path: `${dir}9b-storybook-in-place-of-prompt.png` })
  await page.waitForTimeout(1000)

  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}9-storybook.webm`)
  await video.delete()
  console.log('9-storybook: as expected')
} finally {
  await browser.close()
  process.kill(-server.pid)
}
