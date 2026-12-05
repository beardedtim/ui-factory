// Records the browser-visible Manual Test Steps 2-8 of assistant-engine ticket 05 against the real Ollama engine. Needs
// Ollama running at http://localhost:11434 with gemma4:12b pulled. Run from the repo root, with nothing else on port
// 3100 and no other dev server of this checkout:
//   node .verification/assistant-engine/05-real-model-looks-up-and-shows-searches/record.mjs
// A real model's words and lookups differ on every run: each step waits for what the Reply must show (a Step, a search
// in the Workspace, a Proposal), never for exact wording, and logs what the model did.
import { spawn } from 'node:child_process'
import * as v from '../../assistant/lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const { record, finish, shot } = v.recorder(dir)
// A real model is slow: loading it, thinking, looking up, then answering.
const slowly = { timeout: 180000 }
const reply = (page, turn) => v.messages(page).nth(turn * 2 + 1)
const query = (page) => v.workspace(page).getByRole('searchbox', { name: 'Search' })
const results = (page) => v.workspace(page).getByRole('listitem')
const notice = (page) => v.workspace(page).getByRole('alert')
// A Reply's Steps that looked something up, done or failed.
const lookups = (page, turn) => reply(page, turn).getByRole('group', { name: /^Searched for "/ })
const failedLookups = (page, turn) => reply(page, turn).getByRole('group', { name: /^Search for ".*" failed$/ })

// The app's dev server (the `vite dev` that `task dev` runs) on port 3100, with the Ollama engine and gemma4:12b, the
// model these steps were recorded with (the default, ministral-3:14b, does not think).
async function startServer() {
  v.flags.forEach(v.clearFlag)
  const inherited = { ...process.env }
  for (const setting of ['ASSISTANT_ENGINE', 'OLLAMA_URL', 'OLLAMA_MODEL']) delete inherited[setting]
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
    env: { ...inherited, ASSISTANT_ENGINE: 'ollama', OLLAMA_MODEL: 'gemma4:12b' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  console.log('-- dev server with ASSISTANT_ENGINE=ollama OLLAMA_MODEL=gemma4:12b')
  return { stop: async () => (server.kill(), await exited) }
}

// What each Reply shows, part by part, in order: a Thinking's or Step's title, or the text, cut short.
const timelines = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[aria-label="Messages"] > li')]
      .filter((_, index) => index % 2 === 1)
      .map((reply) =>
        [...(reply.firstElementChild?.children ?? [])].map((part) =>
          part.getAttribute('role') === 'group'
            ? `[${part.getAttribute('aria-label')}]`
            : `[text] ${part.textContent.replace(/\s+/g, ' ').slice(0, 160)}`,
        ),
      ),
  )
const logTimeline = (label, parts) => console.log(`${label}:\n${parts.map((part) => `   ${part}`).join('\n')}`)

// Asks a Question and waits until its Reply is complete, when Send is back.
async function asked(page, question) {
  const count = await v.messages(page).count()
  await v.ask(page, question)
  await expect(v.messages(page)).toHaveCount(count + 2, slowly)
  await expect(v.send(page)).toBeVisible(slowly)
}

let server
let address
let live
let shownQuery

try {
  server = await startServer()

  await record('1-looks-up-to-answer', async (page) => {
    await asked(page, 'what does our travel policy say?')
    await expect(lookups(page, 0).first()).toBeVisible()
    await expect(query(page)).toHaveCount(0)
    address = new URL(page.url()).pathname
    const [timeline] = await timelines(page)
    logTimeline(`1: ${await lookups(page, 0).count()} lookup(s), Workspace empty`, timeline)
    if (!timeline.at(-1).startsWith('[text] ')) throw new Error('Expected the Reply to end in text')
    await shot(page, '1a-lookups')
    await lookups(page, 0).first().getByRole('button').click()
    await expect(lookups(page, 0).first().getByRole('listitem').first()).toBeVisible()
    await shot(page, '1b-step-expanded')
  })

  await record(
    '2-shows-a-search',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(2, slowly)
      await asked(page, 'show me the reports')
      await expect(query(page)).not.toHaveValue('', slowly)
      await expect(results(page).first()).toBeVisible()
      shownQuery = await query(page).inputValue()
      console.log(`2: the Workspace shows Search for "${shownQuery}", ${await results(page).count()} results`)
      logTimeline('2: the Reply', (await timelines(page))[1])
      await shot(page, '2-search-shown')
    },
    { path: address },
  )

  await record(
    '3-what-am-i-looking-at',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(4, slowly)
      await asked(page, 'what am I looking at?')
      await expect(reply(page, 2)).toContainText(new RegExp(shownQuery, 'i'))
      logTimeline('3: the Reply', (await timelines(page))[2])
      await shot(page, '3-looking-at')
    },
    { path: address },
  )

  await record(
    '4-follow-up',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(6, slowly)
      await asked(page, 'which of those is newest?')
      // The documents have no dates, so the model may name the Annual Report 2025 (the only year in a title), or say
      // it cannot tell: either way it answers about the reports it found before, logged here, not checked word for word.
      const [answer] = (await timelines(page))[3].slice(-1)
      if (!answer.startsWith('[text] ')) throw new Error('Expected the Reply to end in text')
      const named = /Annual Report 2025|Quarterly Sales Report|Incident Report/.test(answer)
      logTimeline(`4: the Reply (${named ? 'names a report' : 'names no report'})`, (await timelines(page))[3])
      await shot(page, '4-newest')
    },
    { path: address },
  )

  await record(
    '5-proposal-after-an-edit',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(8, slowly)
      await v.ask(page, 'show me the policies')
      const edited = page.waitForResponse((response) => response.request().method() === 'PUT')
      await query(page).fill('audit')
      await edited
      await expect(v.send(page)).toBeVisible(slowly)
      await expect(notice(page)).toBeVisible()
      await expect(notice(page).getByRole('button', { name: 'Apply' })).toBeVisible()
      await expect(notice(page).getByRole('button', { name: 'Dismiss' })).toBeVisible()
      await expect(query(page)).toHaveValue('audit')
      console.log(`5: the Proposal: ${(await notice(page).innerText()).replace(/\s+/g, ' ')}`)
      await shot(page, '5-proposal')
      await notice(page).getByRole('button', { name: 'Apply' }).click()
      await expect(notice(page)).toHaveCount(0)
      await expect(query(page)).not.toHaveValue('audit')
      shownQuery = await query(page).inputValue()
    },
    { path: address },
  )

  await record(
    '6-reload',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(10, slowly)
      live = await timelines(page)
      await page.waitForTimeout(800)
      await v.open(page, address)
      await expect(v.messages(page)).toHaveCount(10, slowly)
      const reloaded = await timelines(page)
      reloaded.forEach((parts, index) => logTimeline(`6: after reload, Reply ${index + 1}`, parts))
      if (JSON.stringify(reloaded) !== JSON.stringify(live)) throw new Error('Reloaded timelines differ from live')
      await expect(query(page)).toHaveValue(shownQuery)
      console.log(`6: the Workspace shows Search for "${shownQuery}"`)
      await page.getByRole('list', { name: 'Messages' }).evaluate((element) => (element.scrollTop = 0))
      await shot(page, '6-reloaded')
    },
    { path: address },
  )

  await record('7-lookup-fails', async (page) => {
    v.setFlag('.search-fails')
    await asked(page, 'what does our travel policy say?')
    v.clearFlag('.search-fails')
    await expect(failedLookups(page, 0).first()).toBeVisible()
    await expect(failedLookups(page, 0).first().getByRole('img', { name: 'Failed' })).toBeVisible()
    await expect(reply(page, 0).getByText(/Stopped|Response interrupted/)).toHaveCount(0)
    const [timeline] = await timelines(page)
    logTimeline('7: the Reply', timeline)
    if (!timeline.at(-1).startsWith('[text] ')) throw new Error('Expected the model to still answer')
    await shot(page, '7-lookup-failed')
  })

  await record('8-several-lookups', async (page) => {
    await asked(page, 'compare our annual leave policy with our remote working policy')
    const [timeline] = await timelines(page)
    logTimeline(`8: ${await lookups(page, 0).count()} lookup(s)`, timeline)
    await expect(lookups(page, 0).nth(1)).toBeVisible()
    await shot(page, '8-several-lookups')
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server?.stop()
}
process.exit(await finish())
