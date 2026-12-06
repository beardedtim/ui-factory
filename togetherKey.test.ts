import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveConfig } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'

const repo = import.meta.dirname

// Not a real key: these tests never use the real one.
const key = 'test-key-not-real'

// A fake pnpm and node stand in for what the tasks run: each prints what it was asked to run, with the Engine and key
// it was given.
const fake = (name: string) =>
  `#!/bin/sh\necho "ran: ${name} $* | engine=\${ASSISTANT_ENGINE:-none} key=\${TOGETHER_API_KEY:-none}"\n`

// The shell running these tests must not lend the tasks a key, nor its git.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_') && !name.startsWith('TOGETHER_')),
)

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

// A throwaway git repo on main with this Taskfile, a file of the shell, and the key in the key file, .env.together.
function givenTheKeyFile() {
  root = mkdtempSync(join(tmpdir(), 'together-key-'))
  copyFileSync(join(repo, 'Taskfile.yml'), join(root, 'Taskfile.yml'))
  mkdirSync(join(root, 'src/shell'), { recursive: true })
  writeFileSync(join(root, 'src/shell/router.edge.ts'), '// the shell\n')
  writeFileSync(join(root, '.gitignore'), '.env.*\n.bin/\n')
  writeFileSync(join(root, '.env.together'), `TOGETHER_API_KEY=${key}\n`)
  const git = (...args: string[]) =>
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
      cwd: root,
      env,
    })
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'base')
  git('switch', '-q', '-c', 'work')
  writeFileSync(join(root, 'src/shell/router.edge.ts'), '// the shell, edited\n')
}

// Runs a task with the fake pnpm and node, and gives back what they were asked to run.
function task(name: string) {
  const bin = join(root, '.bin')
  mkdirSync(bin, { recursive: true })
  for (const tool of ['pnpm', 'node']) {
    writeFileSync(join(bin, tool), fake(tool))
    chmodSync(join(bin, tool), 0o755)
  }
  const run = spawnSync('task', [name], { cwd: root, encoding: 'utf8', env: { ...env, PATH: `${bin}:${env.PATH}` } })
  return (run.stdout + run.stderr).match(/^ran: .*/gm) ?? []
}

describe('the Together key', () => {
  it('task dev:together is the only task given the key, with the Together engine', () => {
    givenTheKeyFile()

    expect(task('dev:together')).toEqual([`ran: pnpm dev | engine=together key=${key}`])
  })

  it('plain dev, tests, e2e and compare-models never have the key, nor the Together engine', () => {
    givenTheKeyFile()

    expect([...task('dev'), ...task('test'), ...task('e2e'), ...task('compare-models')]).toEqual([
      'ran: pnpm dev | engine=none key=none',
      'ran: pnpm test | engine=none key=none',
      'ran: pnpm e2e | engine=none key=none',
      'ran: node model-comparison/compare.mjs | engine=none key=none',
    ])
  })

  it('task check never has the key, in any of the checks it runs, e2e included', () => {
    givenTheKeyFile()

    const ran = task('check')

    expect(ran).toContain('ran: pnpm e2e | engine=none key=none')
    expect(ran.filter((line) => !line.endsWith('| engine=none key=none'))).toEqual([])
  })

  it('the key file is never committed: git ignores .env.together', () => {
    const ignored = spawnSync('git', ['check-ignore', '-q', '.env.together'], { cwd: repo, env })

    expect(ignored.status).toBe(0)
  })

  it('a key left in .env.local is inert: the dev server loads no .env file into its process.env', async () => {
    // A copy of this project's root, but with its own .env files, so as never to touch this checkout's. Vite runs from
    // the copy, as the dev server would: TanStack's route generator writes the route tree under the working folder, so
    // run from this checkout it would rewrite src/shell/routeTree.gen.edge.ts with an import pointing into the copy.
    root = mkdtempSync(join(tmpdir(), 'env-files-'))
    cpSync(join(repo, 'src'), join(root, 'src'), { recursive: true })
    for (const file of ['.env', '.env.local', '.env.development.local'])
      writeFileSync(join(root, file), `TOGETHER_KEY_PROBE_${file.replaceAll(/\W/g, '_')}=${key}\n`)

    process.chdir(root)
    try {
      await resolveConfig({ configFile: join(repo, 'vite.config.ts'), root }, 'serve', 'development')
    } finally {
      process.chdir(repo)
    }

    expect(Object.keys(process.env).filter((name) => name.startsWith('TOGETHER_KEY_PROBE_'))).toEqual([])
  })
})
