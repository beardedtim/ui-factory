// Records Manual Test Step 13. Run from the repo root, with nothing else on port 6106:
//   node .verification/search-session/02-search-session/storybook.mjs
// It starts Storybook (as `task storybook` does, on its own port), checks the Search widget's stories are listed, then types "report"
// in the results story and checks that its own "report" results replace the "policy" ones.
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
  await page.goto('http://localhost:6106/?path=/story/widgets-documentsearch--shows-the-results-for-the-query')

  const sidebar = page.locator('#storybook-explorer-tree')
  for (const story of [
    'Asks For A Query When There Is None',
    'Shows The Results For The Query',
    'Says When Nothing Matches',
    'Says When The Search Failed And Offers Retry',
  ]) {
    await sidebar.getByText(story, { exact: true }).waitFor({ timeout: 60000 })
  }

  const story = page.frameLocator('#storybook-preview-iframe')
  // Let the story's own play function finish (it ends on the "report" results), then search again by hand.
  await story.getByText('Sales Report').waitFor({ timeout: 30000 })
  const box = story.getByRole('searchbox', { name: 'Search' })
  await box.fill('')
  await box.pressSequentially('policy', { delay: 80 })
  await story.getByText('Leave Policy').waitFor()
  await page.screenshot({ path: `${dir}13-storybook-policy.png` })
  await box.fill('')
  await box.pressSequentially('report', { delay: 80 })
  await story.getByText('Sales Report').waitFor()
  await story.getByText('Leave Policy').waitFor({ state: 'detached' })
  await page.screenshot({ path: `${dir}13-storybook-report.png` })
  await page.waitForTimeout(1000)

  const video = page.video()
  await context.close()
  await video.saveAs(`${dir}13-storybook.webm`)
  await video.delete()
  console.log('13-storybook: as expected')
} finally {
  await browser.close()
  process.kill(-server.pid)
}
