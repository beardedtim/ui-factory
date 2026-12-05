import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// The assistant shows its steps (assistant-engine ticket 01).

// While these files exist in the repo root, each Event of the stream comes 300 milliseconds after the one before, or
// every search fails (see src/features/assistant.server.ts and src/features/search.server.ts).
const slowFlag = join(import.meta.dirname, '..', '.assistant-slow')
const searchFailFlag = join(import.meta.dirname, '..', '.search-fails')

const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const send = (page: Page) => page.getByRole('button', { name: 'Send' })
const stop = (page: Page) => page.getByRole('button', { name: 'Stop' })
// Only the chat's own items: a Reply can hold lists of its own.
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).locator('> li')
const reply = (page: Page) => messages(page).nth(1)
const step = (page: Page, title: string) => reply(page).getByRole('group', { name: title, exact: true })
const spinner = (page: Page) => reply(page).getByRole('status', { name: 'Running' })
const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })

const searched = 'Searched for "policy" · 5 documents'

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page) {
  await page.goto('/assistant')
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

async function ask(page: Page, question: string) {
  await box(page).fill(question)
  await box(page).press('Enter')
}

// Asks a Question and waits until its Reply is complete, when Stop gives way to Send: a slow Reply takes some seconds.
async function asked(page: Page, question: string) {
  await ask(page, question)
  await expect(send(page)).toBeVisible({ timeout: 15000 })
}

// Records the last Reply's parts each time they change, each as its kind and what it shows: a Step's title, or the
// text. Gives back what was recorded so far.
async function recordParts(page: Page) {
  await page.evaluate(() => {
    const seen: string[][] = []
    Object.assign(window, { seen })
    new MutationObserver(() => {
      const timeline = document.querySelectorAll('[aria-label="Messages"] > li')[1]?.firstElementChild
      const parts = [...(timeline?.children ?? [])].map((part) =>
        part.getAttribute('role') === 'group' ? `step: ${part.getAttribute('aria-label')}` : `text: ${part.textContent}`,
      )
      if (parts.length && JSON.stringify(parts) !== JSON.stringify(seen.at(-1))) seen.push(parts)
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
  })
  return () => page.evaluate(() => (window as unknown as { seen: string[][] }).seen)
}

test.afterEach(() => {
  for (const flag of [slowFlag, searchFailFlag]) rmSync(flag, { force: true })
})

test.describe('A step appears while it runs', () => {
  test('with replies streaming slowly, asking "research policy" shows "Searching for "policy"" with a spinner, which turns into what it found', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')

    await ask(page, 'research policy')

    await expect(step(page, 'Searching for "policy"').getByRole('status', { name: 'Running' })).toBeVisible()
    await expect(step(page, searched)).toBeVisible({ timeout: 15000 })
    await expect(step(page, searched).getByRole('status', { name: 'Running' })).toBeHidden()
  })
})

test.describe('Steps and text come in the order they happen', () => {
  test('with replies streaming slowly, "research policy" shows text, a step, another step, then more text, each below the one before, as they arrive', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')
    const seen = await recordParts(page)

    await asked(page, 'research policy')

    const answer =
      'text: I found 5 documents about "policy". The closest is Annual Leave Policy, which says: "How many days off you get each year and how to book them."'
    const states = await seen()
    expect(states).toContainEqual(['text: Let me look that up.', 'step: Searching for "policy"'])
    expect(states).toContainEqual(['text: Let me look that up.', `step: ${searched}`, 'step: Reading "Annual Leave Policy"'])
    expect(states).toContainEqual([
      'text: Let me look that up.',
      `step: ${searched}`,
      'step: Read "Annual Leave Policy"',
      'text: I found 5',
    ])
    expect(states.at(-1)).toEqual(['text: Let me look that up.', `step: ${searched}`, 'step: Read "Annual Leave Policy"', answer])
    const top = async (title: string) => (await step(page, title).boundingBox())!.y
    const textTop = async (text: string) => (await reply(page).getByText(text).boundingBox())!.y
    expect(await top(searched)).toBeGreaterThan(await textTop('Let me look that up.'))
    expect(await top('Read "Annual Leave Policy"')).toBeGreaterThan(await top(searched))
    expect(await textTop('I found 5 documents')).toBeGreaterThan(await top('Read "Annual Leave Policy"'))
  })
})

test.describe('Looking inside a step', () => {
  test('expanding "Searched for "policy" · 5 documents" lists the titles it found, and collapsing it hides them again', async ({
    page,
  }) => {
    await open(page)
    await asked(page, 'research policy')
    const toggle = step(page, searched).getByRole('button', { name: searched })
    await expect(step(page, searched).getByRole('listitem')).toHaveCount(0)

    await toggle.click()

    await expect(step(page, searched).getByRole('listitem')).toHaveText([
      'Annual Leave Policy',
      'Remote Working Policy',
      'Expenses Policy',
      'Travel Guidelines',
      'Data Protection Policy',
    ])

    await toggle.click()

    await expect(step(page, searched).getByRole('listitem')).toHaveCount(0)
    await expect(reply(page).getByText('Remote Working Policy')).toBeHidden()
  })
})

test.describe('A step finds nothing', () => {
  test('asking "research zzzz" shows the step "Searched for "zzzz" · no documents", and expanding it shows nothing found', async ({
    page,
  }) => {
    await open(page)

    await asked(page, 'research zzzz')

    const nothing = step(page, 'Searched for "zzzz" · no documents')
    await nothing.getByRole('button').click()
    await expect(nothing.getByText('Nothing found')).toBeVisible()
    await expect(nothing.getByRole('listitem')).toHaveCount(0)
    await expect(reply(page)).toContainText('I found no documents about "zzzz".')
  })
})

test.describe('A step fails', () => {
  test('while searching fails, "research policy" marks its step failed, "Search for "policy" failed", and the reply still finishes', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(searchFailFlag, '')

    await asked(page, 'research policy')

    const failed = step(page, 'Search for "policy" failed')
    await expect(failed.getByRole('img', { name: 'Failed' })).toBeVisible()
    await expect(reply(page)).toContainText('I could not look up "policy": the search failed.')
    await expect(reply(page).getByText(/Stopped|Response interrupted/)).toBeHidden()
    await expect(page.getByText('Something went wrong, try again')).toBeHidden()
  })
})

test.describe('Looking something up leaves the Workspace alone', () => {
  test('with the Workspace showing a search for "report", asking "research policy" leaves "report" there, and no Proposal appears', async ({
    page,
  }) => {
    await open(page)
    await asked(page, 'search for report')
    await expect(workspace(page).getByRole('searchbox', { name: 'Search' })).toHaveValue('report')

    await asked(page, 'research policy')

    await expect(messages(page).nth(3).getByRole('group', { name: searched })).toBeVisible()
    await expect(workspace(page).getByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(workspace(page).getByRole('alert')).toBeHidden()
  })
})

test.describe('Showing a search is unchanged', () => {
  test('asking "search for policy" opens Search for "policy" in the Workspace, and the reply shows no step', async ({
    page,
  }) => {
    await open(page)

    await asked(page, 'search for policy')

    await expect(workspace(page).getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(reply(page)).toHaveText('I found 5 documents for "policy".')
    await expect(reply(page).getByRole('group')).toHaveCount(0)
  })
})

test.describe('Stopped mid-step', () => {
  test('with replies streaming slowly, clicking Stop while a step of "research policy" runs leaves the reply as far as it came, "Stopped", with no spinner', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')
    await ask(page, 'research policy')
    await expect(step(page, 'Searching for "policy"').getByRole('status', { name: 'Running' })).toBeVisible()

    await stop(page).click()

    await expect(reply(page).getByText('Stopped')).toBeVisible()
    await expect(reply(page)).toContainText('Let me look that up.')
    await expect(step(page, 'Searching for "policy"')).toBeVisible()
    await expect(spinner(page)).toBeHidden()
    await expect(send(page)).toBeVisible()
  })
})
