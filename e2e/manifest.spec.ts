import { expect, test, type Page } from '@playwright/test'
import { servers } from './servers'

const navLinks = (page: Page) => page.getByRole('navigation').getByRole('link')
const cards = (page: Page) => page.getByRole('main').getByRole('link')
const heading = (page: Page, name: string) => page.getByRole('main').getByRole('heading', { name, level: 2 })

test.describe('Home and nav follow the Manifest, as in foundations ticket 04', () => {
  test('with every feature available, the nav and the home page show Search and Assistant', async ({ page }) => {
    await page.goto(servers.all.url)

    await expect(navLinks(page)).toHaveText(['Search', 'Assistant'])
    await expect(cards(page)).toHaveText(['Search', 'Assistant'])
  })

  test('the nav and the home cards link to /search and /assistant (layer-ownership ticket 06)', async ({ page }) => {
    await page.goto(servers.all.url)

    await expect(navLinks(page).and(page.getByRole('link', { name: 'Search' }))).toHaveAttribute('href', '/search')
    await expect(navLinks(page).and(page.getByRole('link', { name: 'Assistant' }))).toHaveAttribute('href', '/assistant')
    await expect(cards(page).and(page.getByRole('link', { name: 'Search' }))).toHaveAttribute('href', '/search')
    await expect(cards(page).and(page.getByRole('link', { name: 'Assistant' }))).toHaveAttribute('href', '/assistant')
  })

  test('each home card opens its page', async ({ page }) => {
    await page.goto(servers.all.url)

    await cards(page).getByText('Search').click()
    await expect(heading(page, 'Search')).toBeVisible()
    await page.goBack()
    await cards(page).getByText('Assistant').click()
    await expect(heading(page, 'Assistant')).toBeVisible()
  })

  test('with only Search available, only Search shows, in the nav and on home', async ({ page }) => {
    await page.goto(servers.searchOnly.url)

    await expect(navLinks(page)).toHaveText(['Search'])
    await expect(cards(page)).toHaveText(['Search'])
  })
})

test.describe('Switched-off features go home, as in foundations ticket 05', () => {
  test('with only Search available, opening /assistant shows the home page with only the Search card', async ({
    page,
  }) => {
    await page.goto(`${servers.searchOnly.url}/assistant`)

    await expect(page).toHaveURL(`${servers.searchOnly.url}/`)
    await expect(cards(page)).toHaveText(['Search'])
  })

  test('with only Assistant available, opening /search?q=policy lands on the home page', async ({ page }) => {
    await page.goto(`${servers.assistantOnly.url}/search?q=policy`)

    await expect(page).toHaveURL(`${servers.assistantOnly.url}/`)
    await expect(cards(page)).toHaveText(['Assistant'])
  })
})

test.describe('The Assistant page', () => {
  test('opens from the nav and shows its title', async ({ page }) => {
    await page.goto(servers.all.url)

    await navLinks(page).getByText('Assistant').click()

    await expect(page).toHaveURL(`${servers.all.url}/assistant`)
    await expect(heading(page, 'Assistant')).toBeVisible()
  })
})
