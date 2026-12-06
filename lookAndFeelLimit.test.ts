import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { inTheLook, theLook } from './lookAndFeelLimit'

const repo = import.meta.dirname

// The shell running these tests must not lend the throwaway repo its git, nor its base.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_') && name !== 'LOOK_BASE'),
)

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

const git = (...args: string[]) =>
  spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd: root,
    env,
  })

function write(path: string, text = `// ${path}, edited\n`) {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}

// A throwaway git repo, never this checkout: main holds this Taskfile, the check itself and a small Search, and a
// look-and-feel change starts on a branch cut from it.
function givenAChangeStartedFromMain() {
  root = mkdtempSync(join(tmpdir(), 'look-and-feel-limit-'))
  for (const file of ['Taskfile.yml', 'lookAndFeelLimit.ts']) copyFileSync(join(repo, file), join(root, file))
  for (const file of [
    'src/search/SearchView.view.tsx',
    'src/search/SearchView.view.stories.tsx',
    'src/search/SearchPage.page.tsx',
    'src/search/SearchPage.page.stories.tsx',
    'src/search/useSearch.session.ts',
    'src/search/search.logic.ts',
    'src/search/search.logic.test.ts',
    'src/search/searchRoute.edge.tsx',
    'e2e/search.spec.ts',
  ])
    write(file, `// ${file}\n`)
  write('package.json', '{ "type": "module" }\n')
  write('.gitignore', '.bin/\n')
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'main')
  git('switch', '-q', '-c', 'restyle')
}

function commit(...paths: string[]) {
  git('add', ...paths)
  git('commit', '-q', '-m', 'part of the change')
}

// Runs the look-and-feel check as the skill tells the agent to, and gives back whether it passed and what it said.
function taskLook(settings: Record<string, string> = {}) {
  const run = spawnSync('task', ['look'], { cwd: root, encoding: 'utf8', env: { ...env, ...settings } })
  return { passed: run.status === 0, said: run.stdout + run.stderr }
}

// Runs `task check` with a fake pnpm and node, each printing what it was asked to run, and gives back those lines.
function taskCheck() {
  const bin = join(root, '.bin')
  mkdirSync(bin, { recursive: true })
  for (const tool of ['pnpm', 'node']) {
    writeFileSync(join(bin, tool), `#!/bin/sh\necho "ran: ${tool} $*"\n`)
    chmodSync(join(bin, tool), 0o755)
  }
  const run = spawnSync('task', ['check'], { cwd: root, encoding: 'utf8', env: { ...env, PATH: `${bin}:${env.PATH}` } })
  return { passed: run.status === 0, ran: (run.stdout + run.stderr).match(/^ran: .*/gm) ?? [] }
}

describe('what is in the look', () => {
  it.each([
    'src/search/SearchView.view.tsx',
    'src/search/SearchPage.page.tsx',
    'src/search/SearchView.view.stories.tsx',
    'src/search/SearchPage.page.stories.tsx',
    'src/assistant/ChatView.view.tsx',
    'src/billing/InvoiceView.view.tsx',
    'src/billing/InvoicePrototype.view.stories.tsx',
    '.tickets/invoices/01-see-my-invoices.md',
    '.verification/restyles/2026-12-05-calmer-results/MANUAL_TEST_STEPS.md',
    '.verification/restyles/2026-12-05-calmer-results/recording.webm',
    '.verification/invoices/01-see-my-invoices/record.mjs',
  ])('%s is', (path) => {
    expect(inTheLook(path)).toBe(true)
  })

  it.each([
    'src/search/useSearch.session.ts',
    'src/search/useSearch.session.tsx',
    'src/search/search.logic.ts',
    'src/search/searchRoute.edge.tsx',
    'src/search/fakeDocuments.logic.ts',
    'src/search/assistantSystemPrompt.logic.md',
    'src/search/SearchView.view.test.tsx',
    'src/search/SearchPage.page.test.tsx',
    'src/search/search.logic.test.ts',
    'src/search/useSearch.session.stories.tsx',
    'src/search/SearchView.view.ts',
    'src/search/SearchView.tsx',
    'SearchView.view.tsx',
    'e2e/SearchView.view.tsx',
    'e2e/search.spec.ts',
    'model-comparison/comparison.ts',
    'Taskfile.yml',
    'package.json',
    'pnpm-lock.yaml',
    '.dependency-cruiser.cjs',
    'eslint.config.js',
    'tsconfig.json',
    'vite.config.ts',
    'vitest.config.ts',
    'playwright.config.ts',
    '.storybook/preview.tsx',
    '.storybook/withOutside.tsx',
    '.claude/settings.json',
    'boundaries.test.ts',
    'lookAndFeelLimit.ts',
    'lookAndFeelLimit.test.ts',
    'AGENTS.md',
    'README.md',
    '.docs/GLOSSARY.md',
    '.docs/adr/0010-working-modes.md',
    '.agents/skills/look-and-feel/SKILL.md',
    '.env.e2e',
    '.gitignore',
    '.tickets/invoices/notes.txt',
    '.tickets/.archive/fast-e2e/01-a-ticket.md',
    '.verification/.archive/fast-e2e/01-a-ticket/MANUAL_TEST_STEPS.md',
  ])('%s is not', (path) => {
    expect(inTheLook(path)).toBe(false)
  })
})

describe('the look-and-feel limit', () => {
  it('a restyle passes: only views, pages and stories edited, committed or not, and it says the change stayed within the look', () => {
    givenAChangeStartedFromMain()
    write('src/search/SearchPage.page.tsx')
    commit('src/search/SearchPage.page.tsx')
    write('src/search/SearchView.view.tsx')
    git('add', 'src/search/SearchView.view.tsx')
    write('src/search/SearchView.view.stories.tsx')

    const check = taskLook()

    expect(check.said).toContain('The change stayed within the look')
    expect(check.passed).toBe(true)
  })

  it('a change to logic fails: it names each logic, session and edge file, committed, staged or just edited, and says this is a handoff', () => {
    givenAChangeStartedFromMain()
    write('src/search/SearchView.view.tsx')
    write('src/search/searchRoute.edge.tsx')
    commit('src/search/searchRoute.edge.tsx')
    write('src/search/search.logic.ts')
    git('add', 'src/search/search.logic.ts')
    write('src/search/useSearch.session.ts')

    const check = taskLook()

    expect(check.passed).toBe(false)
    expect(check.said).toContain('  src/search/search.logic.ts\n')
    expect(check.said).toContain('  src/search/searchRoute.edge.tsx\n')
    expect(check.said).toContain('  src/search/useSearch.session.ts\n')
    expect(check.said).not.toContain('  src/search/SearchView.view.tsx\n')
    expect(check.said).toContain('This is a handoff')
  })

  it('a change to the rules fails the same way: a Guard file, the end-to-end suite, a test, a new test of a view', () => {
    givenAChangeStartedFromMain()
    write('Taskfile.yml', readFileSync(join(repo, 'Taskfile.yml'), 'utf8') + '# edited\n')
    write('package.json', '{ "type": "module", "name": "edited" }\n')
    write('e2e/search.spec.ts')
    write('src/search/search.logic.test.ts')
    write('src/search/SearchView.view.test.tsx')

    const check = taskLook()

    expect(check.passed).toBe(false)
    expect(check.said).toContain('  Taskfile.yml\n')
    expect(check.said).toContain('  package.json\n')
    expect(check.said).toContain('  e2e/search.spec.ts\n')
    expect(check.said).toContain('  src/search/search.logic.test.ts\n')
    expect(check.said).toContain('  src/search/SearchView.view.test.tsx\n')
    expect(check.said).toContain('This is a handoff')
  })

  it('a new view, page or story is fine, a Prototype and a new feature folder included, before git knows of them', () => {
    givenAChangeStartedFromMain()
    write('src/search/ResultCard.view.tsx')
    write('src/search/ResultCard.view.stories.tsx')
    write('src/invoices/InvoicesPrototype.view.tsx')
    write('src/invoices/InvoicesPrototype.view.stories.tsx', "export default { title: 'Prototypes/Invoices' }\n")
    write('src/invoices/InvoicesPage.page.tsx')
    write('src/invoices/InvoicesPage.page.stories.tsx')

    const check = taskLook()

    expect(check.said).toContain('The change stayed within the look')
    expect(check.passed).toBe(true)
  })

  it('a new file outside the look fails, before git knows of it', () => {
    givenAChangeStartedFromMain()
    write('src/invoices/useInvoices.session.ts')

    const check = taskLook()

    expect(check.passed).toBe(false)
    expect(check.said).toContain('  src/invoices/useInvoices.session.ts\n')
  })

  it('tickets and recordings are fine: a handoff ticket and recorded verification', () => {
    givenAChangeStartedFromMain()
    write('.tickets/invoices/01-see-my-invoices.md')
    write('.verification/restyles/2026-12-05-calmer-results/MANUAL_TEST_STEPS.md')
    write('.verification/restyles/2026-12-05-calmer-results/recording.webm')

    const check = taskLook()

    expect(check.said).toContain('The change stayed within the look')
    expect(check.passed).toBe(true)
  })

  it('a deleted file outside the look fails', () => {
    givenAChangeStartedFromMain()
    git('rm', '-q', 'src/search/search.logic.test.ts')

    const check = taskLook()

    expect(check.passed).toBe(false)
    expect(check.said).toContain('  src/search/search.logic.test.ts\n')
  })

  it('a file renamed into the look fails by the name it had, and one renamed out of it by the name it has', () => {
    givenAChangeStartedFromMain()
    git('mv', 'src/search/useSearch.session.ts', 'src/search/UseSearch.view.tsx')
    git('mv', 'src/search/SearchView.view.tsx', 'src/search/searchView.logic.tsx')

    const check = taskLook()

    expect(check.passed).toBe(false)
    expect(check.said).toContain('  src/search/useSearch.session.ts\n')
    expect(check.said).toContain('  src/search/searchView.logic.tsx\n')
    expect(check.said).not.toContain('  src/search/UseSearch.view.tsx\n')
  })

  it('a change outside the look that was committed and then undone still counts until the undoing is committed too', () => {
    givenAChangeStartedFromMain()
    write('src/search/search.logic.ts')
    commit('src/search/search.logic.ts')
    write('src/search/search.logic.ts', '// src/search/search.logic.ts\n')
    git('add', 'src/search/search.logic.ts')

    const check = taskLook()

    expect(check.passed).toBe(false)
    expect(check.said).toContain('  src/search/search.logic.ts\n')
  })

  it('what main gained after the change started is not counted against it', () => {
    givenAChangeStartedFromMain()
    git('switch', '-q', 'main')
    write('src/search/search.logic.ts')
    commit('src/search/search.logic.ts')
    git('switch', '-q', 'restyle')
    write('src/search/SearchView.view.tsx')

    const check = taskLook()

    expect(check.said).toContain('The change stayed within the look')
    expect(check.passed).toBe(true)
  })

  it('compares with another branch than main when LOOK_BASE names one', () => {
    givenAChangeStartedFromMain()
    write('src/search/search.logic.ts')
    commit('src/search/search.logic.ts')
    git('branch', 'engineering')
    write('src/search/SearchView.view.tsx')

    const check = taskLook({ LOOK_BASE: 'engineering' })

    expect(check.said).toContain('The change stayed within the look')
    expect(check.said).toContain('engineering')
    expect(check.passed).toBe(true)
  })

  it('fails, saying so, when there is no such branch to compare with', () => {
    givenAChangeStartedFromMain()

    const check = taskLook({ LOOK_BASE: 'no-such-branch' })

    expect(check.passed).toBe(false)
    expect(check.said).toContain('no-such-branch')
  })

  it('engineering is not limited: with a session and a Guard file changed, task check runs its checks and nothing of the limit', () => {
    givenAChangeStartedFromMain()
    write('src/search/useSearch.session.ts')
    write('package.json', '{ "type": "module", "name": "edited" }\n')

    const check = taskCheck()

    expect(check.ran).toEqual([
      'ran: pnpm lint',
      'ran: pnpm boundaries',
      'ran: pnpm vitest run --project unit',
      'ran: pnpm vitest run --project storybook',
      'ran: pnpm e2e',
    ])
    expect(check.passed).toBe(true)
  })
})

describe('the look-and-feel skill', () => {
  const skill = readFileSync(join(repo, '.agents/skills/look-and-feel/SKILL.md'), 'utf8')

  it('the check allows exactly the six patterns the ticket settled', () => {
    expect(theLook).toEqual([
      'src/**/*.view.tsx',
      'src/**/*.page.tsx',
      'src/**/*.view.stories.tsx',
      'src/**/*.page.stories.tsx',
      '.tickets/*/*.md',
      '.verification/**',
    ])
  })

  it.each(theLook)('names the pattern %s, as the check has it', (pattern) => {
    expect(skill).toContain(`\`${pattern}\``)
  })

  it('names the command that runs the check', () => {
    expect(skill).toContain('`task look`')
  })
})
