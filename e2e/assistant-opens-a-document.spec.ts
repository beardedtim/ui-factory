import { expect, test, type Page } from '@playwright/test'
import { setDevSwitch } from './devSwitches'

// The assistant opens a document for you (documents ticket 03).

const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')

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

test('the assistant opens a document it found, knows what is open, and the Conversation keeps it open', async ({ page }) => {
  await page.goto('/assistant')
  await hydrated(page)
  await ask(page, 'search for report')
  await expect(workspace(page).getByRole('button', { name: 'Incident Report: Website Outage' })).toBeVisible()

  await ask(page, 'show me the outage report')

  await expect(workspace(page).getByRole('heading', { name: 'Document' })).toBeVisible()
  await expect(workspace(page).getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()
  await expect(workspace(page).getByRole('heading', { name: 'What happened' })).toBeVisible()
  await expect(workspace(page).getByRole('searchbox', { name: 'Search' })).toHaveCount(0)
  await expect(workspace(page).getByRole('button', { name: /Back to results|Close the document/ })).toHaveCount(0)

  await ask(page, 'what is this?')

  await expect(messages(page).last()).toHaveText(
    "You're reading Incident Report: Website Outage (Report). An expired certificate took the website down for two hours on the 14th of May; renewal is now automated and alerts were added.",
  )

  // Reopening the Conversation, at its own address, shows the same document, once it can be read.
  await setDevSwitch(page, 'documents.fails', true)
  await page.reload()
  await hydrated(page)
  await expect(workspace(page).getByRole('heading', { name: 'Document' })).toBeVisible()
  await expect(workspace(page).getByText("This document couldn't be loaded")).toBeVisible()
  await setDevSwitch(page, 'documents.fails', false)
  await workspace(page).getByRole('button', { name: 'Try again' }).click()
  await expect(workspace(page).getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()
})
