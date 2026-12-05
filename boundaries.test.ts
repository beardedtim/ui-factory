import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const repo = import.meta.dirname

/** Runs the boundaries check (as `task boundaries` does) on a tree made of the given files. */
function checkBoundaries(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'boundaries-'))
  symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'))
  symlinkSync(join(repo, '.dependency-cruiser.cjs'), join(root, '.dependency-cruiser.cjs'))
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), source)
  }
  const run = spawnSync(join(repo, 'node_modules/.bin/depcruise'), ['src', '--output-type', 'err-long'], {
    cwd: root,
    encoding: 'utf8',
  })
  rmSync(root, { recursive: true, force: true })
  return { passed: run.status === 0, output: run.stdout + run.stderr }
}

const allowedTree = {
  'src/core/search.ts': 'export type Query = string\nexport const normalise = (q: Query) => q.trim()\n',
  'src/features/search.ts': "import { normalise } from '../core/search'\nexport const search = (q: string) => [normalise(q)]\n",
  'src/hooks/useSearch.ts':
    "import type { Query } from '../core/search'\nimport { search } from '../features/search'\nexport const useSearch = (q: Query) => search(q)\n",
  'src/components/Results.tsx':
    "import { Text } from '@chakra-ui/react'\nimport { label } from './label'\nexport const Results = ({ items }: { items: string[] }) => <Text>{label(items)}</Text>\n",
  'src/components/label.ts': "export const label = (items: string[]) => items.join(', ')\n",
  'src/widgets/SearchResults.tsx':
    "import { Results } from '../components/Results'\nimport { useSearch } from '../hooks/useSearch'\nexport const SearchResults = () => <Results items={useSearch('a')} />\n",
  'src/pages/SearchPage.tsx':
    "import { SearchResults } from '../widgets/SearchResults'\nexport const SearchPage = () => <SearchResults />\n",
  'src/app/routes/search.tsx':
    "import { SearchPage } from '../../pages/SearchPage'\nimport { normalise } from '../../core/search'\nexport const route = { component: SearchPage, normalise }\n",
}

describe('task boundaries', () => {
  it('passes when every layer imports only from its allowed list', () => {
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
    expect(output).toContain('error core may not import react: src/core/search.ts →')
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

  it('fails when a hook imports a component, saying hooks may import only features and types from core', () => {
    const { passed, output } = checkBoundaries({
      ...allowedTree,
      'src/hooks/useSearch.ts':
        "import { label } from '../components/label'\nexport const useSearch = (q: string) => label([q])\n",
    })

    expect(passed).toBe(false)
    expect(output).toContain('error hooks may not import components: src/hooks/useSearch.ts → src/components/label.ts')
    expect(output).toContain('hooks may import only features, and types from core')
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
})
