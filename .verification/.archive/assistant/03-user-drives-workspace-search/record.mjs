// Records the browser-visible Manual Test Steps 1-6 of assistant ticket 03. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant/03-user-drives-workspace-search/record.mjs
import * as v from '../lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const results = (page) => v.workspace(page).getByRole('listitem')
const query = (page) => v.workspace(page).getByRole('searchbox', { name: 'Search' })
const status = (page) => v.workspace(page).getByRole('status')
const reply = (page) => v.messages(page).last()

try {
  await record(
    '1-6-user-drives-search',
    async (page) => {
      const requests = []
      page.on('request', (r) => r.url().includes('/api/assistant') && requests.push(r))
      // Step 1
      await v.ask(page, 'search for policy')
      await expect(query(page)).toHaveValue('policy')
      await expect(results(page)).toHaveCount(5)
      await shot(page, '1-policy')
      // Step 2
      const messagesBefore = await v.messages(page).count()
      const before = requests.length
      // .search-slow makes each search take 2 seconds, so "Searching…" is visible
      v.setFlag('.search-slow')
      await query(page).fill('report')
      await expect(status(page)).toHaveText('Searching…')
      await shot(page, '2a-searching')
      await expect(results(page).first()).toContainText('Report', { timeout: 6000 })
      v.clearFlag('.search-slow')
      await expect(status(page)).toHaveText('')
      await expect(v.messages(page)).toHaveCount(messagesBefore)
      const reportCount = await results(page).count()
      await shot(page, '2b-report')
      // Step 3
      const edits = requests.slice(before)
      if (edits.length !== 1 || edits[0].method() !== 'PUT' || !edits[0].url().includes('/workspaces/'))
        throw new Error(`Expected one PUT edit, got ${edits.map((r) => `${r.method()} ${r.url()}`).join(', ')}`)
      const answer = await (await edits[0].response()).json()
      if (answer.query !== 'report' || !Array.isArray(answer.results)) throw new Error(`Edit answer ${JSON.stringify(answer)}`)
      console.log(`3: ${edits[0].method()} ${new URL(edits[0].url()).pathname} body ${edits[0].postData()} → ${answer.results.length} results`)
      // Step 4
      await v.ask(page, 'what am I looking at?')
      await expect(reply(page)).toHaveText(`You're looking at ${reportCount} results for "report".`)
      await shot(page, '4-what-am-i-looking-at')
      // Step 5
      const cleared = page.waitForResponse((r) => r.request().method() === 'PUT')
      await query(page).fill('')
      await cleared
      await expect(v.workspace(page)).toContainText('Search the documents')
      await v.ask(page, 'what am I looking at?')
      await expect(reply(page)).toHaveText("You're not searching for anything yet.")
      await shot(page, '5-cleared')
      // Step 6
      v.setFlag('.search-fails')
      await query(page).fill('report')
      await expect(v.workspace(page)).toContainText('Search failed, try again')
      await shot(page, '6a-failed')
      v.clearFlag('.search-fails')
      await v.workspace(page).getByRole('button', { name: 'Retry' }).click()
      await expect(results(page)).toHaveCount(reportCount)
      await shot(page, '6b-after-retry')
      // The Workspace survives the user's edit
      await v.ask(page, 'search for policy')
      await expect(query(page)).toHaveValue('policy')
      await expect(results(page)).toHaveCount(5)
    },
    { allowedErrors: /500|Failed to load/ },
  )

  await record('nothing-open', async (page) => {
    await v.ask(page, 'what am I looking at?')
    await expect(reply(page)).toHaveText(v.defaultReply)
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
