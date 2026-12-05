import { expect, test, type Locator, type Page } from '@playwright/test'
import { setDevSwitch } from './devSwitches'

// Conversations you can come back to (assistant ticket 05).

const history = (page: Page) => page.getByRole('complementary', { name: 'History' })
const historyToggle = (page: Page) => history(page).getByRole('button', { name: 'History' })
const newConversation = (page: Page) => history(page).getByRole('link', { name: 'New conversation' })
const chat = (page: Page) => page.getByRole('region', { name: 'Chat' })
const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })
const workspaceToggle = (page: Page) => page.getByRole('button', { name: 'Workspace' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')
const searchBox = (page: Page) => workspace(page).getByRole('searchbox', { name: 'Search' })
const results = (page: Page) => workspace(page).getByRole('listitem')

// The address of a Conversation the API made.
const conversationUrl = /\/assistant\/[0-9a-f-]{36}$/

// What the fixture documents hold for these Queries (src/infrastructure/fixtureDocuments.ts), in order.
const policyTitles = [
  'Annual Leave Policy',
  'Remote Working Policy',
  'Expenses Policy',
  'Travel Guidelines',
  'Data Protection Policy',
]
const reportTitles = [
  'Annual Report 2025',
  'Quarterly Sales Report',
  'Incident Report: Website Outage',
  'Security Awareness Training',
  'Accessibility Statement',
]

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page, url = '/assistant') {
  await page.goto(url)
  await hydrated(page)
}

// Waits until React owns the server-rendered HTML of the page loaded last.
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

// Asks the first Question of a new Conversation, and gives back the Conversation's address once the page is at it.
async function start(page: Page, question: string) {
  await ask(page, question)
  await expect(page).toHaveURL(conversationUrl)
  return new URL(page.url()).pathname
}

// The link to the Conversation at this address in History.
const linkTo = (page: Page, address: string) => history(page).locator(`a[href="${address}"]`)

// The Workspace shows Search for this Query, with these results.
async function expectSearch(page: Page, query: string, titles: string[]) {
  await expect(searchBox(page)).toHaveValue(query)
  await expect(results(page)).toHaveText(titles.map((title) => new RegExp(title)))
}

const bounds = async (locator: Locator) => (await locator.boundingBox())!

test.describe('A new conversation gets its own address', () => {
  test('asking "search for policy" on /assistant moves to /assistant/<id>, and History lists it, titled "search for policy", marked current', async ({
    page,
  }) => {
    await open(page)

    const address = await start(page, 'search for policy')

    await expect(linkTo(page, address)).toHaveText('search for policy')
    await expect(linkTo(page, address)).toHaveAttribute('aria-current', 'page')
    await expect(history(page).locator('[aria-current="page"]')).toHaveCount(1)
    await expect(messages(page)).toHaveText(['search for policy', 'I found 5 documents for "policy".'])
  })

  test('the new address replaces /assistant, so Back does not return to the empty conversation', async ({ page }) => {
    await open(page, '/')
    await page.getByRole('navigation').getByRole('link', { name: 'Assistant' }).click()
    await page.waitForURL(/\/assistant$/)
    await hydrated(page)
    await start(page, 'hello')

    await page.goBack()

    await expect(page).toHaveURL(/\/$/)
  })
})

test.describe('Reloading a conversation', () => {
  test('after asking "search for policy", reloading shows the question and reply, and the Workspace shows "policy" and its results', async ({
    page,
  }) => {
    await open(page)
    const address = await start(page, 'search for policy')

    await page.reload()

    await expect(page).toHaveURL(address)
    await expect(messages(page)).toHaveText(['search for policy', 'I found 5 documents for "policy".'])
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expectSearch(page, 'policy', policyTitles)
  })
})

test.describe('Newest first', () => {
  test('with two conversations, the most recently started one is at the top of History', async ({ page }) => {
    await open(page)
    const policy = await start(page, 'search for policy')
    await newConversation(page).click()
    const report = await start(page, 'search for report')

    // Its own two, in History's order; other tests' Conversations may come between or above them.
    const own = history(page).locator(`a[href="${report}"], a[href="${policy}"]`)
    await expect(own).toHaveText(['search for report', 'search for policy'])
    expect(await own.evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual([report, policy])
  })
})

test.describe('Switching conversations', () => {
  test('clicking the "policy" conversation in History shows its messages, its Workspace with "policy", and its address', async ({
    page,
  }) => {
    await open(page)
    const policy = await start(page, 'search for policy')
    await newConversation(page).click()
    await start(page, 'search for report')
    await expectSearch(page, 'report', reportTitles)

    await linkTo(page, policy).click()

    await expect(page).toHaveURL(policy)
    await expect(messages(page)).toHaveText(['search for policy', 'I found 5 documents for "policy".'])
    await expectSearch(page, 'policy', policyTitles)
    await expect(linkTo(page, policy)).toHaveAttribute('aria-current', 'page')
  })
})

test.describe('Back and Forward', () => {
  test('after opening the "policy" conversation and then the "report" one, Back returns to "policy", and Forward to "report"', async ({
    page,
  }) => {
    await open(page)
    const policy = await start(page, 'search for policy')
    await newConversation(page).click()
    const report = await start(page, 'search for report')
    await linkTo(page, policy).click()
    await expectSearch(page, 'policy', policyTitles)
    await linkTo(page, report).click()
    await expectSearch(page, 'report', reportTitles)

    await page.goBack()

    await expect(page).toHaveURL(policy)
    await expect(messages(page)).toHaveText(['search for policy', 'I found 5 documents for "policy".'])
    await expectSearch(page, 'policy', policyTitles)

    await page.goForward()

    await expect(page).toHaveURL(report)
    await expect(messages(page)).toHaveText(['search for report', 'I found 5 documents for "report".'])
    await expectSearch(page, 'report', reportTitles)
  })
})

test.describe('Long titles', () => {
  test('a first question longer than 40 characters is titled with its first 40, ending with "…"', async ({ page }) => {
    await open(page)

    const address = await start(page, 'search for the remote working policy and the travel guidelines')

    await expect(linkTo(page, address)).toHaveText('search for the remote working policy and…')
  })
})

test.describe('New conversation', () => {
  test('clicking "New conversation" in a conversation goes to /assistant with an empty chat and an empty, collapsed Workspace, and adds nothing to History', async ({
    page,
  }) => {
    await open(page)
    const address = await start(page, 'search for policy')
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'true')
    // Other tests change History meanwhile, so this test watches its own requests: only a POST, PATCH or DELETE
    // changes Conversations, and it sends none.
    const changes: string[] = []
    page.on('request', (request) => {
      if (request.method() !== 'GET') changes.push(`${request.method()} ${request.url()}`)
    })

    await newConversation(page).click()

    await expect(page).toHaveURL(/\/assistant$/)
    await expect(messages(page)).toHaveCount(0)
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await workspaceToggle(page).click()
    await expect(workspace(page)).toContainText('Nothing in the Workspace yet')
    await expect(history(page).locator('[aria-current="page"]')).toHaveCount(0)
    await page.reload()
    await expect(linkTo(page, address)).toHaveText('search for policy')
    expect(changes).toEqual([])
  })
})

test.describe('Unknown conversation', () => {
  test('opening /assistant/nope says "Conversation not found", with a link that starts a new conversation', async ({
    page,
  }) => {
    await open(page, '/assistant/nope')

    await expect(page.getByRole('heading', { name: 'Conversation not found' })).toBeVisible()
    await expect(chat(page)).toBeHidden()

    await page.getByRole('link', { name: 'Start a new conversation' }).click()

    await expect(page).toHaveURL(/\/assistant$/)
    await expect(box(page)).toBeVisible()
    await expect(messages(page)).toHaveCount(0)
  })
})

test.describe('A conversation fails to load', () => {
  test('when loading "hello" fails, it says "Couldn\'t load this conversation" with Retry; once loading works, Retry shows it', async ({
    page,
  }) => {
    await open(page)
    const address = await start(page, 'hello')
    // Only this Conversation fails to load, so History loads and its Retry is the only one.
    const loading = `**/api/assistant${address.replace('/assistant', '/conversations')}`
    await page.route(loading, (route) => route.fulfill({ status: 500 }))
    await open(page, address)

    await expect(page.getByRole('heading', { name: "Couldn't load this conversation" })).toBeVisible()
    await expect(chat(page)).toBeHidden()

    await page.unroute(loading)
    await page.getByRole('button', { name: 'Retry' }).click()

    await expect(messages(page)).toHaveText(['hello', 'I can search the documents for you. Try "search for policy".'])
  })
})

test.describe('Collapsing History', () => {
  test('collapsing History gives the chat its space, and the toggle brings History back', async ({ page }) => {
    await open(page)
    await expect(historyToggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(newConversation(page)).toBeVisible()
    const chatBefore = await bounds(chat(page))

    await historyToggle(page).click()

    await expect(historyToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(newConversation(page)).toBeHidden()
    await expect.poll(async () => (await bounds(chat(page))).width).toBeGreaterThan(chatBefore.width + 100)

    await historyToggle(page).click()

    await expect(historyToggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(newConversation(page)).toBeVisible()
    await expect.poll(async () => (await bounds(chat(page))).width).toBe(chatBefore.width)
  })
})

test.describe('History fails to load', () => {
  test('while the API fails, History says "Couldn\'t load conversations" with Retry; once it is back, Retry and the chat work', async ({
    page,
  }) => {
    await setDevSwitch(page, 'assistant.fails', true)
    await open(page)

    await expect(history(page)).toContainText("Couldn't load conversations")
    await expect(box(page)).toBeVisible()

    await setDevSwitch(page, 'assistant.fails', false)
    await history(page).getByRole('button', { name: 'Retry' }).click()

    await expect(history(page)).not.toContainText("Couldn't load conversations")
    await expect(history(page).getByRole('button', { name: 'Retry' })).toBeHidden()
    const address = await start(page, 'hello')
    await expect(messages(page)).toHaveText(['hello', 'I can search the documents for you. Try "search for policy".'])
    await expect(linkTo(page, address)).toHaveText('hello')
  })
})

