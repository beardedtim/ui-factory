import { createServer, type Server } from 'node:http'
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { otherAssistantPort, servers } from './servers'

// Asking the assistant (assistant ticket 01).

// Every Question fails / streams its Reply slowly while these files exist in the repo root (see
// src/features/assistant.server.ts).
const failFlag = join(import.meta.dirname, '..', '.assistant-fails')
const slowFlag = join(import.meta.dirname, '..', '.assistant-slow')

const reply = 'I can search the documents for you. Try "search for policy".'

const history = (page: Page) => page.getByRole('complementary', { name: 'History' })
const chat = (page: Page) => page.getByRole('region', { name: 'Chat' })
const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })
const workspaceToggle = (page: Page) => page.getByRole('button', { name: 'Workspace' })
const handle = (page: Page) => page.getByRole('separator')
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const send = (page: Page) => page.getByRole('button', { name: 'Send' })
const stop = (page: Page) => page.getByRole('button', { name: 'Stop' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')
const thinking = (page: Page) => chat(page).getByRole('status')

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page, url = '/assistant') {
  await page.goto(url)
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

async function ask(page: Page, question: string) {
  await box(page).fill(question)
  await box(page).press('Enter')
}

const bounds = async (locator: Locator) => (await locator.boundingBox())!

test.afterEach(() => {
  rmSync(failFlag, { force: true })
  rmSync(slowFlag, { force: true })
})

test.describe('The Assistant layout', () => {
  test('shows History saying "No conversations yet", the chat with a message box and Send, and a collapsed Workspace', async ({
    page,
  }) => {
    // Other specs leave Conversations in the mock's memory, so this one sees none.
    await page.route('**/api/assistant/conversations', (route) => route.fulfill({ json: [] }))
    await open(page)

    await expect(history(page)).toContainText('No conversations yet')
    await expect(box(page)).toBeVisible()
    await expect(box(page)).toHaveValue('')
    await expect(send(page)).toBeDisabled()
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByText('Nothing in the Workspace yet')).toBeHidden()
    const [historyBox, chatBox, toggleBox] = await Promise.all(
      [history(page), chat(page), workspaceToggle(page)].map((locator) => bounds(locator)),
    )
    expect(historyBox.x).toBeLessThan(chatBox.x)
    expect(chatBox.x).toBeLessThan(toggleBox.x)
  })

  test('expanding the Workspace shows "Nothing in the Workspace yet" next to the chat, with a handle that resizes the two', async ({
    page,
  }) => {
    await open(page)

    await workspaceToggle(page).click()

    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(workspace(page)).toContainText('Nothing in the Workspace yet')
    const chatBefore = await bounds(chat(page))
    const workspaceBefore = await bounds(workspace(page))
    expect(chatBefore.x).toBeLessThan(workspaceBefore.x)

    const handleBox = await bounds(handle(page))
    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(handleBox.x - 150, handleBox.y + handleBox.height / 2, { steps: 10 })
    await page.mouse.up()

    await expect.poll(async () => (await bounds(chat(page))).width).toBeLessThan(chatBefore.width - 100)
    expect((await bounds(workspace(page))).width).toBeGreaterThan(workspaceBefore.width + 100)
  })

  test('collapsing the Workspace again hides it', async ({ page }) => {
    await open(page)
    await workspaceToggle(page).click()
    await expect(page.getByText('Nothing in the Workspace yet')).toBeVisible()

    await workspaceToggle(page).click()

    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByText('Nothing in the Workspace yet')).toBeHidden()
  })
})

test.describe('Asking a question', () => {
  test('typing "hello" and pressing Enter shows "hello" on the right, then the reply on the left', async ({ page }) => {
    await open(page)

    await ask(page, 'hello')

    await expect(messages(page)).toHaveText(['hello', reply])
    const [question, answer] = [await bounds(messages(page).first()), await bounds(messages(page).last())]
    expect(question.x + question.width).toBeGreaterThan(answer.x + answer.width)
    expect(question.x).toBeGreaterThan(answer.x)
    await expect(box(page)).toHaveValue('')
  })

  test('"Assistant is thinking…" shows, and Send shows as Stop, until the reply arrives', async ({ page }) => {
    await open(page)
    writeFileSync(slowFlag, '')

    await ask(page, 'hello')

    await expect(thinking(page)).toHaveText('Assistant is thinking…')
    await expect(stop(page)).toBeVisible()
    await expect(send(page)).toBeHidden()
    await expect(messages(page)).toHaveText(['hello', reply])
    await expect(thinking(page)).toHaveText('')
    await expect(stop(page)).toBeHidden()
    await box(page).fill('hi again')
    await expect(send(page)).toBeEnabled()
  })
})

test.describe('Send with an empty box', () => {
  test('Send is disabled for an empty box or only spaces, and pressing Enter sends nothing', async ({ page }) => {
    await open(page)
    await expect(send(page)).toBeDisabled()

    await box(page).fill('   ')
    await box(page).press('Enter')

    await expect(send(page)).toBeDisabled()
    await page.waitForTimeout(500)
    await expect(messages(page)).toHaveCount(0)
  })
})

test.describe('Several questions', () => {
  test('asking "hi again" after "hello" shows both questions and replies in order, the newest in view', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1200, height: 360 })
    await open(page)
    await ask(page, 'hello')
    await expect(messages(page)).toHaveText(['hello', reply])
    await expect(stop(page)).toBeHidden()

    await ask(page, 'hi again')

    await expect(messages(page)).toHaveText(['hello', reply, 'hi again', reply])
    await expect(messages(page).last()).toBeInViewport()
  })
})

test.describe('The assistant fails', () => {
  test('asking "hello" while the API fails keeps the message and shows "Something went wrong, try again" with Retry', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(failFlag, '')

    await ask(page, 'hello')

    await expect(chat(page).getByText('Something went wrong, try again')).toBeVisible()
    await expect(chat(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await expect(messages(page)).toHaveText(['hello'])
  })

  test('once the API works again, Retry asks "hello" again and shows the reply, without a second "hello"', async ({
    page,
  }) => {
    await open(page)
    writeFileSync(failFlag, '')
    await ask(page, 'hello')
    await expect(chat(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    rmSync(failFlag)

    await chat(page).getByRole('button', { name: 'Retry' }).click()

    await expect(messages(page)).toHaveText(['hello', reply])
    await expect(chat(page).getByText('Something went wrong, try again')).toBeHidden()
  })
})

test.describe('The mock answers over the real seam', () => {
  test('with the base URL setting at its default, the reply comes from the mock as a stream of events', async ({
    page,
  }) => {
    await open(page)

    const [response] = await Promise.all([
      page.waitForResponse((response) => response.request().method() === 'POST'),
      ask(page, 'hello'),
    ])

    expect(response.url()).toBe(`${servers.all.url}/api/assistant/questions`)
    expect(response.headers()['content-type']).toBe('text/event-stream')
    expect(response.request().postDataJSON()).toEqual({ question: 'hello' })
    const body = await response.text()
    expect(body).toMatch(/^event: conversation\.start\ndata: \{"id":"[^"]+","title":"hello"\}\n\n/)
    expect(body).toMatch(/event: message\.start\ndata: \{"id":"[^"]+"\}\n\n/)
    expect(body).toContain(`event: text.delta\ndata: ${JSON.stringify({ text: 'I can search ' })}\n\n`)
    const pieces = [...body.matchAll(/event: text\.delta\ndata: (.*)\n\n/g)].map(([, data]) => JSON.parse(data).text)
    expect(pieces.join('')).toBe(reply)
    expect(body).toMatch(/event: message\.end\ndata: \{\}\n\n$/)
    await expect(messages(page)).toHaveText(['hello', reply])
  })
})

test.describe('Pointing at another assistant', () => {
  const otherReply = 'Hello from the other assistant.'
  let other: Server

  // Another server that speaks the same Events, and lets this app's pages call it.
  test.beforeAll(async () => {
    other = createServer((request, response) => {
      const cors = {
        'access-control-allow-origin': servers.otherAssistant.url,
        'access-control-allow-headers': 'content-type',
      }
      if (request.method === 'OPTIONS') return void response.writeHead(204, cors).end()
      if (request.method !== 'POST' || request.url !== '/assistant/questions') return void response.writeHead(404).end()
      response.writeHead(200, { ...cors, 'content-type': 'text/event-stream' })
      response.end(
        'event: message.start\ndata: {"id":"other-1"}\n\n' +
          'event: some.future.event\ndata: {"anything":true}\n\n' +
          `event: text.delta\ndata: ${JSON.stringify({ text: otherReply })}\n\n` +
          'event: message.end\ndata: {}\n\n',
      )
    })
    await new Promise<void>((resolve) => other.listen(otherAssistantPort, resolve))
  })

  test.afterAll(() => new Promise<void>((resolve) => other.close(() => resolve())))

  test('with the base URL setting pointing at another server, the reply comes from that server', async ({ page }) => {
    await open(page, `${servers.otherAssistant.url}/assistant`)

    const [response] = await Promise.all([
      page.waitForResponse((response) => response.request().method() === 'POST'),
      ask(page, 'hello'),
    ])

    expect(response.url()).toBe(`${servers.otherAssistant.assistantApiUrl}/questions`)
    await expect(messages(page)).toHaveText(['hello', otherReply])
  })
})
