// Records the browser-visible Manual Test Steps 1-6 of assistant ticket 06. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant/06-rename-and-delete-conversations/record.mjs
import * as v from '../lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const conversations = (page) => v.history(page).getByRole('list', { name: 'Conversations' }).getByRole('link')
const newConversation = (page) => v.history(page).getByRole('link', { name: 'New conversation' })
const titleField = (page) => v.history(page).getByRole('textbox', { name: 'Conversation title' })
const dialog = (page) => page.getByRole('alertdialog', { name: 'Delete this conversation?' })
const conversationUrl = /\/assistant\/[0-9a-f-]{36}$/
const rename = (page, title) => v.history(page).getByRole('button', { name: `Rename ${title}` })
const remove = (page, title) => v.history(page).getByRole('button', { name: `Delete ${title}` })

try {
  await record(
    '1-6-rename-and-delete',
    async (page) => {
      // Step 1
      await v.ask(page, 'search for policy')
      await expect(page).toHaveURL(conversationUrl)
      await newConversation(page).click()
      await v.ask(page, 'search for report')
      await expect(page).toHaveURL(conversationUrl)
      const reportUrl = page.url()
      await expect(conversations(page)).toHaveText(['search for report', 'search for policy'])
      await shot(page, '1-two-conversations')
      // Step 2
      await rename(page, 'search for policy').click()
      await titleField(page).fill('Policy review')
      await shot(page, '2a-renaming')
      await titleField(page).press('Enter')
      await expect(conversations(page)).toHaveText(['search for report', 'Policy review'])
      await page.reload()
      await v.open(page, new URL(page.url()).pathname)
      await expect(conversations(page)).toHaveText(['search for report', 'Policy review'])
      await shot(page, '2b-renamed-after-reload')
      // Step 3
      await rename(page, 'Policy review').click()
      await titleField(page).fill('Something else')
      await titleField(page).press('Escape')
      await expect(conversations(page)).toHaveText(['search for report', 'Policy review'])
      await rename(page, 'Policy review').click()
      await titleField(page).fill('')
      await titleField(page).press('Enter')
      await expect(conversations(page)).toHaveText(['search for report', 'Policy review'])
      await shot(page, '3-unchanged')
      // Step 4
      await remove(page, 'Policy review').click()
      await expect(dialog(page)).toBeVisible()
      await page.waitForTimeout(500) // let the dialog finish fading in
      await shot(page, '4a-confirm-delete')
      await dialog(page).getByRole('button', { name: 'Cancel' }).click()
      await expect(conversations(page)).toHaveText(['search for report', 'Policy review'])
      await remove(page, 'Policy review').click()
      await dialog(page).getByRole('button', { name: 'Delete' }).click()
      await expect(conversations(page)).toHaveText(['search for report'])
      await expect(page).toHaveURL(reportUrl)
      await expect(v.messages(page).first()).toHaveText('search for report')
      await shot(page, '4b-deleted-other')
      // Step 5
      await remove(page, 'search for report').click()
      await dialog(page).getByRole('button', { name: 'Delete' }).click()
      await expect(page).toHaveURL(/\/assistant$/)
      await expect(v.messages(page)).toHaveCount(0)
      await expect(v.history(page)).toContainText('No conversations yet')
      await shot(page, '5a-deleted-current')
      await v.open(page, new URL(reportUrl).pathname)
      await expect(page.getByRole('heading', { name: 'Conversation not found' })).toBeVisible()
      await shot(page, '5b-old-address')
      // Step 6
      await newConversation(page).click()
      await v.ask(page, 'search for budget')
      await expect(conversations(page)).toHaveText(['search for budget'])
      v.setFlag('.assistant-fails')
      await rename(page, 'search for budget').click()
      await titleField(page).fill('Budget')
      await titleField(page).press('Enter')
      await expect(v.history(page).getByRole('alert')).toHaveText("Couldn't save the change, try again")
      await expect(conversations(page)).toHaveText(['search for budget'])
      await shot(page, '6-change-failed')
      v.clearFlag('.assistant-fails')
    },
    { allowedErrors: /404|500|Failed to load/ },
  )
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
