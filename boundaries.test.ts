import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const repo = import.meta.dirname
// The arguments `pnpm boundaries` (so `task boundaries`) passes to dependency-cruiser
const boundariesArgs = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).scripts.boundaries.split(' ').slice(1)

/** Runs the boundaries check (as `task boundaries` does) on a tree made of the given files. */
function checkBoundaries(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'boundaries-'))
  symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'))
  symlinkSync(join(repo, '.dependency-cruiser.cjs'), join(root, '.dependency-cruiser.cjs'))
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), source)
  }
  const run = spawnSync(join(repo, 'node_modules/.bin/depcruise'), boundariesArgs, {
    cwd: root,
    encoding: 'utf8',
  })
  rmSync(root, { recursive: true, force: true })
  // The report wraps long lines: read it as one line of text.
  return { passed: run.status === 0, output: (run.stdout + run.stderr).replace(/\s+/g, ' ') }
}

const allowedTree = {
  'src/shell/plural.logic.ts': "export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`\n",
  'src/shell/InAppLink.view.tsx':
    "import { Link } from '@chakra-ui/react'\nexport const InAppLink = ({ href }: { href: string }) => <Link href={href} />\n",
  'src/search/search.logic.ts':
    "import { plural } from '../shell/plural.logic'\nexport type Screen = { query: string; search: (q: string) => void }\nexport type Find = (q: string) => Promise<string[]>\nexport const prompt = (q: string) => (q ? plural(1, q) : 'Search')\n",
  'src/search/search.logic.test.ts':
    "import { expect, it } from 'vitest'\nimport { prompt } from './search.logic'\nit('prompts', () => expect(prompt('')).toBe('Search'))\n",
  'src/search/find.logic.contract.ts':
    "import { expect, it } from 'vitest'\nimport type { Find } from './search.logic'\nexport const findContract = (find: Find) => it('finds', async () => expect(await find('a')).toEqual(['a']))\n",
  'src/search/fakeFind.logic.ts': "import type { Find } from './search.logic'\nexport const fakeFind: Find = async (q) => [q]\n",
  'src/search/fakeFind.logic.test.ts':
    "import { fakeFind } from './fakeFind.logic'\nimport { findContract } from './find.logic.contract'\nfindContract(fakeFind)\n",
  'src/search/useSearch.session.ts':
    "import { useQuery } from '@tanstack/react-query'\nimport { useState } from 'react'\nimport { prompt, type Screen } from './search.logic'\nexport const useSearch = (): Screen => { const [query, search] = useState(prompt('')); useQuery({ queryKey: [query] }); return { query, search } }\n",
  'src/search/useSearch.session.test.ts':
    "import { renderHook } from '@testing-library/react'\nimport { it } from 'vitest'\nimport { fakeFind } from './fakeFind.logic'\nimport { useSearch } from './useSearch.session'\nit('searches', () => renderHook(() => [useSearch(), fakeFind('a')]))\n",
  'src/search/SearchView.view.tsx':
    "import { Stack } from '@chakra-ui/react'\nimport { InAppLink } from '../shell/InAppLink.view'\nimport type { Screen } from './search.logic'\nexport const SearchView = ({ query }: Screen) => <Stack><InAppLink href={query} /></Stack>\n",
  'src/search/SearchView.view.stories.tsx':
    "import type { Meta } from '@storybook/react-vite'\nimport { expect } from 'storybook/test'\nimport { fakeFind } from './fakeFind.logic'\nimport { SearchView } from './SearchView.view'\nexport default { component: SearchView, play: () => expect(fakeFind).toBeDefined() } satisfies Meta<typeof SearchView>\n",
  'src/search/SearchPage.page.tsx':
    "import { Container } from '@chakra-ui/react'\nimport type { Screen } from './search.logic'\nimport { SearchView } from './SearchView.view'\nimport { useSearch } from './useSearch.session'\nexport const SearchPage = (_: Partial<Screen>) => <Container><SearchView {...useSearch()} /></Container>\n",
  'src/search/SearchPage.page.stories.tsx':
    "import type { Meta } from '@storybook/react-vite'\nimport { SearchPage } from './SearchPage.page'\nexport default { component: SearchPage } satisfies Meta<typeof SearchPage>\n",
  'src/search/searchRoute.edge.ts':
    "import { createFileRoute } from '@tanstack/react-router'\nimport { readFileSync } from 'node:fs'\nimport { prompt } from './search.logic'\nimport { SearchPage } from './SearchPage.page'\nexport const route = { component: SearchPage, file: readFileSync, at: createFileRoute, prompt }\n",
  'src/assistant/engine.logic.ts':
    "import { prompt } from '../search/search.logic'\nimport system from './systemPrompt.logic.md?raw'\nexport const reply = (q: string) => [prompt(q), system]\n",
  'src/assistant/systemPrompt.logic.md': 'You are the assistant.\n',
  'src/assistant/openAiChat.edge.ts':
    "import { createServer } from 'node:http'\nimport { reply } from './engine.logic'\nexport const openAiChat = () => [createServer, reply]\n",
  'src/assistant/fakeOpenAiChat.edge.ts': "import { createServer } from 'node:http'\nexport const fakeOpenAiChat = () => createServer()\n",
  'e2e/search.spec.ts':
    "import { expect, test } from '@playwright/test'\nimport { home } from './urls'\ntest('searches', async ({ page }) => { await page.goto(home); await expect(page).toHaveTitle('x') })\n",
  'e2e/urls.ts': "export const home = '/'\n",
  'model-comparison/comparison.ts':
    "import { reply } from '../src/assistant/engine.logic'\nimport { openAiChat } from '../src/assistant/openAiChat.edge'\nexport const compared = (q: string) => [reply(q), openAiChat()]\n",
  'model-comparison/comparison.test.ts':
    "import { expect, it } from 'vitest'\nimport { fakeOpenAiChat } from '../src/assistant/fakeOpenAiChat.edge'\nimport { compared } from './comparison'\nit('compares', () => expect(compared('a')).toContain(fakeOpenAiChat))\n",
}

// A new file beside the allowed tree's Search files that imports this one of them.
const importing = (file: string) => `import * as it from './${file.replace(/\.tsx?$/, '')}'\nexport const all = it\n`

describe('task boundaries: a role may import only the roles it lists', () => {
  it('passes when each role imports only what it may, in its own feature or another, and a text file is named for its role', () => {
    const { passed, output } = checkBoundaries(allowedTree)

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when a view imports a session, naming the file, the import and what a view may import', () => {
    const { passed, output } = checkBoundaries({ ...allowedTree, 'src/search/Extra.view.tsx': importing('useSearch.session.ts') })

    expect(passed).toBe(false)
    expect(output).toContain('error a view may not import a session: src/search/Extra.view.tsx → src/search/useSearch.session.ts')
    expect(output).toContain('a view may import only views and types from logic')
  })

  it.each([
    ['extra.logic.ts', 'useSearch.session.ts', 'a logic file may not import a session'],
    ['extra.logic.ts', 'SearchView.view.tsx', 'a logic file may not import a view'],
    ['extra.logic.ts', 'SearchPage.page.tsx', 'a logic file may not import a page'],
    ['extra.logic.ts', 'searchRoute.edge.ts', 'a logic file may not import an edge file'],
    ['useExtra.session.ts', 'SearchView.view.tsx', 'a session may not import a view'],
    ['useExtra.session.ts', 'SearchPage.page.tsx', 'a session may not import a page'],
    ['useExtra.session.ts', 'searchRoute.edge.ts', 'a session may not import an edge file'],
    ['Extra.view.tsx', 'search.logic.ts', 'a view may import only types from logic'],
    ['Extra.view.tsx', 'SearchPage.page.tsx', 'a view may not import a page'],
    ['Extra.view.tsx', 'searchRoute.edge.ts', 'a view may not import an edge file'],
    ['Extra.page.tsx', 'search.logic.ts', 'a page may import only types from logic'],
    ['Extra.page.tsx', 'searchRoute.edge.ts', 'a page may not import an edge file'],
  ])('fails when %s imports %s: %s', (file, imported, rule) => {
    const { passed, output } = checkBoundaries({ ...allowedTree, [`src/search/${file}`]: importing(imported) })

    expect(passed).toBe(false)
    expect(output).toContain(`error ${rule}: src/search/${file} → src/search/${imported}`)
  })
})

describe('task boundaries: a role may use only the packages it lists', () => {
  it('fails when logic uses a package, saying only edge files may', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/extra.logic.ts': "import { parse } from 'yaml'\nexport const read = (q: string) => parse(q)\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a logic file may not use this package: src/search/extra.logic.ts →')
    expect(output).toContain('node_modules/yaml/')
    expect(output).toContain('a logic file may import only logic, and use no packages and no Node built-ins')
    expect(output).toContain('Only edge files may use packages, Node built-ins, fetch, the environment or the framework')
  })

  it('fails when logic uses a Node built-in', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/extra.logic.ts': "import { readFileSync } from 'node:fs'\nexport const read = (q: string) => readFileSync(q, 'utf8')\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a logic file may not use this package: src/search/extra.logic.ts → fs')
  })

  it('fails when a session uses the framework: only edge files may', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/useExtra.session.ts':
        "import { useNavigate } from '@tanstack/react-router'\nexport const useExtra = () => ({ query: '', search: useNavigate() })\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a session may not use this package: src/search/useExtra.session.ts →')
    expect(output).toContain('node_modules/@tanstack/react-router/')
  })

  it('fails when a session uses a test package outside its tests', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/useExtra.session.ts': "import { renderHook } from '@testing-library/react'\nexport const useExtra = () => renderHook\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a session may not use this package: src/search/useExtra.session.ts →')
    expect(output).toContain('in tests and stories also vitest, @testing-library/react')
  })

  it("passes when a view formats a Reply's markdown with react-markdown, remark-gfm and remend", () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/assistant/ChatMessages.view.tsx':
        "import Markdown from 'react-markdown'\nimport remarkGfm from 'remark-gfm'\nimport remend from 'remend'\nexport const ChatMessages = ({ text }: { text: string }) => <Markdown remarkPlugins={[remarkGfm]}>{remend(text)}</Markdown>\n",
    })

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it("passes when a view shows a Document's text with TipTap", () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/Extra.view.tsx':
        "import { Markdown } from '@tiptap/markdown'\nimport { EditorContent, useEditor } from '@tiptap/react'\nimport StarterKit from '@tiptap/starter-kit'\nexport const Extra = () => <EditorContent editor={useEditor({ extensions: [StarterKit, Markdown] })} />\n",
    })

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when a view uses a package not on its list, naming the packages it may use', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/assistant/ChatMessages.view.tsx':
        "import { useQuery } from '@tanstack/react-query'\nexport const ChatMessages = () => <p>{String(useQuery)}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a view may not use this package: src/assistant/ChatMessages.view.tsx → node_modules/@tanstack/react-query/')
    expect(output).toContain('and use only the packages react, @chakra-ui/react, react-markdown, remark-gfm, remend')
  })

  it('fails when a view that is not a story uses Storybook', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/Extra.view.tsx':
        "import type { Decorator } from '@storybook/react-vite'\nexport const Extra = (_: { d?: Decorator }) => <p />\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a view may not use this package: src/search/Extra.view.tsx →')
  })

  it('fails when a view test uses Vitest: a view is checked by its stories', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/SearchView.view.test.tsx': "import { it } from 'vitest'\nit('renders', () => {})\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a view may not use this package: src/search/SearchView.view.test.tsx → node_modules/vitest/')
  })

  it('fails when a page uses a markdown package: only a view may', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/assistant/AssistantPage.page.tsx':
        "import Markdown from 'react-markdown'\nexport const AssistantPage = () => <Markdown>hello</Markdown>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a page may not use this package: src/assistant/AssistantPage.page.tsx → node_modules/react-markdown/')
  })

  it('fails when a file that is not a test or story imports a Fake', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/useExtra.session.ts':
        "import { fakeFind } from './fakeFind.logic'\nexport const useExtra = () => ({ query: '', search: fakeFind })\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error for tests and stories only: src/search/useExtra.session.ts → src/search/fakeFind.logic.ts')
    expect(output).toContain('Only tests and stories may import the Fakes')
  })
})

describe('task boundaries: every file is in a feature folder, named for its role', () => {
  it('passes when a new folder under src/ holds files named for their roles: a new feature needs no rule', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/billing/price.logic.ts': 'export type Price = number\nexport const free: Price = 0\n',
      'src/billing/Price.view.tsx':
        "import { Text } from '@chakra-ui/react'\nimport type { Price } from './price.logic'\nexport const PriceView = ({ price }: { price: Price }) => <Text>{price}</Text>\n",
    })

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it.each([
    ['src/search/helper.ts', 'has no role'],
    ['src/billing/helper.ts', 'has no role'],
    ['src/x.view.tsx', 'is in no feature folder'],
    ['src/search/parts/Box.view.tsx', 'is in no feature folder'],
  ])('fails for %s, saying it %s', (file, reason) => {
    const { passed, output } = checkBoundaries({ ...allowedTree, [file]: 'export const helper = 1\n' })

    expect(passed).toBe(false)
    expect(output).toContain(`error ${reason}: ${file}`)
  })

  it('fails when a file with no role is only imported, never importing anything', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/search/helper.ts': 'export const helper = 1\n',
      'src/search/searchRoute.edge.ts': "import { helper } from './helper'\nexport const route = { helper }\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error has no role: src/search/helper.ts')
    expect(output).toContain('Every file in a feature folder has its role in its name (ADR 0013): logic, session, view, page, edge')
  })

  it('fails when the text file logic reads has no role in its name', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/assistant/engine.logic.ts': "import system from './systemPrompt.md?raw'\nexport const reply = () => system\n",
      'src/assistant/systemPrompt.md': 'You are the assistant.\n',
    })

    expect(passed).toBe(false)
    expect(output).toContain('error has no role: src/assistant/systemPrompt.md')
  })
})

describe('task boundaries: the end-to-end suite and the model comparison', () => {
  it('fails when an end-to-end spec imports from the app, saying the end-to-end suite may import nothing from the app', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'e2e/search.spec.ts':
        "import { test } from '@playwright/test'\nimport type { Screen } from '../src/search/search.logic'\nconst query: Screen['query'] = 'a'\ntest('searches', async ({ page }) => { await page.goto('/search?q=' + query) })\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error the end-to-end suite may not import the app: e2e/search.spec.ts → src/search/search.logic.ts')
    expect(output).toContain('the end-to-end suite may import nothing from the app')
  })

  it('fails when the model comparison imports a view, saying it drives an Engine directly', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'model-comparison/comparison.ts':
        "import { reply } from '../src/assistant/engine.logic'\nimport { SearchView } from '../src/search/SearchView.view'\nexport const compared = (q: string) => [reply(q), SearchView]\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain(
      'error the model comparison may import only logic and edge files: model-comparison/comparison.ts → src/search/SearchView.view.tsx',
    )
    expect(output).toContain('it drives an Engine directly')
  })
})

/** Lints (as `task lint` does) this source, as if it were the file at this path. */
function lint(path: string, source: string) {
  const run = spawnSync(join(repo, 'node_modules/.bin/eslint'), ['--stdin', '--stdin-filename', path], {
    cwd: repo,
    input: source,
    encoding: 'utf8',
  })
  return { passed: run.status === 0, output: (run.stdout + run.stderr).replace(/\s+/g, ' ') }
}

describe('task lint: only edge files reach outside', () => {
  const asks = "export const ask = () => fetch('http://localhost:11434/v1/chat/completions')\n"
  const reads = 'export const engine = () => process.env.ASSISTANT_ENGINE\n'

  it('fails when a logic file uses fetch, saying only edge files may', () => {
    const { passed, output } = lint('src/assistant/modelEngine.logic.ts', asks)

    expect(passed).toBe(false)
    expect(output).toContain("Unexpected use of 'fetch'. Only edge files may use fetch, the environment")
  })

  it('fails when a logic test reads the environment', () => {
    const { passed, output } = lint('src/assistant/modelEngine.logic.test.ts', reads)

    expect(passed).toBe(false)
    expect(output).toContain("Unexpected use of 'process'. Only edge files may use fetch, the environment")
  })

  it('fails when a logic file of a new feature uses fetch: a new feature needs no rule', () => {
    const { passed, output } = lint('src/billing/price.logic.ts', asks)

    expect(passed).toBe(false)
    expect(output).toContain("Unexpected use of 'fetch'. Only edge files may use fetch, the environment")
  })

  it('passes when an edge file uses fetch and reads the environment', () => {
    const { passed, output } = lint('src/assistant/openAiChat.edge.ts', asks + reads)

    expect(output).toBe('')
    expect(passed).toBe(true)
  })
})

describe('task lint: views and pages know no Address', () => {
  const links = 'export const Link = () => <a href="/search">Search</a>\n'

  it.each(['src/search/SearchView.view.tsx', 'src/search/SearchPage.page.tsx'])('fails when %s names an Address', (path) => {
    const { passed, output } = lint(path, links)

    expect(passed).toBe(false)
    expect(output).toContain('Views and pages know no Address')
  })

  it('passes when an edge file names an Address', () => {
    const { passed, output } = lint('src/shell/addresses.edge.ts', "export const search = '/search'\n")

    expect(output).toBe('')
    expect(passed).toBe(true)
  })
})
