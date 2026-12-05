import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// Markdown replies (assistant ticket 08).

// While this file exists in the repo root, each Event of the stream comes 300 milliseconds after the one before (see
// src/features/assistant.server.ts).
const slowFlag = join(import.meta.dirname, '..', '.assistant-slow')

const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const send = (page: Page) => page.getByRole('button', { name: 'Send' })
// The chat messages themselves, not the list items inside a formatted Reply.
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).locator('> li')
const reply = (page: Page) => messages(page).nth(1)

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

// Records the Reply's visible text each time the page changes. Gives back what was recorded so far.
async function recordReply(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => {
      const reply = (document.querySelectorAll('[aria-label="Messages"] > li')[1] as HTMLElement | undefined)?.innerText
      if (reply && seen.at(-1) !== reply) seen.push(reply)
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
  return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen)
}

// Checks that the Reply shows every element of the "show me formatting" sample, formatted.
async function expectFormatted(page: Page) {
  const answer = reply(page)
  await expect(answer.getByRole('heading', { level: 1, name: 'Formatting sample' })).toBeVisible()
  await expect(answer.getByRole('strong')).toHaveText('bold text')
  await expect(answer.getByRole('emphasis')).toHaveText('italic text')
  await expect(answer.getByRole('list').first().getByRole('listitem')).toHaveText(['First bullet', 'Second bullet'])
  await expect(answer.locator('ul')).toHaveCount(1)
  await expect(answer.getByRole('list').last().getByRole('listitem')).toHaveText(['First step', 'Second step'])
  await expect(answer.locator('ol')).toHaveCount(1)
  await expect(answer.getByRole('code')).toHaveText(['inline code', "const greeting = 'hello'"])
  await expect(answer.locator('pre').getByRole('code')).toHaveText("const greeting = 'hello'")
  await expect(answer.getByRole('table').getByRole('columnheader')).toHaveText(['Element', 'Written as'])
  await expect(answer.getByRole('table').getByRole('cell')).toHaveText([
    'Bold',
    'Two asterisks',
    'Code',
    'Backticks',
  ])
  await expect(answer.getByRole('link', { name: 'CommonMark help' })).toBeVisible()
  await expect(answer).not.toContainText(/\*|`|\||#|\]\(/)
}

test.afterEach(() => rmSync(slowFlag, { force: true }))

test.describe('Formatted reply', () => {
  test('asking "show me formatting" shows a heading, bold and italic text, both lists, inline code, a code block, a table and a link, all formatted', async ({
    page,
  }) => {
    await open(page)

    await ask(page, 'show me formatting')

    await expectFormatted(page)
  })
})

test.describe('Links', () => {
  test('a link in a reply opens in a new tab, and cannot reach back to the app', async ({ page, context }) => {
    await context.route('https://commonmark.org/**', (route) => route.fulfill({ body: 'CommonMark help' }))
    await open(page)
    await ask(page, 'show me formatting')
    const link = reply(page).getByRole('link', { name: 'CommonMark help' })
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    const opened = context.waitForEvent('page')

    await link.click()

    const tab = await opened
    await expect(tab).toHaveURL('https://commonmark.org/help/')
    expect(await tab.evaluate(() => window.opener)).toBeNull()
    await expect(page).toHaveURL(/\/assistant/)
  })
})

test.describe('Raw HTML is not run', () => {
  test('asking "show me html" shows the tags as plain text, and nothing runs', async ({ page }) => {
    const dialogs: string[] = []
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message())
      void dialog.dismiss()
    })
    await open(page)

    await ask(page, 'show me html')

    await expect(reply(page)).toHaveText('Here is some HTML: <b>bold</b><script>alert(1)</script>')
    await expect(reply(page).locator('b, script')).toHaveCount(0)
    await expect(send(page)).toBeVisible()
    expect(dialogs).toEqual([])
  })
})

test.describe('Formatting while streaming', () => {
  test('with replies streaming slowly, "show me formatting" is formatted as it appears, with no raw markdown symbols at any point', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')
    const seen = await recordReply(page)

    await ask(page, 'show me formatting')

    await expect(send(page)).toBeVisible({ timeout: 30_000 })
    await expectFormatted(page)
    const steps = await seen()
    expect(steps.length).toBeGreaterThan(10)
    expect(steps.filter((text) => /\*|`|\||#|\]\(/.test(text))).toEqual([])
  })
})

test.describe("The user's own messages", () => {
  test('sending "**not bold**" shows it exactly as typed, not formatted', async ({ page }) => {
    await open(page)

    await ask(page, '**not bold**')

    await expect(messages(page).first()).toHaveText('**not bold**')
    await expect(messages(page).first().getByRole('strong')).toHaveCount(0)
  })
})
