import { createServer } from 'node:http'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { servers, startOtherAssistant, type OtherAssistant } from './servers'
import { setDevSwitch } from './devSwitches'

// Asking the assistant (assistant ticket 01).

const reply = 'I can search the documents for you. Try "search for policy".'

const chat = (page: Page) => page.getByRole('region', { name: 'Chat' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const stop = (page: Page) => page.getByRole('button', { name: 'Stop' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')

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
    await setDevSwitch(page, 'assistant.fails', true)

    await ask(page, 'hello')

    await expect(chat(page).getByText('Something went wrong, try again')).toBeVisible()
    await expect(chat(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await expect(messages(page)).toHaveText(['hello'])
  })

  test('once the API works again, Retry asks "hello" again and shows the reply, without a second "hello"', async ({
    page,
  }) => {
    await open(page)
    await setDevSwitch(page, 'assistant.fails', true)
    await ask(page, 'hello')
    await expect(chat(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await setDevSwitch(page, 'assistant.fails', false)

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
  let other: OtherAssistant

  // Another server that speaks the same Events, and lets this app's pages call it.
  test.beforeAll(async () => {
    const api = createServer((request, response) => {
      const cors = {
        'access-control-allow-origin': other.url,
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
    other = await startOtherAssistant(api)
  })

  test.afterAll(() => other.stop())

  test('with the base URL setting pointing at another server, the reply comes from that server', async ({ page }) => {
    await open(page, `${other.url}/assistant`)

    const [response] = await Promise.all([
      page.waitForResponse((response) => response.request().method() === 'POST'),
      ask(page, 'hello'),
    ])

    expect(response.url()).toBe(`${other.assistantApiUrl}/questions`)
    await expect(messages(page)).toHaveText(['hello', otherReply])
  })
})
