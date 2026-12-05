import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// The assistant shows its thinking (assistant-engine ticket 02).

// While this file exists in the repo root, each Event of the stream comes 300 milliseconds after the one before (see
// src/features/assistant.server.ts).
const slowFlag = join(import.meta.dirname, '..', '.assistant-slow')

const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const send = (page: Page) => page.getByRole('button', { name: 'Send' })
const stop = (page: Page) => page.getByRole('button', { name: 'Stop' })
// Only the chat's own items: a Reply can hold lists of its own.
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).locator('> li')
const reply = (page: Page) => messages(page).nth(1)
const part = (page: Page, title: string) => reply(page).getByRole('group', { name: title, exact: true })
const spinner = (page: Page) => reply(page).getByRole('status', { name: 'Running' })

const firstThoughts =
  'The user wants me to think before I answer. I should look up the policies first, then say which matters most.'
const secondThoughts = 'Which of them is closest? Annual Leave Policy comes first, so I will name that one.'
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
  await expect(send(page)).toBeVisible({ timeout: 20000 })
}

// Records the last Reply's parts each time they change, each as what it shows: a Step's or Thinking's title, or the
// text. Gives back what was recorded so far.
async function recordParts(page: Page) {
  await page.evaluate(() => {
    const seen: string[][] = []
    Object.assign(window, { seen })
    new MutationObserver(() => {
      const timeline = document.querySelectorAll('[aria-label="Messages"] > li')[1]?.firstElementChild
      const parts = [...(timeline?.children ?? [])].map((part) =>
        part.getAttribute('role') === 'group' ? `${part.getAttribute('aria-label')}` : `text: ${part.textContent}`,
      )
      if (parts.length && JSON.stringify(parts) !== JSON.stringify(seen.at(-1))) seen.push(parts)
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
  })
  return () => page.evaluate(() => (window as unknown as { seen: string[][] }).seen)
}

test.afterEach(() => rmSync(slowFlag, { force: true }))

test.describe('Thinking streams', () => {
  test('with replies streaming slowly, asking "think first" shows "Thinking…" with a spinner, open, its text growing as it is written', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')

    await ask(page, 'think first')

    const thinking = part(page, 'Thinking…')
    await expect(thinking.getByRole('status', { name: 'Running' })).toBeVisible({ timeout: 5000 })
    await expect(thinking).toContainText('The user wants')
    await expect(thinking).not.toContainText('look up the policies')
    await expect(thinking).toContainText('look up the policies', { timeout: 5000 })
  })
})

test.describe('Thinking collapses once the Reply moves on', () => {
  test('with replies streaming slowly, once the step of "think first" starts the thinking reads "Thought", collapsed', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')

    await ask(page, 'think first')
    await expect(part(page, 'Searching for "policy"')).toBeVisible({ timeout: 10000 })

    const thought = part(page, 'Thought')
    await expect(thought.getByRole('button', { name: 'Thought' })).toHaveAttribute('aria-expanded', 'false')
    await expect(thought.getByRole('status', { name: 'Running' })).toBeHidden()
    await expect(reply(page).getByText(firstThoughts)).toBeHidden()
  })
})

test.describe('Reading the thinking afterwards', () => {
  test('expanding a "Thought" shows its full thinking, and collapsing it hides it again', async ({ page }) => {
    await open(page)
    await asked(page, 'think first')
    const toggle = part(page, 'Thought').first().getByRole('button', { name: 'Thought' })

    await toggle.click()

    await expect(reply(page).getByText(firstThoughts)).toBeVisible()

    await toggle.click()

    await expect(reply(page).getByText(firstThoughts)).toBeHidden()
  })
})

test.describe('Thinking anywhere in the timeline', () => {
  test('with replies streaming slowly, "think first" shows thinking, a step, text, more thinking and more text, each in the order it came', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')
    const seen = await recordParts(page)

    await asked(page, 'think first')

    const states = await seen()
    expect(states).toContainEqual(['Thinking…'])
    expect(states).toContainEqual(['Thought', 'Searching for "policy"'])
    expect(states).toContainEqual(['Thought', searched, 'text: I found 5 documents about "policy".', 'Thinking…'])
    expect(states.at(-1)).toEqual([
      'Thought',
      searched,
      'text: I found 5 documents about "policy".',
      'Thought',
      'text: The closest is Annual Leave Policy.',
    ])
    const [first, second] = await part(page, 'Thought').all()
    await second.getByRole('button').click()
    await expect(second).toContainText(secondThoughts)
    const top = async (locator: ReturnType<typeof part>) => (await locator.boundingBox())!.y
    expect(await top(part(page, searched))).toBeGreaterThan(await top(first))
    expect(await top(reply(page).getByText('I found 5 documents'))).toBeGreaterThan(await top(part(page, searched)))
    expect(await top(second)).toBeGreaterThan(await top(reply(page).getByText('I found 5 documents')))
    expect(await top(reply(page).getByText('The closest is'))).toBeGreaterThan(await top(second))
  })
})

test.describe('Stopped while thinking', () => {
  test('with replies streaming slowly, clicking Stop while "think first" thinks marks the Reply "Stopped", and its thinking keeps what came, with no spinner', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(slowFlag, '')
    await ask(page, 'think first')
    await expect(part(page, 'Thinking…')).toContainText('The user wants', { timeout: 5000 })

    await stop(page).click()

    await expect(reply(page).getByText('Stopped')).toBeVisible()
    await expect(spinner(page)).toBeHidden()
    await part(page, 'Thought').getByRole('button').click()
    await expect(part(page, 'Thought')).toContainText('The user wants')
    await expect(part(page, 'Searching for "policy"')).toBeHidden()
    await expect(send(page)).toBeVisible()
  })
})

test.describe('A Reply without thinking', () => {
  test('asking "hello" shows the Reply as before, with no thinking part', async ({ page }) => {
    await open(page)

    await asked(page, 'hello')

    await expect(reply(page)).toHaveText('I can search the documents for you. Try "search for policy".')
    await expect(reply(page).getByRole('group')).toHaveCount(0)
  })
})
