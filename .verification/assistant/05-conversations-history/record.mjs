// Records the browser-visible Manual Test Steps 1-11 of assistant ticket 05. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant/05-conversations-history/record.mjs
// It starts a fresh dev server (so History starts empty), and restarts it for step 11.
import * as v from '../lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
let server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const historyToggle = (page) => v.history(page).getByRole('button', { name: 'History' })
const conversations = (page) => v.history(page).getByRole('list', { name: 'Conversations' }).getByRole('link')
const newConversation = (page) => v.history(page).getByRole('link', { name: 'New conversation' })
const query = (page) => v.workspace(page).getByRole('searchbox', { name: 'Search' })
const conversationUrl = /\/assistant\/[0-9a-f-]{36}$/
const longQuestion = 'please tell me everything about the annual leave policy'
let policyUrl

try {
  await record('1-6-conversations', async (page) => {
    // Step 1
    await expect(v.history(page)).toContainText('No conversations yet')
    await shot(page, '1-empty-history')
    // Step 2
    await v.ask(page, 'search for policy')
    await expect(page).toHaveURL(conversationUrl)
    policyUrl = page.url()
    await expect(conversations(page)).toHaveText(['search for policy'])
    await expect(conversations(page).first()).toHaveAttribute('aria-current', 'page')
    await shot(page, '2-first-conversation')
    // Step 3
    await page.reload()
    await v.open(page, new URL(policyUrl).pathname)
    await expect(v.messages(page)).toHaveText(['search for policy', 'I found 5 documents for "policy".'])
    await expect(query(page)).toHaveValue('policy')
    await expect(v.workspace(page).getByRole('listitem')).toHaveCount(5)
    await shot(page, '3-reloaded')
    // Step 4
    await newConversation(page).click()
    await expect(page).toHaveURL(/\/assistant$/)
    await expect(v.messages(page)).toHaveCount(0)
    await expect(v.workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(conversations(page)).toHaveText(['search for policy'])
    await shot(page, '4-new-conversation')
    // Step 5
    await v.ask(page, 'search for report')
    await expect(page).toHaveURL(conversationUrl)
    const reportUrl = page.url()
    await expect(conversations(page)).toHaveText(['search for report', 'search for policy'])
    await shot(page, '5-newest-first')
    // Step 6
    await conversations(page).filter({ hasText: 'search for policy' }).click()
    await expect(page).toHaveURL(policyUrl)
    await expect(query(page)).toHaveValue('policy')
    await expect(v.messages(page).first()).toHaveText('search for policy')
    await shot(page, '6a-switched-to-policy')
    await page.goBack()
    await expect(page).toHaveURL(reportUrl)
    await expect(query(page)).toHaveValue('report')
    await expect(v.messages(page).first()).toHaveText('search for report')
    await shot(page, '6b-back-to-report')
  })

  await record('7-long-title', async (page) => {
    await v.ask(page, longQuestion)
    await expect(page).toHaveURL(conversationUrl)
    const title = conversations(page).first()
    await expect(title).toHaveText(/…$/)
    const text = await title.innerText()
    if (text.length > 42) throw new Error(`Title too long: ${text}`)
    console.log(`7: title "${text}"`)
    await shot(page, '7-long-title')
  })

  await record(
    '8-not-found',
    async (page) => {
      await expect(page.getByRole('heading', { name: 'Conversation not found' })).toBeVisible()
      await shot(page, '8-not-found')
      await page.getByRole('link', { name: 'Start a new conversation' }).click()
      await expect(page).toHaveURL(/\/assistant$/)
    },
    { path: '/assistant/nope', allowedErrors: /404/ },
  )

  await record('9-collapse-history', async (page) => {
    const before = (await v.chat(page).boundingBox()).width
    await historyToggle(page).click()
    await expect(historyToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(conversations(page)).toHaveCount(0)
    await expect.poll(async () => (await v.chat(page).boundingBox()).width).toBeGreaterThan(before + 100)
    await shot(page, '9-history-collapsed')
    await historyToggle(page).click()
    await expect(conversations(page).first()).toBeVisible()
  })

  await record(
    '10-history-fails',
    async (page) => {
      await expect(v.history(page)).toContainText("Couldn't load conversations")
      await shot(page, '10a-history-failed')
      v.clearFlag('.assistant-fails')
      await v.history(page).getByRole('button', { name: 'Retry' }).click()
      await expect(conversations(page).first()).toBeVisible()
      await shot(page, '10b-after-retry')
    },
    { allowedErrors: /500|Failed to load/, before: () => v.setFlag('.assistant-fails') },
  )

  // Step 11: a restart forgets everything
  await server.stop()
  server = await v.startServer()
  await record(
    '11-after-restart',
    async (page) => {
      await expect(page.getByRole('heading', { name: 'Conversation not found' })).toBeVisible()
      await shot(page, '11-after-restart')
    },
    { path: new URL(policyUrl).pathname, allowedErrors: /404/ },
  )
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
