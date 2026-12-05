import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// Search session scenarios (search-session ticket 02) that ticket 01's suite does not pin.

// Every search fails while this file exists in the repo root (see src/features/search.server.ts).
const failFlag = join(import.meta.dirname, '..', '.search-fails')

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search' })
const main = (page: Page) => page.getByRole('main')
const results = (page: Page) => main(page).getByRole('listitem')

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

test.afterEach(() => rmSync(failFlag, { force: true }))

test('pressing Back after searching leaves the Search page rather than stepping through earlier searches', async ({
  page,
}) => {
  await open(page, '/')
  await open(page, '/search')
  await box(page).pressSequentially('policy', { delay: 80 })
  await expect(page).toHaveURL(/\/search\?q=policy$/)
  await box(page).fill('report')
  await expect(page).toHaveURL(/\/search\?q=report$/)

  await page.goBack()

  await expect(page).toHaveURL(/\/$/)
})

test('opening /search?q=policy while the search service fails shows the failure and Retry, with "policy" in the box', async ({
  page,
}) => {
  writeFileSync(failFlag, '')

  await open(page, '/search?q=policy')

  await expect(box(page)).toHaveValue('policy')
  await expect(main(page).getByText('Search failed, try again', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await expect(results(page)).toHaveCount(0)
})

test('a shared link to a failing search keeps showing the failure once the page loads, until Retry', async ({
  page,
}) => {
  writeFileSync(failFlag, '')
  // The service recovers once the server has rendered the failure, before the browser runs the page's scripts.
  await page.route(/\.(js|ts|tsx)(\?|$)/, (route) => {
    rmSync(failFlag, { force: true })
    return route.continue()
  })

  await open(page, '/search?q=policy')
  await page.waitForTimeout(500)

  await expect(main(page).getByText('Search failed, try again', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(results(page)).toHaveCount(5)
})

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('opening /search?q=policy while the search service fails shows the failure and Retry', async ({ page }) => {
    writeFileSync(failFlag, '')

    await page.goto('/search?q=policy')

    await expect(box(page)).toHaveValue('policy')
    await expect(main(page).getByText('Search failed, try again', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  })
})
