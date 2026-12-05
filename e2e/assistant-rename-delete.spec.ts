import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// Rename and delete conversations (assistant ticket 06).

// Every request to the Assistant API fails while this file exists in the repo root (see
// src/features/assistant.server.ts).
const failFlag = join(import.meta.dirname, '..', '.assistant-fails')

const history = (page: Page) => page.getByRole('complementary', { name: 'History' })
const newConversation = (page: Page) => history(page).getByRole('link', { name: 'New conversation' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')
const workspaceToggle = (page: Page) => page.getByRole('button', { name: 'Workspace' })
const titleBox = (page: Page) => history(page).getByRole('textbox', { name: 'Conversation title' })
const confirmation = (page: Page) => page.getByRole('alertdialog', { name: 'Delete this conversation?' })

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page, url = '/assistant') {
  await page.goto(url)
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

// Asks the first Question of a new Conversation, and gives back the Conversation's address once the page is at it.
async function start(page: Page, question: string) {
  const replies = await messages(page).count()
  await box(page).fill(question)
  await box(page).press('Enter')
  await expect(messages(page)).toHaveCount(replies + 2)
  // The Reply streams in: it is complete once Stop gives way to Send.
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden()
  await expect(page).toHaveURL(/\/assistant\/[0-9a-f-]{36}$/)
  return new URL(page.url()).pathname
}

// Two Conversations, "search for policy" then "search for report", the user in the second; gives back their addresses.
async function twoConversations(page: Page) {
  await open(page)
  const policy = await start(page, 'search for policy')
  await newConversation(page).click()
  const report = await start(page, 'search for report')
  return { policy, report }
}

// The link to the Conversation at this address in History, and the buttons beside it.
const linkTo = (page: Page, address: string) => history(page).locator(`a[href="${address}"]`)
const entry = (page: Page, address: string) =>
  history(page)
    .getByRole('listitem')
    .filter({ has: page.locator(`a[href="${address}"]`) })
const renameButton = (page: Page, address: string) => entry(page, address).getByRole('button', { name: /^Rename / })
const deleteButton = (page: Page, address: string) => entry(page, address).getByRole('button', { name: /^Delete / })

test.afterEach(() => rmSync(failFlag, { force: true }))

test.describe('Renaming', () => {
  test('renaming "search for policy" to "Policy review" with Enter shows the new title in History, also after a reload', async ({
    page,
  }) => {
    const { policy } = await twoConversations(page)

    await renameButton(page, policy).click()
    await expect(titleBox(page)).toHaveValue('search for policy')
    await titleBox(page).fill('Policy review')
    await titleBox(page).press('Enter')

    await expect(linkTo(page, policy)).toHaveText('Policy review')
    await page.reload()
    await expect(linkTo(page, policy)).toHaveText('Policy review')
  })
})

test.describe('Cancelling a rename', () => {
  test('pressing Esc while renaming "search for policy" keeps its title', async ({ page }) => {
    const { policy } = await twoConversations(page)
    await renameButton(page, policy).click()
    await titleBox(page).fill('Policy review')

    await titleBox(page).press('Escape')

    await expect(titleBox(page)).toBeHidden()
    await expect(linkTo(page, policy)).toHaveText('search for policy')
    await page.reload()
    await expect(linkTo(page, policy)).toHaveText('search for policy')
  })
})

test.describe('An empty name', () => {
  test('clearing the name and pressing Enter keeps the title "search for policy"', async ({ page }) => {
    const { policy } = await twoConversations(page)
    await renameButton(page, policy).click()
    await titleBox(page).fill('')

    await titleBox(page).press('Enter')

    await expect(titleBox(page)).toBeHidden()
    await expect(linkTo(page, policy)).toHaveText('search for policy')
    await page.reload()
    await expect(linkTo(page, policy)).toHaveText('search for policy')
  })
})

test.describe('Deleting a conversation', () => {
  test('deleting "search for policy" from "search for report" asks to confirm, then removes it, and the user stays in "search for report"', async ({
    page,
  }) => {
    const { policy, report } = await twoConversations(page)

    await deleteButton(page, policy).click()
    await expect(confirmation(page)).toBeVisible()
    await confirmation(page).getByRole('button', { name: 'Delete' }).click()

    await expect(confirmation(page)).toBeHidden()
    await expect(linkTo(page, policy)).toHaveCount(0)
    await expect(page).toHaveURL(report)
    await expect(linkTo(page, report)).toHaveAttribute('aria-current', 'page')
    await expect(messages(page)).toHaveText(['search for report', 'I found 5 documents for "report".'])
    await page.reload()
    await expect(linkTo(page, report)).toBeVisible()
    await expect(linkTo(page, policy)).toHaveCount(0)
  })
})

test.describe('Cancelling a delete', () => {
  test('cancelling "Delete this conversation?" keeps the conversation in History', async ({ page }) => {
    const { policy } = await twoConversations(page)
    await deleteButton(page, policy).click()

    await confirmation(page).getByRole('button', { name: 'Cancel' }).click()

    await expect(confirmation(page)).toBeHidden()
    await expect(linkTo(page, policy)).toHaveText('search for policy')
    await page.reload()
    await expect(linkTo(page, policy)).toHaveText('search for policy')
  })
})

test.describe('Deleting the current conversation', () => {
  test('deleting "search for policy" while in it goes to /assistant with an empty chat and Workspace, and its old address is not found', async ({
    page,
  }) => {
    await open(page)
    const policy = await start(page, 'search for policy')

    await deleteButton(page, policy).click()
    await confirmation(page).getByRole('button', { name: 'Delete' }).click()

    await expect(page).toHaveURL(/\/assistant$/)
    await expect(messages(page)).toHaveCount(0)
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(linkTo(page, policy)).toHaveCount(0)
    await workspaceToggle(page).click()
    await expect(page.getByRole('region', { name: 'Workspace' })).toContainText('Nothing in the Workspace yet')

    await open(page, policy)

    await expect(page.getByRole('heading', { name: 'Conversation not found' })).toBeVisible()
  })
})

test.describe('Rename or delete fails', () => {
  test('while the API fails, renaming keeps the old title and History says "Couldn\'t save the change, try again"', async ({
    page,
  }) => {
    const { policy } = await twoConversations(page)
    writeFileSync(failFlag, '')

    await renameButton(page, policy).click()
    await titleBox(page).fill('Policy review')
    await titleBox(page).press('Enter')

    await expect(history(page).getByRole('alert')).toHaveText("Couldn't save the change, try again")
    await expect(linkTo(page, policy)).toHaveText('search for policy')
  })

  test('while the API fails, deleting keeps the conversation and History says "Couldn\'t save the change, try again"', async ({
    page,
  }) => {
    const { policy, report } = await twoConversations(page)
    writeFileSync(failFlag, '')

    await deleteButton(page, report).click()
    await confirmation(page).getByRole('button', { name: 'Delete' }).click()

    await expect(history(page).getByRole('alert')).toHaveText("Couldn't save the change, try again")
    await expect(linkTo(page, report)).toHaveText('search for report')
    await expect(linkTo(page, policy)).toHaveText('search for policy')
    await expect(page).toHaveURL(report)
  })
})
