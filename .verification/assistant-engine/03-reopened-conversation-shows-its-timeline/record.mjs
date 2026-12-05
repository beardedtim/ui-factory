// Records the browser-visible Manual Test Steps 1-6 of assistant-engine ticket 03. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant-engine/03-reopened-conversation-shows-its-timeline/record.mjs
import * as v from '../../assistant/lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
// The Reply to the Question at this place in the Conversation, counting from 0.
const reply = (page, turn) => v.messages(page).nth(turn * 2 + 1)
const part = (page, turn, title) => reply(page, turn).getByRole('group', { name: title, exact: true })
const list = (page) => page.getByRole('list', { name: 'Messages' })
const firstThoughts =
  'The user wants me to think before I answer. I should look up the policies first, then say which matters most.'
const searched = 'Searched for "policy" · 5 documents'
const policyTitles = [
  'Annual Leave Policy',
  'Remote Working Policy',
  'Expenses Policy',
  'Travel Guidelines',
  'Data Protection Policy',
]
const slowly = { timeout: 20000 }
const conversationUrl = /\/assistant\/[0-9a-f-]{36}$/

// Asks a Question and waits until its Reply is complete, when Stop gives way to Send.
async function asked(page, question) {
  const count = await v.messages(page).count()
  await v.ask(page, question)
  await expect(v.messages(page)).toHaveCount(count + 2, slowly)
  await expect(v.send(page)).toBeVisible(slowly)
}

// What each Reply shows, part by part, in order: a Step's or Thinking's title (expanded or not), or the text.
const timelines = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[aria-label="Messages"] > li')]
      .filter((_, index) => index % 2 === 1)
      .map((reply) =>
        [...(reply.firstElementChild?.children ?? [])].map((part) =>
          part.getAttribute('role') === 'group'
            ? `[${part.getAttribute('aria-label')}${part.querySelector('[aria-expanded="true"]') ? ', expanded' : ''}${part.querySelector('[aria-label="Failed"]') ? ', failed' : ''}]`
            : `[text] ${part.textContent}`,
        ),
      ),
  )

const log = (label, replies) =>
  console.log(`${label}:\n${replies.map((parts, i) => `   Reply ${i + 1}: ${parts.join(' | ')}`).join('\n')}`)

// Scrolls the chat to its top, or its bottom, for a screenshot.
const scrollChat = (page, to) =>
  list(page).evaluate((element, to) => (element.scrollTop = to === 'top' ? 0 : element.scrollHeight), to)

let address
let live

try {
  await record('1-reopen-from-history', async (page) => {
    await asked(page, 'think first')
    await expect(page).toHaveURL(conversationUrl)
    address = new URL(page.url()).pathname
    await asked(page, 'research policy')
    await asked(page, 'hello')
    live = await timelines(page)
    log('1: live', live)
    await scrollChat(page, 'top')
    await shot(page, '1a-live')
    await v.history(page).getByRole('link', { name: 'New conversation' }).click()
    await expect(v.messages(page)).toHaveCount(0)
    await page.waitForTimeout(800)
    await v.history(page).locator(`a[href="${address}"]`).click()
    await expect(page).toHaveURL(v.url + address)
    await expect(v.messages(page)).toHaveCount(6, slowly)
    const reopened = await timelines(page)
    log('1: reopened from History', reopened)
    if (JSON.stringify(reopened) !== JSON.stringify(live)) throw new Error('Reopened timelines differ from live')
    await expect(page.locator('[aria-label="Messages"] [aria-expanded="true"]')).toHaveCount(0)
    await expect(reply(page, 0).getByText(firstThoughts)).toHaveCount(0)
    await scrollChat(page, 'top')
    await page.waitForTimeout(300)
    await shot(page, '1b-reopened-top')
    await scrollChat(page, 'bottom')
    await page.waitForTimeout(300)
    await shot(page, '1c-reopened-bottom')
  })

  await record(
    '2-expand-kept-parts',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(6, slowly)
      await scrollChat(page, 'top')
      await page.waitForTimeout(500)
      await part(page, 0, 'Thought').first().getByRole('button').click()
      await expect(part(page, 0, 'Thought').first()).toContainText(firstThoughts)
      await part(page, 0, searched).getByRole('button').click()
      await expect(part(page, 0, searched).getByRole('listitem')).toHaveText(policyTitles)
      await scrollChat(page, 'top')
      await page.waitForTimeout(300)
      await shot(page, '2-expanded')
    },
    { path: address },
  )

  await record(
    '3-reload',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(6, slowly)
      await page.waitForTimeout(800)
      await v.open(page, address) // reloads the page at the Conversation's address
      await expect(v.messages(page)).toHaveCount(6, slowly)
      const reloaded = await timelines(page)
      log('3: after reload', reloaded)
      if (JSON.stringify(reloaded) !== JSON.stringify(live)) throw new Error('Reloaded timelines differ from live')
      await scrollChat(page, 'top')
      await page.waitForTimeout(300)
      await shot(page, '3-reloaded')
    },
    { path: address },
  )

  await record('4-failed-step-stays-failed', async (page) => {
    v.setFlag('.search-fails')
    await asked(page, 'research policy')
    await expect(page).toHaveURL(conversationUrl)
    v.clearFlag('.search-fails')
    await expect(part(page, 0, 'Search for "policy" failed')).toBeVisible()
    await shot(page, '4a-failed-live')
    await page.waitForTimeout(800)
    await v.open(page, new URL(page.url()).pathname)
    await expect(v.messages(page)).toHaveCount(2, slowly)
    await expect(part(page, 0, 'Search for "policy" failed').getByRole('img', { name: 'Failed' })).toBeVisible()
    log('4: after reload', await timelines(page))
    await shot(page, '4b-failed-after-reload')
  })

  await record('5-stopped-not-kept', async (page) => {
    await asked(page, 'hello')
    await expect(page).toHaveURL(conversationUrl)
    v.setFlag('.assistant-slow')
    await v.ask(page, 'think first')
    await expect(part(page, 1, 'Thinking…')).toContainText('The user wants', slowly)
    await v.chat(page).getByRole('button', { name: 'Stop' }).click()
    await expect(reply(page, 1).getByText('Stopped')).toBeVisible()
    v.clearFlag('.assistant-slow')
    await shot(page, '5a-stopped')
    await page.waitForTimeout(800)
    await v.open(page, new URL(page.url()).pathname)
    await expect(v.messages(page)).toHaveText(['hello', v.defaultReply], slowly)
    log('5: after reload', await timelines(page))
    await shot(page, '5b-reloaded-stopped-turn-gone')
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
