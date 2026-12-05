import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// The searching indicator (search-session ticket 03).

// Every search takes 2 seconds / fails while these files exist in the repo root (see src/features/search.server.ts).
const slowFlag = join(import.meta.dirname, '..', '.search-slow')
const failFlag = join(import.meta.dirname, '..', '.search-fails')

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search' })
const main = (page: Page) => page.getByRole('main')
const results = (page: Page) => main(page).getByRole('listitem')
const searching = (page: Page) => main(page).getByRole('status')
const message = (page: Page, text: string) => main(page).getByText(text, { exact: true })

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

// "Searching…" shows, and nothing else does.
async function expectOnlySearching(page: Page) {
  await expect(searching(page)).toHaveText('Searching…')
  await expect(results(page)).toHaveCount(0)
}

test.afterEach(() => {
  rmSync(slowFlag, { force: true })
  rmSync(failFlag, { force: true })
})

test('changing the query with results on screen shows "Searching…" in place of them, until the new results show', async ({
  page,
}) => {
  await open(page, '/search?q=policy')
  await expect(results(page).first()).toContainText('Annual Leave Policy')
  writeFileSync(slowFlag, '')

  await box(page).fill('report')

  await expectOnlySearching(page)
  await expect(results(page).first()).toContainText('Annual Report 2025')
  await expect(searching(page)).toHaveText('')
})

test('returning to an earlier query shows its results straight away, with no "Searching…"', async ({ page }) => {
  await open(page, '/search')
  await box(page).fill('policy')
  await expect(results(page).first()).toContainText('Annual Leave Policy')
  await box(page).fill('report')
  await expect(results(page).first()).toContainText('Annual Report 2025')
  writeFileSync(slowFlag, '')

  await box(page).fill('policy')
  await page.waitForTimeout(500)

  expect(await main(page).innerText()).not.toContain('Searching…')
  await expect(results(page).first()).toContainText('Annual Leave Policy')
})

test('typing from the prompt shows "Searching…" in place of the prompt, until the results show', async ({ page }) => {
  await open(page, '/search')
  writeFileSync(slowFlag, '')

  await box(page).fill('policy')

  await expectOnlySearching(page)
  await expect(message(page, 'Search the documents')).toHaveCount(0)
  await expect(results(page).first()).toContainText('Annual Leave Policy')
  await expect(searching(page)).toHaveText('')
})

test('searching after no matches shows "Searching…" in place of the no-results message, until the results show', async ({
  page,
}) => {
  await open(page, '/search?q=zzzz')
  await expect(message(page, 'No results for "zzzz"')).toBeVisible()
  writeFileSync(slowFlag, '')

  await box(page).fill('policy')

  await expectOnlySearching(page)
  await expect(message(page, 'No results for "zzzz"')).toHaveCount(0)
  await expect(results(page).first()).toContainText('Annual Leave Policy')
  await expect(searching(page)).toHaveText('')
})

test('clicking Retry shows "Searching…" in place of the failure, until the outcome shows', async ({ page }) => {
  writeFileSync(failFlag, '')
  await open(page, '/search?q=policy')
  await expect(message(page, 'Search failed, try again')).toBeVisible()
  writeFileSync(slowFlag, '')
  rmSync(failFlag)

  await page.getByRole('button', { name: 'Retry' }).click()

  await expectOnlySearching(page)
  await expect(message(page, 'Search failed, try again')).toHaveCount(0)
  await expect(results(page).first()).toContainText('Annual Leave Policy')
  await expect(searching(page)).toHaveText('')
})

test('a running search is announced to screen readers as "Searching…", in a status that is there before it starts', async ({
  page,
}) => {
  await open(page, '/search')
  writeFileSync(slowFlag, '')
  await expect(searching(page)).toHaveText('')
  const status = await searching(page).elementHandle()

  await box(page).fill('policy')

  await expect(main(page)).toMatchAriaSnapshot(`- status: Searching…`)
  expect(await status?.textContent()).toBe('Searching…')
})

test('clearing the box while a search runs shows the prompt, with no "Searching…"', async ({ page }) => {
  await open(page, '/search')
  writeFileSync(slowFlag, '')
  await box(page).fill('report')
  await expect(searching(page)).toHaveText('Searching…')

  await box(page).fill('')

  await expect(message(page, 'Search the documents')).toBeVisible()
  await expect(searching(page)).toHaveText('')
})

test('opening /search?q=policy shows the server-rendered results, with no "Searching…" once the page loads', async ({
  page,
}) => {
  writeFileSync(slowFlag, '')

  await open(page, '/search?q=policy')
  await page.waitForTimeout(500)

  expect(await main(page).innerText()).not.toContain('Searching…')
  await expect(results(page).first()).toContainText('Annual Leave Policy')
})

test('without the slow flag, the results show as soon as they arrive', async ({ page }) => {
  await open(page, '/search')

  await box(page).fill('policy')

  await expect(results(page).first()).toContainText('Annual Leave Policy', { timeout: 1000 })
  await expect(searching(page)).toHaveText('')
})
