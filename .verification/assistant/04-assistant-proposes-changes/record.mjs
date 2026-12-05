// Records the browser-visible Manual Test Steps 1-7 of assistant ticket 04. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant/04-assistant-proposes-changes/record.mjs
import * as v from '../lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const query = (page) => v.workspace(page).getByRole('searchbox', { name: 'Search' })
const results = (page) => v.workspace(page).getByRole('listitem')
const notice = (page) => v.workspace(page).getByRole('alert')
const reply = (page) => v.messages(page).last()
const dotText = 'The assistant proposes a change'
const thinking = (page) => v.chat(page).getByRole('status')

// Step 1, then step 2: with .assistant-slow, ask "search for report" and change the box to "audit" while thinking.
async function proposeReportOverAudit(page, { collapse = false } = {}) {
  await v.ask(page, 'search for policy')
  await expect(query(page)).toHaveValue('policy')
  await expect(notice(page)).toHaveCount(0)
  v.setFlag('.assistant-slow')
  await v.ask(page, 'search for report')
  await expect(thinking(page)).toHaveText('Assistant is thinking…')
  const edited = page.waitForResponse((r) => r.request().method() === 'PUT')
  await query(page).fill('audit')
  await edited
  if (collapse) await v.workspaceToggle(page).click()
  await expect(reply(page)).toHaveText(/report/, { timeout: 8000 })
  v.clearFlag('.assistant-slow')
}

try {
  await record('1-3-propose-then-apply', async (page) => {
    await proposeReportOverAudit(page)
    await expect(query(page)).toHaveValue('audit')
    await expect(notice(page)).toContainText('The assistant wants to change this search to "report"')
    await expect(notice(page).getByRole('button', { name: 'Apply' })).toBeVisible()
    await expect(notice(page).getByRole('button', { name: 'Dismiss' })).toBeVisible()
    await shot(page, '2-notice')
    await notice(page).getByRole('button', { name: 'Apply' }).click()
    await expect(notice(page)).toHaveCount(0)
    await expect(query(page)).toHaveValue('report')
    await expect(results(page).first()).toContainText('Report')
    const n = await results(page).count()
    await v.ask(page, 'what am I looking at?')
    await expect(reply(page)).toHaveText(`You're looking at ${n} results for "report".`)
    await shot(page, '3-applied')
  })

  await record('4-dismiss', async (page) => {
    await proposeReportOverAudit(page)
    await notice(page).getByRole('button', { name: 'Dismiss' }).click()
    await expect(notice(page)).toHaveCount(0)
    await expect(query(page)).toHaveValue('audit')
    await v.ask(page, 'what am I looking at?')
    await expect(reply(page)).toHaveText(`You're looking at no results for "audit".`)
    await shot(page, '4-dismissed')
  })

  await record('5-6-collapsed-dot-then-new-question', async (page) => {
    await proposeReportOverAudit(page, { collapse: true })
    await expect(v.workspaceToggle(page)).toHaveAccessibleDescription(dotText)
    await shot(page, '5a-dot-on-toggle')
    await v.workspaceToggle(page).click()
    await expect(notice(page)).toContainText('"report"')
    await expect(v.workspaceToggle(page)).not.toHaveAccessibleDescription(dotText)
    await shot(page, '5b-expanded-shows-notice')
    await v.ask(page, 'hello')
    await expect(notice(page)).toHaveCount(0)
    await expect(reply(page)).toHaveText(v.defaultReply)
    await shot(page, '6-new-question-clears-notice')
  })

  await record('7-direct-change', async (page) => {
    await v.ask(page, 'search for policy')
    await expect(query(page)).toHaveValue('policy')
    await v.ask(page, 'search for budget')
    await expect(query(page)).toHaveValue('budget')
    await expect(reply(page)).toHaveText(/budget/)
    await expect(notice(page)).toHaveCount(0)
    await shot(page, '7-direct-change')
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
