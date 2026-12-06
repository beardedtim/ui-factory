import { expect, test, type Page } from '@playwright/test'
import { servers } from './servers'

// The assistant searches for people without a Search page (documents ticket 05): on the server whose Manifest lists
// the Assistant but not Search.

const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
// Only the chat's own items: a Reply can hold lists of its own.
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).locator('> li')
const step = (page: Page, title: string) => messages(page).last().getByRole('group', { name: title, exact: true })

// Waits until React owns the server-rendered HTML, so typing reaches it.
async function hydrated(page: Page) {
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

// Asks a Question and waits for its Reply.
async function ask(page: Page, question: string) {
  const replies = await messages(page).count()
  await box(page).fill(question)
  await box(page).press('Enter')
  await expect(messages(page)).toHaveCount(replies + 2)
  // The Reply streams in: it is complete once Stop gives way to Send.
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden()
}

test('without Search, the assistant searches out of sight, opens a document it found, and never shows Search', async ({ page }) => {
  await page.goto(`${servers.assistantOnly.url}/assistant`)
  await hydrated(page)

  await ask(page, 'show me the outage report')

  await expect(step(page, 'Searched for "outage" · 1 document')).toBeVisible()
  await expect(workspace(page).getByRole('heading', { name: 'Document' })).toBeVisible()
  await expect(workspace(page).getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()

  await ask(page, 'search for policy')

  await expect(step(page, 'Searched for "policy" · 5 documents')).toBeVisible()
  await expect(messages(page).last()).toContainText(
    'I found 5 documents for "policy": Annual Leave Policy, Remote Working Policy, Expenses Policy, Travel Guidelines ' +
      'and Data Protection Policy.',
  )
  await expect(workspace(page).getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()
  await expect(workspace(page).getByRole('searchbox', { name: 'Search' })).toHaveCount(0)
})
