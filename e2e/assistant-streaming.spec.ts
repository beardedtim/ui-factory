import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// Streaming replies (assistant ticket 07).

// While these files exist in the repo root, every Question fails, each Event of the stream comes 300 milliseconds
// after the one before, or the stream breaks halfway through the Reply (see src/features/assistant.server.ts).
const failFlag = join(import.meta.dirname, '..', '.assistant-fails')
const slowFlag = join(import.meta.dirname, '..', '.assistant-slow')
const dropsFlag = join(import.meta.dirname, '..', '.assistant-drops')

const reply = 'I can search the documents for you. Try "search for policy".'

const chat = (page: Page) => page.getByRole('region', { name: 'Chat' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const send = (page: Page) => page.getByRole('button', { name: 'Send' })
const stop = (page: Page) => page.getByRole('button', { name: 'Stop' })
const retry = (page: Page) => chat(page).getByRole('button', { name: 'Retry' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')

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

// Records what the chat and the Workspace show each time the page changes: the first Reply's text, and how many
// results the Workspace lists. Gives back what was recorded so far.
async function recordChanges(page: Page) {
  await page.evaluate(() => {
    const seen: { reply: string; results: number }[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => {
      const reply = document.querySelectorAll('[aria-label="Messages"] > li')[1]?.textContent?.trim() ?? ''
      const results = document.querySelectorAll('section[aria-label="Workspace"] li').length
      const last = seen.at(-1)
      if (reply && (last?.reply !== reply || last.results !== results)) seen.push({ reply, results })
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
  return () => page.evaluate(() => (window as unknown as { seen: { reply: string; results: number }[] }).seen)
}

test.afterEach(() => {
  for (const flag of [failFlag, slowFlag, dropsFlag]) rmSync(flag, { force: true })
})

test.describe('Text streams in', () => {
  test('with replies streaming slowly, asking "hello" shows the reply a few words at a time until it is complete', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')
    const seen = await recordChanges(page)

    await ask(page, 'hello')

    await expect(stop(page)).toBeVisible()
    await expect(messages(page)).toHaveText(['hello', reply])
    await expect(send(page)).toBeVisible()
    expect((await seen()).map(({ reply }) => reply)).toEqual([
      'I can search',
      'I can search the documents for',
      'I can search the documents for you. Try "search',
      reply,
    ])
  })
})

test.describe('The Workspace changes mid-reply', () => {
  test('with replies streaming slowly, asking "search for policy" shows the "policy" results while the reply is still appearing', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')
    const seen = await recordChanges(page)

    await ask(page, 'search for policy')

    await expect(messages(page)).toHaveText(['search for policy', 'I found 5 documents for "policy".'])
    expect(await seen()).toEqual([
      { reply: 'I found 5', results: 0 },
      { reply: 'I found 5', results: 5 },
      { reply: 'I found 5 documents for "policy".', results: 5 },
    ])
    await expect(page.getByRole('region', { name: 'Workspace' }).getByRole('searchbox', { name: 'Search' })).toHaveValue(
      'policy',
    )
  })
})

test.describe('Stopping a reply', () => {
  test('clicking Stop while "hello" streams cancels it: the reply stays where it was, marked "Stopped", and Send is back', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')
    await ask(page, 'hello')
    // Checks on every frame, so Stop is clicked as soon as the first words show, well before the reply is complete.
    await page.waitForFunction(() =>
      document.querySelectorAll('[aria-label="Messages"] > li')[1]?.textContent?.startsWith('I can search'),
    )
    const cancelled = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/questions'))

    await stop(page).click()

    await cancelled
    await expect(messages(page).last()).toHaveText(/^I can search.*Stopped$/)
    const stoppedAt = await messages(page).last().textContent()
    expect(stoppedAt).not.toContain(reply)
    await expect(stop(page)).toBeHidden()
    await expect(send(page)).toBeVisible()
    await expect(retry(page)).toBeHidden()
    // Nothing more of the reply arrives.
    await page.waitForTimeout(1500)
    await expect(messages(page).last()).toHaveText(stoppedAt!)
  })
})

test.describe('The stream drops', () => {
  test('when the stream breaks after part of "hello"\'s reply, the partial reply stays, marked "Response interrupted", with Retry', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(dropsFlag, '')

    await ask(page, 'hello')

    await expect(messages(page)).toHaveText(['hello', 'I can search the documents forResponse interrupted'])
    await expect(retry(page)).toBeVisible()
    await expect(chat(page).getByText('Something went wrong, try again')).toBeHidden()
    await expect(send(page)).toBeVisible()
  })

  test('once the stream works again, Retry asks "hello" again and shows the full reply', async ({ page }) => {
    await open(page)
    writeFileSync(dropsFlag, '')
    await ask(page, 'hello')
    await expect(retry(page)).toBeVisible()
    rmSync(dropsFlag)

    await retry(page).click()

    await expect(messages(page)).toHaveText(['hello', reply])
    await expect(chat(page).getByText('Response interrupted')).toBeHidden()
    await expect(retry(page)).toBeHidden()
  })
})

test.describe('Nothing arrived', () => {
  test('when the request fails before any reply arrives, "Something went wrong, try again" shows with Retry, as before', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(failFlag, '')

    await ask(page, 'hello')

    await expect(chat(page).getByText('Something went wrong, try again')).toBeVisible()
    await expect(retry(page)).toBeVisible()
    await expect(messages(page)).toHaveText(['hello'])
    await expect(chat(page).getByText('Response interrupted')).toBeHidden()
  })
})
