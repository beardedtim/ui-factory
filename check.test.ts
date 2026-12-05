import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const repo = import.meta.dirname
const taskfile = readFileSync(join(repo, 'Taskfile.yml'), 'utf8')
const boundaryRules = readFileSync(join(repo, '.dependency-cruiser.cjs'), 'utf8')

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

/** A throwaway git repo with this Taskfile, these boundaries rules and a file in every layer, committed on the given
 * branch. */
function givenRepoOn(branch: string) {
  root = mkdtempSync(join(tmpdir(), 'check-'))
  copyFileSync(join(repo, 'Taskfile.yml'), join(root, 'Taskfile.yml'))
  copyFileSync(join(repo, '.dependency-cruiser.cjs'), join(root, '.dependency-cruiser.cjs'))
  const layers = [
    'core',
    'shared',
    'features',
    'clients',
    'server',
    'infrastructure',
    'hooks',
    'components',
    'widgets',
    'pages',
    'app',
    'fakes',
  ]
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
const unitCheck = (layer: string) => `ran: pnpm vitest run --project unit src/${layer}`
const e2e = 'ran: pnpm e2e'
// Every test, in any Layer, that runs one of core's Contract tests.
const contractTests = 'ran: pnpm vitest related --run --project unit src/core/*.contract.ts'
const storyCheck = (layer: string) => `ran: pnpm vitest run --project storybook src/${layer}`
const testsAndStoriesCheck = (layer: string) => `ran: pnpm vitest run src/${layer}`
// Every test and story that uses the fakes, their own included.
const fakesCheck = 'ran: pnpm vitest related --run src/fakes/index.ts'
// Every test that uses the clients, their own and the app's run of the client against its own Assistant API included.
const clientsCheck = 'ran: pnpm vitest related --run --project unit src/clients/index.ts'
// Every test that uses the server, its own and the app's run of the client against its own Assistant API included.
const serverCheck = 'ran: pnpm vitest related --run --project unit src/server/index.ts'
// Every test that uses infrastructure, its Adapters' Contract tests included.
const infrastructureCheck = 'ran: pnpm vitest related --run --project unit src/infrastructure/index.ts'
// The checks a change to hooks runs: its own and those of the Layers built on it, in the order of their folders.
const onHooks = [testsAndStoriesCheck('app'), unitCheck('hooks'), testsAndStoriesCheck('pages'), storyCheck('widgets')]
// Every Layer's check, in the order of their folders.
const everyLayerCheck = [
  testsAndStoriesCheck('app'),
  clientsCheck,
  storyCheck('components'),
  contractTests,
  fakesCheck,
  unitCheck('features'),
  unitCheck('hooks'),
  infrastructureCheck,
  testsAndStoriesCheck('pages'),
  serverCheck,
  unitCheck('shared'),
  storyCheck('widgets'),
]

describe('task check', () => {
  it.each([
    ['.dependency-cruiser.cjs', '// edited\n'],
    ['Taskfile.yml', taskfile + '# edited\n'],
    ['tsconfig.json', '{}\n'],
    ['eslint.config.js', '// edited\n'],
    ['vite.config.ts', '// edited\n'],
    ['vitest.config.ts', '// edited\n'],
    ['playwright.config.ts', '// edited\n'],
    ['.storybook/main.ts', '// edited\n'],
    ['package.json', '{}\n'],
    ['pnpm-lock.yaml', '# edited\n'],
    ['boundaries.test.ts', '// edited\n'],
    ['.claude/settings.json', '{}\n'],
  ])('reports the guard area as touched, and runs every check, then the end-to-end suite, when %s changed', (file, contents) => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ [file]: contents })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: guard')
    expect(ran(output)).toEqual([...alwaysOn, ...everyLayerCheck, e2e])
  })

  it('runs every check, then the end-to-end suite, when only src/core changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/core/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: core')
    expect(ran(output)).toEqual([...alwaysOn, ...everyLayerCheck, e2e])
  })

  it('runs every check, then the end-to-end suite, when only src/shared changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/shared/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(ran(output)).toEqual([...alwaysOn, ...everyLayerCheck, e2e])
  })

  it('skips a Layer whose folder holds only its README when it runs every check', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({
      'Taskfile.yml': taskfile + '\n  check:engines:\n    cmd: pnpm vitest run src/engines\n',
      'src/engines/README.md': '# engines\n',
    })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(ran(output)).toEqual([...alwaysOn, ...everyLayerCheck, e2e])
  })

  it('runs the checks of hooks and of the Layers built on it, widgets, pages and app, and no end-to-end suite, when only src/hooks changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/hooks/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: hooks')
    expect(ran(output)).toEqual([...alwaysOn, ...onHooks])
  })

  it('runs the checks of components and of the Layers built on it, widgets, pages and app, and nothing of the server side, nor the end-to-end suite, when only src/components changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/components/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: components')
    expect(ran(output)).toEqual([
      ...alwaysOn,
      testsAndStoriesCheck('app'),
      storyCheck('components'),
      testsAndStoriesCheck('pages'),
      storyCheck('widgets'),
    ])
  })

  it('runs the checks of pages and app, then the end-to-end suite, when only src/pages changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/pages/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(ran(output)).toEqual([...alwaysOn, testsAndStoriesCheck('app'), testsAndStoriesCheck('pages'), e2e])
  })

  it('runs the check of a Layer the boundaries rules newly let import a changed Layer, with no other file edited', () => {
    givenRepoOnMain()
    // The base lets features import clients too.
    commit({
      '.dependency-cruiser.cjs': boundaryRules.replace(
        "features: {\n    imports: ['core', 'shared'],",
        "features: {\n    imports: ['core', 'shared', 'clients'],",
      ),
    })
    git('switch', '-q', '-c', 'work')
    commit({ 'src/clients/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(ran(output)).toEqual([...alwaysOn, testsAndStoriesCheck('app'), clientsCheck, unitCheck('features'), ...onHooks.slice(1)])
  })

  it('runs the end-to-end suite, and no Layer check, when only e2e changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'e2e/search.spec.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: e2e')
    expect(ran(output)).toEqual([...alwaysOn, e2e])
  })

  it('checks features with its Vitest tests, and the Layers built on it: hooks, widgets, pages and app', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/features/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(ran(output)).toEqual([...alwaysOn, testsAndStoriesCheck('app'), unitCheck('features'), ...onHooks.slice(1)])
  })

  it('checks the server with every test that uses it, and the Layers that may import it, infrastructure and app, and nothing of the UI side', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/server/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: server')
    expect(ran(output)).toEqual([...alwaysOn, testsAndStoriesCheck('app'), infrastructureCheck, serverCheck])
  })

  it('checks the clients with every test that uses them, such as the client against the app, without starting a server', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/clients/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: clients')
    expect(ran(output)).toEqual([...alwaysOn, testsAndStoriesCheck('app'), clientsCheck])
  })

  it('checks the fakes with every test and story that uses them, their own contract tests included, and no other Layer', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/fakes/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: fakes')
    expect(ran(output)).toEqual([...alwaysOn, fakesCheck])
  })

  it('checks hooks and widgets when both changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/hooks/index.ts': '// v2\n', 'src/widgets/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: hooks widgets')
    expect(ran(output)).toEqual([...alwaysOn, ...onHooks])
  })

  it('runs only the always-on checks and reports no areas touched when only files outside every owned area changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'README.md': '# repo, edited\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('No areas touched')
    expect(ran(output)).toEqual(alwaysOn)
  })

  it("does not check a layer when only its README changed", () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/shared/README.md': '# shared\n', 'src/hooks/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(output).toContain('Touched areas: hooks')
    expect(ran(output)).toEqual([...alwaysOn, ...onHooks])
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

    expect(output).toContain('Touched areas: components pages')
    expect(ran(output)).toEqual([
      ...alwaysOn,
      testsAndStoriesCheck('app'),
      storyCheck('components'),
      testsAndStoriesCheck('pages'),
      storyCheck('widgets'),
      e2e,
    ])
  })

  it('runs the end-to-end suite once, after the layer checks, when the app and pages layers changed', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/app/index.ts': '// v2\n', 'src/pages/index.ts': '// v2\n' })

    const { passed, output } = taskCheck()

    expect(passed).toBe(true)
    expect(ran(output)).toEqual([...alwaysOn, testsAndStoriesCheck('app'), testsAndStoriesCheck('pages'), e2e])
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

    expect(ran(output)).toEqual([...alwaysOn, ...onHooks])
  })

  it('counts files with non-ASCII names, committed or untracked', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    commit({ 'src/hooks/naïve.ts': '// new\n' })
    write({ 'src/core/café.ts': '// new\n' })

    const { output } = taskCheck()

    expect(output).toContain('Touched areas: core hooks')
  })

  it('counts both layers when a file moves from one layer to another', () => {
    givenRepoOnMain()
    git('switch', '-q', '-c', 'work')
    git('mv', 'src/hooks/index.ts', 'src/features/moved.ts')
    git('commit', '-q', '-m', 'move')

    const { output } = taskCheck()

    expect(output).toContain('Touched areas: features hooks')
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

describe('a Layer check', () => {
  it('fails when the Layer has no tests, saying it found none', () => {
    givenRepoOnMain()
    for (const file of ['vitest.config.ts', 'package.json']) copyFileSync(join(repo, file), join(root, file))
    cpSync(join(repo, '.storybook'), join(root, '.storybook'), { recursive: true })
    symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'))

    const run = spawnSync('task', ['check:pages'], { cwd: root, encoding: 'utf8', env })

    expect(run.status).not.toBe(0)
    expect(run.stdout + run.stderr).toContain('No test files found')
  }, 60_000)
})
