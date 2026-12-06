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
  'src/shared/plural.ts': "export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`\n",
  'src/shared/plural.test.ts':
    "import { expect, it } from 'vitest'\nimport { plural } from './plural'\nit('adds an s', () => expect(plural(2, 'a')).toBe('2 as'))\n",
  'src/core/search.ts':
    "import { plural } from '../shared/plural'\nexport type Query = string\nexport const normalise = (q: Query) => q.trim()\nexport const count = (n: number) => plural(n, 'result')\n",
  'src/features/search.ts':
    "import { normalise } from '../core/search'\nimport { plural } from '../shared/plural'\nexport const search = (q: string) => [normalise(q), plural(1, 'x')]\n",
  'src/server/search.ts':
    "import { normalise } from '../core/search'\nimport { plural } from '../shared/plural'\nexport type Find = (q: string) => Promise<string[]>\nexport const searchOnServer = (q: string) => [normalise(q), plural(1, 'x')]\n",
  'src/server/search.test.ts':
    "import { expect, it } from 'vitest'\nimport { searchOnServer } from './search'\nit('finds', () => expect(searchOnServer('a')).toContain('a'))\n",
  'src/clients/searchApi.ts':
    "import { normalise } from '../core/search'\nimport { plural } from '../shared/plural'\nexport const searchApi = (q: string) => fetch(`/search?q=${normalise(q)}&n=${plural(1, 'x')}`)\n",
  'src/clients/searchApi.test.ts':
    "import { expect, it } from 'vitest'\nimport { searchApi } from './searchApi'\nit('asks', () => expect(searchApi).toBeDefined())\n",
  'src/features/search.test.ts':
    "import { expect, it } from 'vitest'\nimport { search } from './search'\nit('finds', () => expect(search('a')).toHaveLength(3))\n",
  'src/hooks/useSearch.ts':
    "import { useQuery } from '@tanstack/react-query'\nimport type { Query } from '../core/search'\nimport { search } from '../features/search'\nimport { plural } from '../shared/plural'\nexport const useSearch = (q: Query) => [useQuery, plural(1, 'x'), search(q)]\n",
  'src/hooks/useSearch.test.tsx':
    "import { renderHook } from '@testing-library/react'\nimport { it } from 'vitest'\nimport { useSearch } from './useSearch'\nit('searches', () => renderHook(() => useSearch('a')))\n",
  'src/components/Results.tsx':
    "import { Text } from '@chakra-ui/react'\nimport { plural } from '../shared/plural'\nimport { label } from './label'\nexport const Results = ({ items }: { items: string[] }) => <Text title={plural(items.length, 'x')}>{label(items)}</Text>\n",
  'src/components/Results.stories.tsx':
    "import type { Meta } from '@storybook/react-vite'\nimport { expect } from 'storybook/test'\nimport { Results } from './Results'\nexport default { component: Results, play: () => expect(1).toBe(1) } satisfies Meta<typeof Results>\n",
  'src/components/label.ts': "export const label = (items: string[]) => items.join(', ')\n",
  'src/widgets/SearchResults.tsx':
    "import { Results } from '../components/Results'\nimport { useSearch } from '../hooks/useSearch'\nimport { plural } from '../shared/plural'\nexport const SearchResults = () => <Results items={[plural(1, 'x'), ...useSearch('a').map(String)]} />\n",
  'src/widgets/withSearch.tsx':
    "import type { Decorator } from '@storybook/react-vite'\nimport { QueryClient, QueryClientProvider } from '@tanstack/react-query'\nexport const withSearch: Decorator = (Story) => <QueryClientProvider client={new QueryClient()}><Story /></QueryClientProvider>\n",
  'src/pages/SearchPage.tsx':
    "import { Box } from '@chakra-ui/react'\nimport { plural } from '../shared/plural'\nimport { SearchResults } from '../widgets/SearchResults'\nexport const SearchPage = () => <Box title={plural(1, 'x')}><SearchResults /></Box>\n",
  'src/app/routes/search.tsx':
    "import { createFileRoute } from '@tanstack/react-router'\nimport { createServerFn } from '@tanstack/react-start'\nimport { searchApi } from '../../clients/searchApi'\nimport { searchOnServer } from '../../server/search'\nimport { SearchPage } from '../../pages/SearchPage'\nimport { normalise } from '../../core/search'\nimport { plural } from '../../shared/plural'\nexport const Route = createFileRoute('/search')({ component: SearchPage, normalise, plural, searchApi, searchOnServer, createServerFn })\n",
  'e2e/search.spec.ts':
    "import { expect, test } from '@playwright/test'\nimport { home } from './urls'\ntest('searches', async ({ page }) => { await page.goto(home); await expect(page).toHaveTitle('x') })\n",
  'e2e/urls.ts': "export const home = '/'\n",
  'src/infrastructure/fakeChat.ts': "export const fakeChat = () => 'Hello.'\n",
  'src/infrastructure/fileSearch.ts':
    "import { readFile } from 'node:fs/promises'\nimport type { Find } from '../server/search'\nexport const fileSearch: Find = async (q) => [q, await readFile('documents.txt', 'utf8')]\n",
  'model-comparison/comparison.ts':
    "import { searchOnServer } from '../src/server/search'\nexport const compared = (q: string) => searchOnServer(q)\n",
  'model-comparison/comparison.test.ts':
    "import { expect, it } from 'vitest'\nimport { fakeChat } from '../src/infrastructure/fakeChat'\nimport { compared } from './comparison'\nit('compares', () => expect(compared(fakeChat())).toBeDefined())\n",
}

describe('task boundaries', () => {
  it('passes when every Layer imports only the Layers and packages it may, and every Layer uses shared', () => {
    const { passed, output } = checkBoundaries(allowedTree)

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when a component imports from the hooks layer, naming the file, the import and the rule', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/components/Results.tsx':
        "import { useSearch } from '../hooks/useSearch'\nexport const Results = () => <p>{useSearch('a')}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain(
      'error components may not import hooks: src/components/Results.tsx → src/hooks/useSearch.ts',
    )
  })

  it('fails when a core module imports React', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/core/search.ts': "import React from 'react'\nexport type Query = string\nexport const normalise = (q: Query) => React.version + q\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error core may not use this package: src/core/search.ts →')
    expect(output).toContain('node_modules/react/')
  })

  it('fails when a core module imports from another layer', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/core/search.ts':
        "import { label } from '../components/label'\nexport type Query = string\nexport const normalise = (q: Query) => label([q])\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error core may not import components: src/core/search.ts → src/components/label.ts')
  })

  it('fails when a hook imports more than types from core', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/hooks/useSearch.ts':
        "import { normalise } from '../core/search'\nexport const useSearch = (q: string) => [normalise(q)]\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error hooks may import only types from core: src/hooks/useSearch.ts → src/core/search.ts')
  })

  it('fails when a hook imports a component, saying hooks may import only features, shared and types from core', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/hooks/useSearch.ts':
        "import { label } from '../components/label'\nexport const useSearch = (q: string) => label([q])\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error hooks may not import components: src/hooks/useSearch.ts → src/components/label.ts')
    expect(output).toContain('hooks may import only features, shared, and types from core')
  })

  it('passes when any layer imports types from core', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/pages/SearchPage.tsx':
        "import type { Query } from '../core/search'\nimport { SearchResults } from '../widgets/SearchResults'\nexport const SearchPage = (_: { query?: Query }) => <SearchResults />\n",
      'src/widgets/SearchResults.stories.tsx':
        "import type { Query } from '../core/search'\nimport { SearchResults } from './SearchResults'\nconst query: Query = 'a'\nexport default { component: SearchResults, args: { query } }\n",
    })

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when a page imports a value from core', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/pages/SearchPage.tsx':
        "import { normalise } from '../core/search'\nimport { SearchResults } from '../widgets/SearchResults'\nexport const SearchPage = () => <SearchResults key={normalise('a')} />\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error pages may import only types from core: src/pages/SearchPage.tsx → src/core/search.ts')
  })

  it('fails when a page imports a component directly, saying pages may import only widgets', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/pages/SearchPage.tsx':
        "import { Results } from '../components/Results'\nexport const SearchPage = () => <Results items={[]} />\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error pages may not import components: src/pages/SearchPage.tsx → src/components/Results.tsx')
    expect(output).toContain('pages may import only widgets')
  })

  it('fails when a page imports a hook directly, saying pages may import only widgets', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/pages/SearchPage.tsx':
        "import { useSearch } from '../hooks/useSearch'\nexport const SearchPage = () => <p>{useSearch('a')}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error pages may not import hooks: src/pages/SearchPage.tsx → src/hooks/useSearch.ts')
    expect(output).toContain('pages may import only widgets')
  })

  it('fails when a file is in a folder under src/ that no Layer names, saying it belongs to no Layer', () => {
    const { passed, output } = checkBoundaries({ ...allowedTree, 'src/utils/x.ts': 'export const x = 1\n' })

    expect(passed).toBe(false)
    expect(output).toContain('error belongs to no Layer: src/utils/x.ts')
  })

  it('fails when a file in no Layer is only imported, never importing anything', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/utils/x.ts': 'export const x = 1\n',
      'src/app/routes/search.tsx': "import { x } from '../../utils/x'\nexport const Route = { x }\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error belongs to no Layer: src/utils/x.ts')
  })

  it('fails when a component uses a package not on its list, naming the file, the package and the packages it may use', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/components/Results.tsx':
        "import { useQuery } from '@tanstack/react-query'\nexport const Results = () => <p>{String(useQuery)}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error components may not use this package: src/components/Results.tsx →')
    expect(output).toContain('src/components/Results.tsx → node_modules/@tanstack/react-query/')
    expect(output).toContain('and use only the packages react, @chakra-ui/react, react-markdown, remark-gfm, remend')
  })

  it('fails when a hook uses a Node built-in, saying hooks may not use it', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/hooks/useSearch.ts': "import { readFileSync } from 'node:fs'\nexport const useSearch = () => readFileSync\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error hooks may not use this package: src/hooks/useSearch.ts → fs')
  })

  it('fails when a hook uses a test package outside its tests', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/hooks/useSearch.ts': "import { renderHook } from '@testing-library/react'\nexport const useSearch = () => renderHook\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error hooks may not use this package: src/hooks/useSearch.ts →')
    expect(output).toContain('in tests and stories also vitest, @testing-library/react')
  })

  it('fails when a page test uses Vitest, since pages may use no test packages yet', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/pages/SearchPage.test.tsx': "import { it } from 'vitest'\nit('renders', () => {})\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error pages may not use this package: src/pages/SearchPage.test.tsx → node_modules/vitest/')
  })

  it('fails when shared imports another Layer, saying shared may import nothing of ours and no React or I/O', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/shared/plural.ts':
        "import type { Query } from '../core/search'\nexport const plural = (n: number, word: Query) => `${n} ${word}`\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error shared may not import core: src/shared/plural.ts → src/core/search.ts')
    expect(output).toContain('shared may import nothing of ours')
    expect(output).toContain('no React or I/O')
  })

  it('fails when shared imports React', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/shared/plural.ts': "import { version } from 'react'\nexport const plural = (n: number, word: string) => `${n} ${word}${version}`\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error shared may not use this package: src/shared/plural.ts →')
    expect(output).toContain('no React or I/O')
  })

  it('fails when shared uses a Node built-in', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/shared/plural.ts': "import { EOL } from 'node:os'\nexport const plural = (n: number, word: string) => `${n} ${word}${EOL}`\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error shared may not use this package: src/shared/plural.ts → os')
  })

  it('fails when a feature uses a package, saying features may import only core and shared, and no package', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/features/search.ts': "import { parse } from 'yaml'\nexport const search = (q: string) => [parse(q)]\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error features may not use this package: src/features/search.ts →')
    expect(output).toContain('node_modules/yaml/')
    expect(output).toContain('features may import only core and shared, and use no packages')
  })

  it('fails when a feature uses a Node built-in', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/features/search.ts': "import { readFileSync } from 'node:fs'\nexport const search = () => readFileSync\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error features may not use this package: src/features/search.ts → fs')
  })

  it('fails when a feature\'s server code uses a Node built-in: server code belongs to the server Layer', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/features/search.server.ts': "import { readFileSync } from 'node:fs'\nexport const searchOnServer = () => readFileSync\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error features may not use this package: src/features/search.server.ts → fs')
  })

  it('fails when the server imports a feature, saying the server may import only core and shared, and its packages', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/server/search.ts': "import { search } from '../features/search'\nexport const searchOnServer = (q: string) => search(q)\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error server may not import features: src/server/search.ts → src/features/search.ts')
    expect(output).toContain('server may import only core and shared, and use no packages and no Node built-ins')
  })

  it('fails when the server uses a Node built-in, saying it may use no packages and no Node built-ins', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/server/search.ts': "import { readFileSync } from 'node:fs'\nexport const searchOnServer = () => readFileSync\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error server may not use this package: src/server/search.ts → fs')
    expect(output).toContain('server may import only core and shared, and use no packages and no Node built-ins')
  })

  it('fails when a server test uses a Node built-in', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/server/search.test.ts':
        "import { readFileSync } from 'node:fs'\nimport { expect, it } from 'vitest'\nimport { searchOnServer } from './search'\nit('finds', () => expect(searchOnServer('a')).toContain(readFileSync))\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error server may not use this package: src/server/search.test.ts → fs')
  })

  it('fails when an Adapter in infrastructure imports a function from the server, saying it may import only types', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/infrastructure/fileSearch.ts':
        "import { searchOnServer } from '../server/search'\nexport const fileSearch = async (q: string) => searchOnServer(q)\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain(
      'error infrastructure may import only types from server: src/infrastructure/fileSearch.ts → src/server/search.ts',
    )
  })

  it('fails when the server uses a package not on its list', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/server/search.ts': "import { useState } from 'react'\nexport const searchOnServer = () => useState\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error server may not use this package: src/server/search.ts →')
  })

  it('fails when the server uses TanStack Start, saying only the app may use the framework', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/server/search.ts':
        "import { createServerFn } from '@tanstack/react-start'\nexport const searchOnServer = createServerFn().handler(() => [])\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error only the app may use the framework: src/server/search.ts →')
  })

  it('fails when a client imports a hook, saying clients may import only core and shared', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/clients/searchApi.ts':
        "import { useSearch } from '../hooks/useSearch'\nexport const searchApi = (q: string) => useSearch(q)\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error clients may not import hooks: src/clients/searchApi.ts → src/hooks/useSearch.ts')
    expect(output).toContain('clients may import only core and shared, and use no packages')
  })

  it('fails when a feature uses TanStack Start, saying only the app may use the framework', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/features/search.ts':
        "import { createServerFn } from '@tanstack/react-start'\nexport const search = createServerFn().handler(() => [])\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error only the app may use the framework: src/features/search.ts →')
    expect(output).toContain('@tanstack/react-start')
  })

  it('fails when a client uses TanStack Router, saying only the app may use the framework', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/clients/searchApi.ts':
        "import { redirect } from '@tanstack/react-router'\nexport const searchApi = () => redirect({ to: '/' })\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error only the app may use the framework: src/clients/searchApi.ts →')
    expect(output).toContain('node_modules/@tanstack/react-router/')
  })

  it('fails when an end-to-end spec imports from the app, saying the end-to-end suite may import nothing from the app', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'e2e/search.spec.ts':
        "import { test } from '@playwright/test'\nimport type { Query } from '../src/core/search'\nconst query: Query = 'a'\ntest('searches', async ({ page }) => { await page.goto('/search?q=' + query) })\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error the end-to-end suite may not import the app: e2e/search.spec.ts → src/core/search.ts')
    expect(output).toContain('the end-to-end suite may import nothing from the app')
  })

  it('fails when the model comparison imports from the app but the server and infrastructure, saying it drives an Engine directly', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'model-comparison/comparison.ts':
        "import type { Query } from '../src/core/search'\nimport { searchOnServer } from '../src/server/search'\nexport const compared = (q: Query) => searchOnServer(q)\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain(
      'error the model comparison may import only the server and infrastructure: model-comparison/comparison.ts → src/core/search.ts',
    )
    expect(output).toContain('it drives an Engine directly')
  })
})

describe('task boundaries: fakes, and other files for tests and stories only', () => {
  const withFakes = {
    ...allowedTree,
    'src/fakes/search.ts': "import type { Query } from '../core/search'\nexport const fakeSearch = (q: Query) => [q]\n",
    'src/fakes/search.test.ts':
      "import { expect, it } from 'vitest'\nimport { fakeSearch } from './search'\nit('finds', () => expect(fakeSearch('a')).toEqual(['a']))\n",
    'src/hooks/useSearch.test.tsx':
      "import { renderHook } from '@testing-library/react'\nimport { it } from 'vitest'\nimport { fakeSearch } from '../fakes/search'\nimport { useSearch } from './useSearch'\nit('searches', () => renderHook(() => useSearch(fakeSearch('a')[0])))\n",
    'src/widgets/SearchResults.stories.tsx':
      "import { fakeSearch } from '../fakes/search'\nimport { SearchResults } from './SearchResults'\nimport { withSearch } from './withSearch'\nexport default { component: SearchResults, decorators: [withSearch], args: { found: fakeSearch('a') } }\n",
  }

  it('passes when tests and stories import a fake, and a widget story a Storybook decorator', () => {
    const { passed, output } = checkBoundaries(withFakes)

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when a file that is not a test or story imports a fake, saying fakes are for tests and stories only', () => {
    const { passed, output } = checkBoundaries({
      ...withFakes,
      'src/widgets/SearchResults.tsx':
        "import { fakeSearch } from '../fakes/search'\nexport const SearchResults = () => <p>{fakeSearch('a')}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error for tests and stories only: src/widgets/SearchResults.tsx → src/fakes/search.ts')
    expect(output).toContain('Only tests and stories may import the fakes')
  })

  it('fails when a widget that is not a story imports a Storybook decorator', () => {
    const { passed, output } = checkBoundaries({
      ...withFakes,
      'src/widgets/SearchResults.tsx':
        "import { withSearch } from './withSearch'\nexport const SearchResults = () => <p>{String(withSearch)}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error for tests and stories only: src/widgets/SearchResults.tsx → src/widgets/withSearch.tsx')
  })

  it('fails when a widget that is not a story imports Storybook', () => {
    const { passed, output } = checkBoundaries({
      ...withFakes,
      'src/widgets/SearchResults.tsx':
        "import type { Decorator } from '@storybook/react-vite'\nexport const SearchResults = (_: { d?: Decorator }) => <p />\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error widgets may not use this package: src/widgets/SearchResults.tsx →')
  })
})

describe('task boundaries: a feature folder, each file named for its role', () => {
  const withSearch = {
    ...allowedTree,
    'src/search/search.logic.ts':
      "export type Screen = { query: string; search: (q: string) => void }\nexport const prompt = (q: string) => (q ? q : 'Search')\n",
    'src/search/search.logic.test.ts':
      "import { expect, it } from 'vitest'\nimport { prompt } from './search.logic'\nit('prompts', () => expect(prompt('')).toBe('Search'))\n",
    'src/search/fakeFind.logic.ts': "export const fakeFind = async (q: string) => [q]\n",
    'src/search/useSearch.session.ts':
      "import { useQuery } from '@tanstack/react-query'\nimport { useState } from 'react'\nimport { prompt, type Screen } from './search.logic'\nexport const useSearch = (): Screen => { const [query, search] = useState(prompt('')); useQuery({ queryKey: [query] }); return { query, search } }\n",
    'src/search/useSearch.session.test.ts':
      "import { renderHook } from '@testing-library/react'\nimport { it } from 'vitest'\nimport { fakeFind } from './fakeFind.logic'\nimport { useSearch } from './useSearch.session'\nit('searches', () => renderHook(() => [useSearch(), fakeFind('a')]))\n",
    'src/search/SearchBox.view.tsx':
      "import { Input } from '@chakra-ui/react'\nexport const SearchBox = ({ query }: { query: string }) => <Input defaultValue={query} />\n",
    'src/search/SearchView.view.tsx':
      "import { Stack } from '@chakra-ui/react'\nimport type { Screen } from './search.logic'\nimport { SearchBox } from './SearchBox.view'\nexport const SearchView = ({ query }: Screen) => <Stack><SearchBox query={query} /></Stack>\n",
    'src/search/SearchView.view.stories.tsx':
      "import type { Meta } from '@storybook/react-vite'\nimport { SearchView } from './SearchView.view'\nexport default { component: SearchView } satisfies Meta<typeof SearchView>\n",
    'src/search/SearchPage.page.tsx':
      "import { Container } from '@chakra-ui/react'\nimport { SearchView } from './SearchView.view'\nimport { useSearch } from './useSearch.session'\nexport const SearchPage = () => <Container><SearchView {...useSearch()} /></Container>\n",
    'src/search/searchRoute.edge.ts':
      "import { createFileRoute } from '@tanstack/react-router'\nimport { readFileSync } from 'node:fs'\nimport { plural } from '../shared/plural'\nimport { SearchPage } from './SearchPage.page'\nexport const route = { component: SearchPage, file: readFileSync, at: createFileRoute, n: plural }\n",
    'src/widgets/SearchResults.tsx':
      "import { SearchView } from '../search/SearchView.view'\nimport { useSearch } from '../search/useSearch.session'\nexport const SearchResults = () => <SearchView {...useSearch()} />\n",
  }

  it('passes when each role imports only what it may, and the old Layers import a feature as their rules allow', () => {
    const { passed, output } = checkBoundaries(withSearch)

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when a view imports a session, naming the file, the import and what a view may import', () => {
    const { passed, output } = checkBoundaries({
      ...withSearch,
      'src/search/SearchView.view.tsx':
        "import { useSearch } from './useSearch.session'\nexport const SearchView = () => <p>{useSearch().query}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a view may not import a session: src/search/SearchView.view.tsx → src/search/useSearch.session.ts')
    expect(output).toContain('a view may import only views and types from logic')
  })

  it('fails when a view imports more than types from logic', () => {
    const { passed, output } = checkBoundaries({
      ...withSearch,
      'src/search/SearchView.view.tsx':
        "import { prompt } from './search.logic'\nexport const SearchView = () => <p>{prompt('')}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a view may import only types from logic: src/search/SearchView.view.tsx → src/search/search.logic.ts')
  })

  it('fails when logic uses a package, saying only edge files may', () => {
    const { passed, output } = checkBoundaries({
      ...withSearch,
      'src/search/search.logic.ts': "import { parse } from 'yaml'\nexport type Screen = { query: string; search: (q: string) => void }\nexport const prompt = (q: string) => parse(q)\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a logic file may not use this package: src/search/search.logic.ts →')
    expect(output).toContain('Only edge files may use packages, Node built-ins, fetch, the environment or the framework')
  })

  it('fails when logic uses a Node built-in', () => {
    const { passed, output } = checkBoundaries({
      ...withSearch,
      'src/search/search.logic.ts': "import { readFileSync } from 'node:fs'\nexport type Screen = { query: string; search: (q: string) => void }\nexport const prompt = (q: string) => readFileSync(q, 'utf8')\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a logic file may not use this package: src/search/search.logic.ts → fs')
  })

  it('fails when a session uses the framework, saying only edge files may', () => {
    const { passed, output } = checkBoundaries({
      ...withSearch,
      'src/search/useSearch.session.ts':
        "import { useNavigate } from '@tanstack/react-router'\nexport const useSearch = () => ({ query: '', search: useNavigate() })\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a session may not use this package: src/search/useSearch.session.ts →')
    expect(output).toContain('node_modules/@tanstack/react-router/')
  })

  it('fails when logic imports an old Layer: only edge files may', () => {
    const { passed, output } = checkBoundaries({
      ...withSearch,
      'src/search/search.logic.ts':
        "import { plural } from '../shared/plural'\nexport type Screen = { query: string; search: (q: string) => void }\nexport const prompt = (q: string) => plural(1, q)\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a logic file may not import the old Layers: src/search/search.logic.ts → src/shared/plural.ts')
  })

  it('fails when a file in a feature folder has no role in its name', () => {
    const { passed, output } = checkBoundaries({ ...withSearch, 'src/search/helper.ts': 'export const helper = 1\n' })

    expect(passed).toBe(false)
    expect(output).toContain('error has no role: src/search/helper.ts')
  })

  it('fails when a file that is not a test or story imports a feature\'s fake', () => {
    const { passed, output } = checkBoundaries({
      ...withSearch,
      'src/search/useSearch.session.ts':
        "import { fakeFind } from './fakeFind.logic'\nexport const useSearch = () => ({ query: '', search: fakeFind })\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error for tests and stories only: src/search/useSearch.session.ts → src/search/fakeFind.logic.ts')
  })

  it('fails when an old Layer imports a role its rule does not allow from a feature', () => {
    const { passed, output } = checkBoundaries({
      ...withSearch,
      'src/hooks/useSearch.ts':
        "import { SearchView } from '../search/SearchView.view'\nexport const useSearch = () => SearchView\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error hooks may import only the logic and sessions of a feature: src/hooks/useSearch.ts → src/search/SearchView.view.tsx')
  })
})

describe('task boundaries: the Assistant\'s folder', () => {
  const withAssistant = {
    ...allowedTree,
    'src/shell/devSwitches.logic.ts': "export const allOff = { 'assistant.slow': false }\n",
    'src/assistant/engine.logic.ts':
      "import { allOff } from '../shell/devSwitches.logic'\nimport prompt from './systemPrompt.logic.md?raw'\nexport const reply = (q: string) => [q, prompt, allOff]\n",
    'src/assistant/systemPrompt.logic.md': 'You are the assistant.\n',
    'src/assistant/openAiChat.edge.ts':
      "import { createServer } from 'node:http'\nimport { reply } from './engine.logic'\nexport const openAiChat = () => [createServer, reply]\n",
    'model-comparison/comparison.ts':
      "import { reply } from '../src/assistant/engine.logic'\nimport { openAiChat } from '../src/assistant/openAiChat.edge'\nexport const compared = (q: string) => [reply(q), openAiChat()]\n",
    'model-comparison/comparison.test.ts':
      "import { expect, it } from 'vitest'\nimport { compared } from './comparison'\nit('compares', () => expect(compared('a')).toBeDefined())\n",
  }

  it('passes when its logic imports the shell\'s logic, and reads a text file named for its role', () => {
    const { passed, output } = checkBoundaries(withAssistant)

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when its logic uses a Node built-in, saying only edge files may', () => {
    const { passed, output } = checkBoundaries({
      ...withAssistant,
      'src/assistant/engine.logic.ts': "import { request } from 'node:http'\nexport const reply = () => request\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a logic file may not use this package: src/assistant/engine.logic.ts → http')
    expect(output).toContain('Only edge files may use packages, Node built-ins, fetch, the environment or the framework')
  })

  it('fails when its logic imports an old Layer, core included', () => {
    const { passed, output } = checkBoundaries({
      ...withAssistant,
      'src/assistant/engine.logic.ts': "import { normalise } from '../core/search'\nexport const reply = (q: string) => normalise(q)\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a logic file may not import the old Layers: src/assistant/engine.logic.ts → src/core/search.ts')
    expect(output).toContain('a logic file may import only logic, and use no packages')
  })

  it('passes when a view formats a Reply\'s markdown with react-markdown, remark-gfm and remend', () => {
    const { passed, output } = checkBoundaries({
      ...withAssistant,
      'src/assistant/ChatMessages.view.tsx':
        "import Markdown from 'react-markdown'\nimport remarkGfm from 'remark-gfm'\nimport remend from 'remend'\nexport const ChatMessages = ({ text }: { text: string }) => <Markdown remarkPlugins={[remarkGfm]}>{remend(text)}</Markdown>\n",
    })

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when a view uses a package not on its list, naming the packages it may use', () => {
    const { passed, output } = checkBoundaries({
      ...withAssistant,
      'src/assistant/ChatMessages.view.tsx':
        "import { useQuery } from '@tanstack/react-query'\nexport const ChatMessages = () => <p>{String(useQuery)}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a view may not use this package: src/assistant/ChatMessages.view.tsx → node_modules/@tanstack/react-query/')
    expect(output).toContain('and use only the packages react, @chakra-ui/react, react-markdown, remark-gfm, remend')
  })

  it('fails when a page uses a markdown package: only a view may', () => {
    const { passed, output } = checkBoundaries({
      ...withAssistant,
      'src/assistant/AssistantPage.page.tsx':
        "import Markdown from 'react-markdown'\nexport const AssistantPage = () => <Markdown>hello</Markdown>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error a page may not use this package: src/assistant/AssistantPage.page.tsx → node_modules/react-markdown/')
  })

  it('fails when the text file its logic reads has no role in its name', () => {
    const { passed, output } = checkBoundaries({
      ...withAssistant,
      'src/assistant/engine.logic.ts': "import prompt from './systemPrompt.md?raw'\nexport const reply = () => prompt\n",
      'src/assistant/systemPrompt.md': 'You are the assistant.\n',
    })

    expect(passed).toBe(false)
    expect(output).toContain('error has no role: src/assistant/systemPrompt.md')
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

describe('task lint: in a feature folder, only edge files reach outside', () => {
  const asks = "export const ask = () => fetch('http://localhost:11434/v1/chat/completions')\n"
  const reads = 'export const engine = () => process.env.ASSISTANT_ENGINE\n'

  it('fails when an Assistant logic file uses fetch, saying only edge files may', () => {
    const { passed, output } = lint('src/assistant/modelEngine.logic.ts', asks)

    expect(passed).toBe(false)
    expect(output).toContain("Unexpected use of 'fetch'. Only edge files may use fetch, the environment")
  })

  it('fails when an Assistant logic test reads the environment', () => {
    const { passed, output } = lint('src/assistant/modelEngine.logic.test.ts', reads)

    expect(passed).toBe(false)
    expect(output).toContain("Unexpected use of 'process'. Only edge files may use fetch, the environment")
  })

  it('passes when an Assistant edge file uses fetch and reads the environment', () => {
    const { passed, output } = lint('src/assistant/openAiChat.edge.ts', asks + reads)

    expect(output).toBe('')
    expect(passed).toBe(true)
  })
})

describe('task boundaries: the shell is a feature folder too', () => {
  const withShell = {
    ...allowedTree,
    'src/shell/InAppLink.view.tsx':
      "import { Link } from '@chakra-ui/react'\nexport const InAppLink = ({ href }: { href: string }) => <Link href={href} />\n",
    'src/shell/useAddresses.session.ts': "import { use } from 'react'\nexport const useAddresses = () => use\n",
    'src/components/Results.tsx':
      "import { InAppLink } from '../shell/InAppLink.view'\nexport const Results = ({ items }: { items: string[] }) => <InAppLink href={items[0]} />\n",
  }

  it('passes when a component shows a view of the shell', () => {
    const { passed, output } = checkBoundaries(withShell)

    expect(output).toContain('no dependency violations found')
    expect(passed).toBe(true)
  })

  it('fails when a component imports a session of the shell', () => {
    const { passed, output } = checkBoundaries({
      ...withShell,
      'src/components/Results.tsx':
        "import { useAddresses } from '../shell/useAddresses.session'\nexport const Results = () => <p>{String(useAddresses)}</p>\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain(
      'error components may import only the logic and views of a feature: src/components/Results.tsx → src/shell/useAddresses.session.ts',
    )
  })

  it('fails when a file in the shell has no role in its name', () => {
    const { passed, output } = checkBoundaries({ ...withShell, 'src/shell/helper.ts': 'export const helper = 1\n' })

    expect(passed).toBe(false)
    expect(output).toContain('error has no role: src/shell/helper.ts')
  })
})
