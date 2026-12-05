import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// A reopened Conversation shows its timeline (assistant-engine ticket 03).

// While these files exist in the repo root, each Event of the stream comes 300 milliseconds after the one before, and a
// lookup fails (see src/features/assistant.server.ts).
const slowFlag = join(import.meta.dirname, '..', '.assistant-slow')
const searchFailsFlag = join(import.meta.dirname, '..', '.search-fails')

const history = (page: Page) => page.getByRole('complementary', { name: 'History' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const send = (page: Page) => page.getByRole('button', { name: 'Send' })
const stop = (page: Page) => page.getByRole('button', { name: 'Stop' })
// Only the chat's own items: a Reply can hold lists of its own.
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).locator('> li')
// The Reply to the Question at this place in the Conversation, counting from 0.
const reply = (page: Page, turn = 0) => messages(page).nth(turn * 2 + 1)
const part = (page: Page, title: string, turn = 0) =>
  reply(page, turn).getByRole('group', { name: title, exact: true })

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

// The address of a Conversation the API made.
const conversationUrl = /\/assistant\/[0-9a-f-]{36}$/

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page, url = '/assistant') {
  await page.goto(url)
  await hydrated(page)
}

async function hydrated(page: Page) {
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

async function ask(page: Page, question: string) {
  await box(page).fill(question)
  await box(page).press('Enter')
}

// Asks a Question and waits until its Reply is complete, when Stop gives way to Send.
async function asked(page: Page, question: string) {
  const count = await messages(page).count()
  await ask(page, question)
  await expect(messages(page)).toHaveCount(count + 2)
  await expect(send(page)).toBeVisible({ timeout: 20000 })
}

// What the Reply shows, part by part, in order: a Step's or Thinking's title, or the text.
const timeline = (page: Page, turn = 0) =>
  reply(page, turn)
    .locator('> div > *')
    .evaluateAll((parts) =>
      parts.map((part) =>
        part.getAttribute('role') === 'group' ? `${part.getAttribute('aria-label')}` : `text: ${part.textContent}`,
      ),
    )

// Reloads the page and waits until it is ready again.
async function reload(page: Page) {
  await page.reload()
  await hydrated(page)
}

const thinkFirstTimeline = [
  'Thought',
  searched,
  'text: I found 5 documents about "policy".',
  'Thought',
  'text: The closest is Annual Leave Policy.',
]

test.afterEach(() => {
  rmSync(slowFlag, { force: true })
  rmSync(searchFailsFlag, { force: true })
})

test.describe('Reopening from History', () => {
  test('after asking "think first", opening another Conversation and then this one from History shows its thinking, steps and text in the same order, thinking reading "Thought" and steps collapsed', async ({
    page,
  }) => {
    await open(page)
    await asked(page, 'think first')
    await expect(page).toHaveURL(conversationUrl)
    const address = new URL(page.url()).pathname
    await expect.poll(() => timeline(page)).toEqual(thinkFirstTimeline)
    await history(page).getByRole('link', { name: 'New conversation' }).click()
    await asked(page, 'hello')
    await expect(page).toHaveURL(conversationUrl)

    await history(page).locator(`a[href="${address}"]`).click()

    await expect(page).toHaveURL(address)
    await expect(messages(page).first()).toHaveText('think first')
    await expect.poll(() => timeline(page)).toEqual(thinkFirstTimeline)
    await expect(reply(page).locator('[aria-expanded="false"]')).toHaveCount(3)
    await expect(reply(page).locator('[aria-expanded="true"]')).toHaveCount(0)
    await expect(reply(page).getByText(firstThoughts)).toBeHidden()
    await expect(reply(page).getByText('I found 5 documents about "policy".')).toBeVisible()
  })
})

test.describe('Reloading the page', () => {
  test('after asking "research policy", reloading shows its steps and text as before, the steps collapsed', async ({
    page,
  }) => {
    await open(page)
    await asked(page, 'research policy')
    await expect(page).toHaveURL(conversationUrl)
    const live = await timeline(page)

    await reload(page)

    await expect.poll(() => timeline(page)).toEqual(live)
    expect(live).toEqual([
      'text: Let me look that up.',
      searched,
      'Read "Annual Leave Policy"',
      'text: I found 5 documents about "policy". The closest is Annual Leave Policy, which says: "How many days off you get each year and how to book them."',
    ])
    await expect(reply(page).getByRole('button', { name: searched })).toHaveAttribute('aria-expanded', 'false')
    await expect(reply(page).getByRole('button', { name: 'Read "Annual Leave Policy"' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })
})

test.describe('Expanding a kept part', () => {
  test('in a reopened "think first", expanding the first "Thought" and the step shows the same thinking and found titles as when it was live', async ({
    page,
  }) => {
    await open(page)
    await asked(page, 'think first')
    await expect(page).toHaveURL(conversationUrl)

    await reload(page)
    await part(page, 'Thought').first().getByRole('button').click()
    await part(page, searched).getByRole('button').click()

    await expect(part(page, 'Thought').first()).toContainText(firstThoughts)
    await expect(part(page, searched).getByRole('listitem')).toHaveText(policyTitles)
  })
})

test.describe('A failed step stays failed', () => {
  test('a "research policy" whose search failed still shows its step failed, with the same wording, once reopened', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(searchFailsFlag, '')
    await asked(page, 'research policy')
    await expect(page).toHaveURL(conversationUrl)
    rmSync(searchFailsFlag)

    await reload(page)

    const failed = part(page, 'Search for "policy" failed')
    await expect(failed).toBeVisible()
    await expect(failed.getByRole('img', { name: 'Failed' })).toBeVisible()
    await expect(reply(page)).toContainText('I could not look up "policy": the search failed.')
  })
})

test.describe('A plain Reply is unchanged', () => {
  test('a reopened "hello" shows its text as before, with no thinking or steps', async ({ page }) => {
    await open(page)
    await asked(page, 'hello')
    await expect(page).toHaveURL(conversationUrl)

    await reload(page)

    await expect(reply(page)).toHaveText('I can search the documents for you. Try "search for policy".')
    await expect(reply(page).getByRole('group')).toHaveCount(0)
  })
})

test.describe('Stopped and interrupted Replies are still not kept', () => {
  test('with replies streaming slowly, a "think first" stopped partway does not show once reopened', async ({
    page,
  }) => {
    await open(page)
    await asked(page, 'hello')
    await expect(page).toHaveURL(conversationUrl)
    writeFileSync(slowFlag, '')
    await ask(page, 'think first')
    await expect(part(page, 'Thinking…', 1)).toContainText('The user wants', { timeout: 5000 })
    await stop(page).click()
    await expect(reply(page, 1).getByText('Stopped')).toBeVisible()
    rmSync(slowFlag)

    await reload(page)

    await expect(messages(page)).toHaveText(['hello', 'I can search the documents for you. Try "search for policy".'])
  })
})
