// Shows which env files give the Together key to the app's dev server (`vite dev`, which `task dev` and every e2e
// server run) and to Vitest (`task test`, `task check`), by themselves. For each file it writes a DUMMY key there,
// starts the server with the Together engine pointed at a fake Together on localhost, asks a Question, and reports the
// key the fake was sent; then it runs a throwaway Vitest test that reports the key it sees. It never calls Together.
//
// It refuses to touch a file that already exists, so it never reads or overwrites a real key: run it in a checkout
// with no .env files (a fresh worktree), from the repo root, with nothing on ports 3100 or 11601:
//   node .verification/assistant-engine/07-chat-with-together/env-probe.mjs
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fakeTogether } from './fakeTogether.mjs'

const files = ['.env', '.env.local', '.env.development.local', '.env.together']
const present = files.filter(existsSync)
if (present.length) throw new Error(`Refusing to run: ${present.join(', ')} already exist(s). Use a fresh worktree.`)

const inherited = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('TOGETHER_') && name !== 'ASSISTANT_ENGINE'),
)
const dummy = (file) => `dummy-from-${file}`
const together = await fakeTogether(11601)

// The key the dev server sent Together, with only this file holding a dummy key, or "none".
async function devServerKey(file) {
  writeFileSync(file, `TOGETHER_API_KEY=${dummy(file)}\n`)
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
    env: { ...inherited, ASSISTANT_ENGINE: 'together', TOGETHER_URL: together.url },
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  const exited = new Promise((resolve) => server.on('exit', resolve))
  try {
    await new Promise((resolve) => server.stdout.on('data', (data) => String(data).includes('ready') && resolve()))
    const before = together.requests.length
    const response = await fetch('http://localhost:3100/api/assistant/questions', {
      method: 'POST',
      body: JSON.stringify({ question: 'hello' }),
    })
    const said = response.ok ? 'a Reply' : await response.text()
    const sent = together.requests.slice(before).map((r) => r.authorization)
    return `${sent[0] ?? 'no request to Together'} (the app answered: ${said.split('\n')[0]})`
  } finally {
    server.kill()
    await exited
    rmSync(file, { force: true })
  }
}

// The key a Vitest test sees in process.env, with only this file holding a dummy key, or "none".
function vitestKey(file) {
  const test = 'zz-env-probe.test.ts'
  const out = join(tmpdir(), `env-probe-${process.pid}.txt`)
  writeFileSync(file, `TOGETHER_API_KEY=${dummy(file)}\n`)
  writeFileSync(
    test,
    `import { writeFileSync } from 'node:fs'\nimport { it } from 'vitest'\n` +
      `it('probe', () => writeFileSync(${JSON.stringify(out)}, process.env.TOGETHER_API_KEY ?? 'none'))\n`,
  )
  try {
    execFileSync('pnpm', ['vitest', 'run', '--project', 'unit', test], { stdio: 'ignore', env: inherited })
    return readFileSync(out, 'utf8')
  } finally {
    rmSync(file, { force: true })
    rmSync(test, { force: true })
    rmSync(out, { force: true })
  }
}

try {
  for (const file of files) console.log(`vite dev, key only in ${file}: Together was sent ${await devServerKey(file)}`)
  for (const file of files) console.log(`vitest,   key only in ${file}: the test saw ${vitestKey(file)}`)
} finally {
  files.forEach((file) => rmSync(file, { force: true }))
  together.stop()
}
