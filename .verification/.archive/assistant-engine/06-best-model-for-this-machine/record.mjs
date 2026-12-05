// Records Manual Test Step 3 of assistant-engine ticket 06: the app with ASSISTANT_ENGINE=ollama and no OLLAMA_MODEL
// answers with the winning model. Needs Ollama running at http://localhost:11434 with ministral-3:14b pulled and no model
// loaded. Run from the repo root, with nothing else on port 3100 and no other dev server of this checkout:
//   node .verification/assistant-engine/06-best-model-for-this-machine/record.mjs
// Evidence of which model ran is what Ollama's /api/ps (what `ollama ps` shows) says is loaded once the Reply is done.
import { spawn } from 'node:child_process'
import * as v from '../../assistant/lib.mjs'
const { expect } = v

const winner = 'ministral-3:14b'
const ollama = 'http://localhost:11434'
const dir = new URL('.', import.meta.url).pathname
const { record, finish, shot } = v.recorder(dir)
const slowly = { timeout: 180000 }
const reply = (page) => v.messages(page).nth(1)
const lookups = (page) => reply(page).getByRole('group', { name: /^Searched for "/ })

// The models Ollama has loaded, as `ollama ps` lists them, with how much of each is on the GPU.
const loaded = async () =>
  (await (await fetch(`${ollama}/api/ps`)).json()).models.map(
    ({ name, size, size_vram }) => `${name} (${Math.round((size_vram / size) * 100)}% GPU)`,
  )

// The app's dev server (the `vite dev` that `task dev` runs) on port 3100, with the Ollama engine and no model setting.
async function startServer() {
  v.flags.forEach(v.clearFlag)
  const inherited = { ...process.env }
  for (const setting of ['ASSISTANT_ENGINE', 'OLLAMA_URL', 'OLLAMA_MODEL']) delete inherited[setting]
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
    env: { ...inherited, ASSISTANT_ENGINE: 'ollama' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  console.log('-- dev server with ASSISTANT_ENGINE=ollama, no OLLAMA_MODEL')
  return { stop: async () => (server.kill(), await exited) }
}

let server
let ran = []
try {
  const before = await loaded()
  console.log(`3: ollama ps before: ${before.join(', ') || 'no model loaded'}`)
  if (before.length > 0) throw new Error('Unload every model first (ollama stop <model>)')
  server = await startServer()

  await record('3-winner-answers', async (page) => {
    await v.ask(page, 'what does our travel policy say?')
    await expect(v.messages(page)).toHaveCount(2, slowly)
    await expect(v.send(page)).toBeVisible(slowly)
    await expect(lookups(page).first()).toBeVisible()
    await expect(reply(page)).toContainText('Travel Guidelines')
    const steps = await lookups(page).evaluateAll((groups) => groups.map((group) => group.getAttribute('aria-label')))
    console.log(`3: lookups: ${steps.join(', ')}`)
    console.log(`3: the Reply: ${(await reply(page).innerText()).replace(/\s+/g, ' ').slice(0, 300)}`)
    ran = await loaded()
    console.log(`3: ollama ps: ${ran.join(', ')}`)
    await shot(page, '3-winner-answers')
  })
  if (ran.length !== 1 || !ran[0].startsWith(`${winner} `)) throw new Error(`Expected only ${winner} to be loaded`)
} finally {
  await server?.stop()
  await fetch(`${ollama}/api/generate`, { method: 'POST', body: JSON.stringify({ model: winner, keep_alive: 0 }) })
}
process.exit(await finish())
