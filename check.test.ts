import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const repo = import.meta.dirname

// A fake pnpm stands in for the real checks: it prints what it was asked to run, and fails when that names
// the path in $FAILING.
const fakePnpm = '#!/bin/sh\necho "ran: pnpm $*"\n[ -n "$FAILING" ] && case "$*" in *"$FAILING"*) exit 1;; esac\nexit 0\n'

// The outer git (e.g. a hook running these tests) must not leak into the throwaway repo.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

function git(...args: string[]) {
  const run = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    env,
  })
  if (run.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${run.stderr}`)
}

function write(files: Record<string, string>) {
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), source)
  }
}

/** A throwaway git repo with this Taskfile and a file in every layer, committed on the given branch. */
function givenRepoOn(branch: string) {
  root = mkdtempSync(join(tmpdir(), 'check-'))
  copyFileSync(join(repo, 'Taskfile.yml'), join(root, 'Taskfile.yml'))
  const layers = ['core', 'features', 'hooks', 'components', 'widgets', 'pages', 'app']
  write({ 'README.md': '# repo\n', ...Object.fromEntries(layers.map((l) => [`src/${l}/index.ts`, `// ${l}\n`])) })
  git('init', '-q', '-b', branch)
  git('add', '.')
  git('commit', '-q', '-m', 'base')
}

const givenRepoOnMain = () => givenRepoOn('main')

function commit(files: Record<string, string>) {
  write(files)
  git('add', '-A')
  git('commit', '-q', '-m', 'change')
}

/** Runs `task check` with the fake pnpm on the PATH. */
function taskCheck(failing = '') {
  const bin = join(root, '.bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'pnpm'), fakePnpm)
  chmodSync(join(bin, 'pnpm'), 0o755)
  const run = spawnSync('task', ['check'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...env, PATH: `${bin}:${env.PATH}`, FAILING: failing },
  })
  return { passed: run.status === 0, output: run.stdout + run.stderr }
}

/** The commands the fake pnpm was asked to run, in order. */
const ran = (output: string) => output.match(/^ran: .*/gm) ?? []

const alwaysOn = [
  'ran: pnpm lint',
  'ran: pnpm boundaries',
  'ran: pnpm vitest run --project unit --exclude src/**',
]
const unitCheck = (layer: string) => `ran: pnpm vitest run --project unit --passWithNoTests src/${layer}`
const e2e = 'ran: pnpm e2e'
const storyCheck = (layer: string) => `ran: pnpm vitest run --project storybook --passWithNoTests src/${layer}`

describe('task check', () => {
  it('runs lint, boundaries and the repo-root tests, then only the core check when only src/core changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/core/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched layers: core')
    expect(ran(output)).toEqual([...alwaysOn, unitCheck('core')])
  })

  it('checks hooks and widgets when both changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/hooks/index.ts': '// v2\n', 'src/widgets/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched layers: hooks widgets')
    expect(ran(output)).toEqual([...alwaysOn, unitCheck('hooks'), storyCheck('widgets')])
  })

  it('runs only the always-on checks and reports no layers touched when only files outside src changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'README.md': '# repo, edited\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('No layers touched')
    expect(ran(output)).toEqual(alwaysOn)
  })

  it('fails and names the layer when a touched layer check fails', () => {
    givenRepoOnMain()
    write({ 'src/core/index.ts': '// v2\n' })

    const { passed, output } = taskCheck('src/core')

    expect(passed).toBe(false)
    expect(output).toContain('Failed to run task "check:core"')
  })

  it('counts uncommitted and untracked work as touched', () => {
    givenRepoOnMain()
    write({ 'src/components/index.ts': '// v2\n', 'src/pages/New.tsx': '// new\n' })

    const { output } = taskCheck()

    expect(output).toContain('Touched layers: components pages')
    expect(ran(output)).toEqual([...alwaysOn, storyCheck('components'), 'ran: pnpm vitest run --passWithNoTests src/pages', e2e])
  })

  it('runs the end-to-end suite once, after the layer checks, when the app and pages layers changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/app/index.ts': '// v2\n', 'src/pages/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(ran(output)).toEqual([...alwaysOn, 'ran: pnpm vitest run --passWithNoTests src/app', 'ran: pnpm vitest run --passWithNoTests src/pages', e2e])
  })

  it('fails when the end-to-end suite fails', () => {
    givenRepoOnMain()
    write({ 'src/app/index.ts': '// v2\n' })

    const { passed, output } = taskCheck('e2e')

    expect(passed).toBe(false)
    expect(output).toContain('Failed to run task "check"')
    expect(ran(output)).toContain(e2e)
  })

  it('ignores changes main made after the branch started', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/hooks/index.ts': '// v2\n' })
    git('switch', '-q', 'main')
    commit({ 'src/core/index.ts': '// v2 on main\n' })
    git('switch', '-q', 'work')

    const { output } = taskCheck()

    expect(ran(output)).toEqual([...alwaysOn, unitCheck('hooks')])
  })

  it('counts files with non-ASCII names, committed or untracked', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/hooks/naïve.ts': '// new\n' })
    write({ 'src/core/café.ts': '// new\n' })

    const { output } = taskCheck()

    expect(output).toContain('Touched layers: core hooks')
  })

  it('counts both layers when a file moves from one layer to another', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    git('mv', 'src/hooks/index.ts', 'src/features/moved.ts')
    git('commit', '-q', '-m', 'move')

    const { output } = taskCheck()

    expect(output).toContain('Touched layers: features hooks')
  })

  it('fails without running any check when there is no main branch to compare against', () => {
    givenRepoOn('trunk')
    write({ 'src/core/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(false)
    expect(output).toContain('Command "git merge-base main HEAD" failed')
    expect(ran(output)).toEqual([])
  })
})
