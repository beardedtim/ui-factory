// Boundaries, checked by `task boundaries` (ADR 0013).
// An allow-list: every file under src/ sits directly in a feature folder (src/<feature>/<file>, the shell being one)
// and carries its role in its name, before its extension and before `.test`, `.stories` or `.contract`
// (`SearchView.view.tsx`, `search.logic.test.ts`). A text file that code reads carries its role too
// (`assistantSystemPrompt.logic.md`). A role may import only its own role, the roles it lists and the packages it
// lists. Anything else fails, a new package included. No feature is named here: any folder under src/ is one.

const storybook = ['@storybook/react-vite', 'storybook']
const onlyEdge = 'Only edge files may use packages, Node built-ins, fetch, the environment or the framework.'

// Each role: the roles it may import from any feature, its own always (`typesFrom`: only `import type` from those),
// the packages it may use (`any`: every package and Node built-in), and the packages its tests and stories may use as
// well.
const any = 'any'
const roles = {
  logic: { imports: [], packages: [], tests: ['vitest'], note: `Plain code. ${onlyEdge}` },
  session: {
    imports: ['logic'],
    packages: ['react', '@tanstack/react-query'],
    tests: ['vitest', '@testing-library/react'],
    note: `A hook that gives a live Screen, reaching the outside only through what the provider at the top hands it. ${onlyEdge}`,
  },
  view: {
    imports: [],
    typesFrom: ['logic'],
    // react-markdown, remark-gfm and remend format a Reply's markdown; the TipTap packages show a Document's text.
    packages: [
      'react',
      '@chakra-ui/react',
      'react-markdown',
      'remark-gfm',
      'remend',
      '@tiptap/react',
      '@tiptap/starter-kit',
      '@tiptap/markdown',
    ],
    tests: storybook,
    note: `Takes a Screen as props, and may keep state about the look with useState, nothing else. ${onlyEdge}`,
  },
  page: {
    imports: ['view', 'session'],
    typesFrom: ['logic'],
    packages: ['react', '@chakra-ui/react'],
    tests: storybook,
    note: `Calls Sessions and arranges Views. ${onlyEdge}`,
  },
  edge: {
    imports: ['logic', 'session', 'view', 'page'],
    packages: any,
    note: 'Server functions, routes, Adapters: whatever touches the framework or the outside.',
  },
}
const roleNames = Object.keys(roles)

const inFeature = '^src/[^/]+/[^/]+$'
const roleFile = (role) => `^src/[^/]+/[^/]+\\.${role}(\\.(test|stories|contract))?\\.(tsx?|md)$`
// The tests, stories and Contract tests, and the Fakes (`fakeDocuments.logic.ts`).
const testFiles = '^src/[^/]+/([^/]+\\.(test|stories|contract)\\.tsx?|fake[A-Z][^/]*)$'
const plural = { logic: 'logic', session: 'sessions', view: 'views', page: 'pages', edge: 'edge files' }
const a = (role) => (role === 'logic' ? 'a logic file' : role === 'edge' ? 'an edge file' : `a ${role}`)
const list = (items) => new Intl.ListFormat('en', { type: 'conjunction' }).format(items)

const describeRole = (role, { imports, typesFrom = [], packages, tests, note }) => {
  const ours = [...[role, ...imports].map((other) => plural[other]), ...typesFrom.map((other) => `types from ${other}`)]
  return [
    `${a(role)} may import only ${list(ours)},`,
    packages.length ? `and use only the packages ${packages.join(', ')}` : 'and use no packages and no Node built-ins',
    `(in tests and stories also ${tests.join(', ')}).`,
    note,
  ].join(' ')
}

// In node_modules, or left bare (packages of types only).
const packagePattern = (pkg) => `(^|node_modules/)(@types/)?${pkg.replace(/[.+]/g, '\\$&')}(/|$)`

const rulesFor = (role, spec) => {
  const { imports, typesFrom = [], packages, tests } = spec
  if (packages === any) return []
  const rule = (r) => ({ ...r, severity: 'error', comment: describeRole(role, spec), from: r.from ?? { path: roleFile(role) } })
  const others = roleNames.filter((other) => other !== role && !imports.includes(other))
  const mayUse = (from, allowed) =>
    rule({ name: `${a(role)} may not use this package`, from, to: { pathNot: ['^src/', ...allowed.map(packagePattern)] } })
  return [
    // Its tests and stories may still run the other role's Contract tests and use its Fakes.
    ...others.map((other) =>
      typesFrom.includes(other)
        ? rule({
            name: `${a(role)} may import only types from ${other}`,
            to: { path: roleFile(other), pathNot: testFiles, dependencyTypesNot: ['type-only'] },
          })
        : rule({ name: `${a(role)} may not import ${a(other)}`, to: { path: roleFile(other) } }),
    ),
    mayUse({ path: roleFile(role), pathNot: testFiles }, packages),
    mayUse({ path: roleFile(role) }, [...packages, ...tests]),
  ]
}

// A rule on a module counts its dependents; together these two match every module, used or not.
const everyFile = (rule) =>
  [{ numberOfDependentsLessThan: 1 }, { numberOfDependentsMoreThan: 0 }].map((count) => ({
    ...rule,
    severity: 'error',
    module: { ...rule.module, ...count },
    from: {},
  }))

const isInNoFeatureFolder = everyFile({
  name: 'is in no feature folder',
  comment:
    'Every file under src/ sits directly in a feature folder, src/<feature>/<file>: move it into one, or into a new one, which needs no rule (ADR 0013).',
  module: { path: '^src/', pathNot: inFeature },
})

const hasNoRole = everyFile({
  name: 'has no role',
  comment: `Every file in a feature folder has its role in its name (ADR 0013): ${roleNames.join(', ')}, as in SearchView.view.tsx or search.logic.test.ts.`,
  module: { path: inFeature, pathNot: roleNames.map(roleFile) },
})

const onlyTestsMayImport = {
  name: 'for tests and stories only',
  comment: 'Only tests and stories may import the Fakes, the Contract tests, and the other tests and stories.',
  severity: 'error',
  from: { pathNot: [testFiles, '^model-comparison/.*\\.test\\.ts$'] },
  to: { path: testFiles },
}

// The end-to-end suite (e2e/) tests the app as a user meets it, through a browser and HTTP.
const e2eImportsNoApp = {
  name: 'the end-to-end suite may not import the app',
  comment: 'the end-to-end suite may import nothing from the app (src/): it tests the app as a user meets it.',
  severity: 'error',
  from: { path: '^e2e/' },
  to: { path: '^src/' },
}

// The model comparison (model-comparison/) drives an Engine directly: the Engines are logic, and the Adapter that asks
// a model, and the one that finds documents, are edge files.
const comparisonShowsNoScreen = {
  name: 'the model comparison may import only logic and edge files',
  comment:
    'the model comparison may import only logic and edge files from the app (src/): it drives an Engine directly, and shows no screen.',
  severity: 'error',
  from: { path: '^model-comparison/' },
  to: { path: '^src/', pathNot: [roleFile('logic'), roleFile('edge')] },
}

module.exports = {
  forbidden: [
    ...isInNoFeatureFolder,
    ...hasNoRole,
    onlyTestsMayImport,
    ...Object.entries(roles).flatMap(([role, spec]) => rulesFor(role, spec)),
    e2eImportsNoApp,
    comparisonShowsNoScreen,
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    preserveSymlinks: true, // name a package node_modules/<package>/..., not by pnpm's real path
    tsPreCompilationDeps: true,
  },
}
