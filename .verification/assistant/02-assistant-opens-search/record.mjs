// Records the browser-visible Manual Test Steps 1-6 of assistant ticket 02. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant/02-assistant-opens-search/record.mjs
import * as v from '../lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const results = (page) => v.workspace(page).getByRole('listitem')
const query = (page) => v.workspace(page).getByRole('searchbox', { name: 'Search' })
const reply = (page) => v.messages(page).last()

try {
  let policyTexts
  await record('1-6-assistant-searches', async (page) => {
    const streams = []
    page.on('response', async (r) => {
      if (r.request().method() === 'POST' && r.url().includes('/api/assistant')) streams.push(await r.text())
    })
    // Step 1
    await expect(v.workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await v.ask(page, 'search for policy')
    await expect(v.workspaceToggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(query(page)).toHaveValue('policy')
    await expect(results(page)).toHaveCount(5)
    await expect(reply(page)).toHaveText('I found 5 documents for "policy".')
    policyTexts = await results(page).allInnerTexts()
    for (const t of policyTexts) if (t.split('\n').filter(Boolean).length < 3) throw new Error(`Result lacks title/type/snippet: ${t}`)
    await shot(page, '1-search-for-policy')
    // Step 6: the stream carries the Workspace event
    await expect.poll(() => streams.length).toBe(1)
    const event = streams[0].split('\n\n').find((e) => e.startsWith('event: workspace.update'))
    if (!event || !event.includes('"widget":"search"') || !event.includes('"query":"policy"') || !event.includes('"results":['))
      throw new Error(`No workspace.update with widget, query and results in:\n${streams[0]}`)
    console.log(`6: ${event.slice(0, 160)}…`)
    // Step 3
    await v.ask(page, 'find report')
    await expect(query(page)).toHaveValue('report')
    await expect(reply(page)).toHaveText(/^I found \d+ documents? for "report"\.$/)
    await expect(results(page).first()).toContainText('Report')
    await shot(page, '3-find-report')
    // Step 4
    await v.ask(page, 'search for zzzz')
    await expect(v.workspace(page)).toContainText('No results for "zzzz"')
    await expect(reply(page)).toHaveText('I found no documents for "zzzz".')
    await shot(page, '4-no-matches')
    // Step 5
    await v.workspaceToggle(page).click()
    await expect(page.getByText('No results for "zzzz"')).toBeHidden()
    await v.workspaceToggle(page).click()
    await expect(v.workspace(page)).toContainText('No results for "zzzz"')
    await expect(query(page)).toHaveValue('zzzz')
    await shot(page, '5-after-collapse-and-expand')
  })

  // Step 2
  await record(
    '2-same-as-search-page',
    async (page) => {
      const main = page.getByRole('main')
      await expect(main.getByRole('listitem')).toHaveCount(policyTexts.length)
      const texts = await main.getByRole('listitem').allInnerTexts()
      if (JSON.stringify(texts) !== JSON.stringify(policyTexts))
        throw new Error(`/search differs:\n${texts.join('|')}\nvs\n${policyTexts.join('|')}`)
      await shot(page, '2-search-page-policy')
    },
    { path: '/search?q=policy' },
  )
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
