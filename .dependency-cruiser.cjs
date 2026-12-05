// Boundaries, checked by `task boundaries` (ADR 0006, ADR 0012).
// An allow-list: every file under src/ is in exactly one Layer, or in a feature folder with its role in its name. A
// Layer may import only from its own folder, the Layers it lists, the roles of a feature it lists, and the packages it
// lists; a role likewise. Anything else fails, a new folder or package included.
const { builtinModules } = require('node:module')

// The framework, TanStack Start and Router: only the app may use it.
const framework = ['@tanstack/react-start', '@tanstack/react-router', '@tanstack/react-router-ssr-query']

// Each Layer: the Layers it may import (`typesFrom`: only `import type` from those), the packages it may use ('node:*'
// for every Node built-in), and the packages its tests and stories may use as well. Optional: the roles it may import
// from a feature folder (`fromFeatures`, by default only logic), its `folder` (by default
// src/<name>/), its other files that only tests and stories use (`testFiles`, matched at the end of the path), or
// `forTestsOnly` if every file of it is one, and a `note` for its errors. Only tests and stories may
// import those files; any Layer's tests and stories may import a Layer that is `forTestsOnly`.
const layers = {
  core: {
    imports: ['shared'],
    packages: [],
    tests: ['vitest'],
    testFiles: ['\\.contract\\.ts'], // the contract tests of its interfaces
    note: 'Pure domain logic and types: no React or I/O.',
  },
  shared: {
    imports: [],
    packages: [],
    tests: ['vitest'],
    note: 'Pure helpers every Layer may use: no React or I/O.',
  },
  features: {
    imports: ['core', 'shared'],
    packages: [],
    tests: ['vitest'],
    note: 'Pure feature logic: no framework and no I/O.',
  },
  server: {
    imports: ['core', 'shared'],
    packages: [],
    tests: ['vitest'],
    testFiles: ['\\.contract\\.ts', '\\bfake[A-Z]\\w*\\.ts'], // the Contract tests of what it asks of infrastructure, and its fakes
    note: "The app's own Assistant API, and the search and Manifest answers: plain code, given everything it needs by the app's wiring, and reaching the outside only through the Adapters in infrastructure.",
  },
  infrastructure: {
    imports: ['core', 'shared'],
    typesFrom: ['server'],
    packages: ['node:*'],
    tests: ['vitest'],
    testFiles: ['\\bfake[A-Z]\\w*\\.ts'], // its stand-ins for the outside systems
    note: 'One Adapter per outside system, each doing what a type the server wrote says; only the app reads settings.',
  },
  clients: {
    imports: ['core', 'shared'],
    packages: [],
    tests: ['vitest'],
    note: "The browser's adapters to the outside, through the fetch it is given.",
  },
  hooks: {
    imports: ['features', 'shared'],
    typesFrom: ['core'],
    fromFeatures: ['logic', 'session'],
    packages: ['react', '@tanstack/react-query'],
    tests: ['vitest', '@testing-library/react'],
  },
  components: {
    imports: ['shared'],
    typesFrom: ['core'],
    packages: ['react', '@chakra-ui/react', 'react-markdown', 'remark-gfm', 'remend'],
    tests: ['@storybook/react-vite', 'storybook'],
  },
  widgets: {
    imports: ['hooks', 'components', 'shared'],
    typesFrom: ['core'],
    fromFeatures: ['logic', 'session', 'view'],
    packages: ['react', '@chakra-ui/react'],
    tests: ['@storybook/react-vite', 'storybook', '@tanstack/react-query'],
    testFiles: ['\\bwith[A-Z]\\w*\\.tsx'], // its Storybook decorators
  },
  pages: {
    imports: ['widgets', 'shared'],
    typesFrom: ['core'],
    packages: ['react', '@chakra-ui/react'],
    tests: ['@storybook/react-vite', 'storybook'],
  },
  app: {
    imports: ['core', 'features', 'clients', 'server', 'infrastructure', 'hooks', 'components', 'widgets', 'pages', 'shared'],
    fromFeatures: ['logic', 'session', 'view', 'page', 'edge'],
    packages: ['react', '@chakra-ui/react', '@tanstack/react-query', ...framework],
    tests: ['vitest'],
  },
  fakes: {
    imports: ['core', 'shared'],
    packages: [],
    tests: ['vitest'],
    forTestsOnly: true,
    note: 'One fake per core interface, for tests and stories only.',
  },
}

// Files that only tests and stories use, in every Layer: they may use the Layer's test packages too.
const testFiles = ['\\.test\\.tsx?', '\\.stories\\.tsx?']

// The features in the new shape (ADR 0012): one folder each under src/, every file's role in its name, before its
// extension and before `.test`, `.stories` or `.contract` (`SearchView.view.tsx`, `search.logic.test.ts`). A text file
// that code reads, such as the Assistant's system prompt, carries its role too (`assistantSystemPrompt.logic.md`).
const features = ['search', 'assistant']

const storybook = ['@storybook/react-vite', 'storybook']
const onlyEdge = 'Only edge files may use packages, Node built-ins, fetch, the environment or the framework.'

// Each role but edge: the roles it may import from any feature, its own always (`typesFrom`: only `import type` from
// those), the packages it may use, and the packages its tests and stories may use as well. An edge file may import
// anything. Every other role imports nothing from the old Layers, but those it lists (`oldLayers`) until they are gone:
// logic may import core, where the Assistant's types wait for feature-roles ticket 05, and the server, where the Dev
// switches wait for ticket 03. Both keep the logic rule: no package and no Node built-in.
const roles = {
  logic: { imports: [], oldLayers: ['core', 'server'], packages: [], tests: ['vitest'], note: `Plain code. ${onlyEdge}` },
  session: {
    imports: ['logic'],
    packages: ['react', '@tanstack/react-query'],
    tests: ['vitest', '@testing-library/react'],
    note: `A hook that gives a live Screen, reaching the outside only through what the provider at the top hands it. ${onlyEdge}`,
  },
  view: {
    imports: [],
    typesFrom: ['logic'],
    packages: ['react', '@chakra-ui/react'],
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
}
const roleNames = [...Object.keys(roles), 'edge']

const inFeature = `^src/(${features.join('|')})/`
const roleFile = (role) => `${inFeature}[^/]+\\.${role}(\\.(test|stories|contract))?\\.(tsx?|md)$`
// A feature's tests, stories and Contract tests, and its fakes (`fakeDocuments.logic.ts`).
const featureTestFiles = `${inFeature}([^/]+\\.(test|stories|contract)\\.tsx?|fake[A-Z][^/]*)$`
const plural = { logic: 'logic', session: 'sessions', view: 'views', page: 'pages', edge: 'edge files' }
const a = (role) => (role === 'logic' ? 'a logic file' : role === 'edge' ? 'an edge file' : `a ${role}`)

const names = Object.keys(layers)
const inFolder = (name) => `^${layers[name].folder ?? `src/${name}/`}`
const testFilesIn = (name) =>
  layers[name].forTestsOnly
    ? inFolder(name)
    : `${inFolder(name)}.*(${[...testFiles, ...(layers[name].testFiles ?? [])].join('|')})$`
const list = (items) => new Intl.ListFormat('en', { type: 'conjunction' }).format(items)

const describeLayer = (name, { imports, typesFrom = [], packages, tests, note }) => {
  const ours = [...imports, ...typesFrom.map((other) => `types from ${other}`)]
  return [
    `${name} may import ${ours.length ? `only ${list(ours)}` : 'nothing of ours'},`,
    packages.length ? `and use only the packages ${packages.join(', ')}` : 'and use no packages and no Node built-ins',
    tests.length ? `(in tests and stories also ${tests.join(', ')}).` : '(nor any in its tests and stories).',
    note,
  ]
    .filter(Boolean)
    .join(' ')
}

const escape = (pkg) => pkg.replace(/[.+]/g, '\\$&')
const packagePattern = (pkg) =>
  pkg === 'node:*'
    ? `^(${builtinModules.join('|')})$`
    : pkg.startsWith('node:')
      ? `^${escape(pkg.slice('node:'.length))}$`
      : `(^|node_modules/)(@types/)?${escape(pkg)}(/|$)` // in node_modules, or left bare (packages of types only)

const layerImport = (name, other, { imports, typesFrom = [] }) => {
  if (imports.includes(other) || layers[other].forTestsOnly) return []
  // Its tests and stories may still run the other Layer's Contract tests and use its fakes.
  if (typesFrom.includes(other))
    return [
      {
        name: `${name} may import only types from ${other}`,
        to: { path: inFolder(other), pathNot: testFilesIn(other), dependencyTypesNot: ['type-only'] },
      },
    ]
  return [{ name: `${name} may not import ${other}`, to: { path: inFolder(other) } }]
}

const rulesFor = (name, layer) => {
  const rule = (r) => ({ ...r, severity: 'error', comment: describeLayer(name, layer) })
  // The framework has its own rule, onlyAppUsesFramework.
  const usesOnly = (packages) => ({
    pathNot: ['^src/', ...names.map(inFolder), ...[...packages, ...framework].map(packagePattern)],
  })
  const mayUse = (from, packages) => rule({ name: `${name} may not use this package`, from, to: usesOnly(packages) })
  const onlyForTests = testFilesIn(name)
  const { packages, tests } = layer
  return [
    ...names
      .filter((other) => other !== name)
      .flatMap((other) => layerImport(name, other, layer))
      .map((r) => rule({ ...r, from: { path: inFolder(name) } })),
    mayUse({ path: inFolder(name), pathNot: onlyForTests }, packages),
    mayUse({ path: onlyForTests }, [...packages, ...tests]),
  ]
}

// What an old Layer may import from a feature folder: only the roles it lists.
const featureImports = (name, { fromFeatures = ['logic'] }) =>
  fromFeatures.length === roleNames.length
    ? []
    : [
        {
          name: `${name} may import only the ${list(fromFeatures.map((role) => plural[role]))} of a feature`,
          comment: `The old Layers may import from a feature folder only the roles their rule lists (ADR 0012): ${name}, the ${list(fromFeatures.map((role) => plural[role]))}.`,
          severity: 'error',
          from: { path: inFolder(name) },
          to: { path: inFeature, pathNot: fromFeatures.map(roleFile) },
        },
      ]

const describeRole = (role, { imports, typesFrom = [], oldLayers = [], packages, tests, note }) => {
  const ours = [
    ...[role, ...imports].map((other) => plural[other]),
    ...typesFrom.map((other) => `types from ${other}`),
    ...oldLayers.map((layer) => `the old ${layer} Layer`),
  ]
  return [
    `${a(role)} may import only ${list(ours)},`,
    packages.length ? `and use only the packages ${packages.join(', ')}` : 'and use no packages and no Node built-ins',
    `(in tests and stories also ${tests.join(', ')}).`,
    note,
  ].join(' ')
}

const rulesForRole = (role, spec) => {
  const rule = (r) => ({ ...r, severity: 'error', comment: describeRole(role, spec), from: r.from ?? { path: roleFile(role) } })
  const { imports, typesFrom = [], oldLayers = [], packages, tests } = spec
  const others = roleNames.filter((other) => other !== role && !imports.includes(other))
  const mayUse = (from, allowed) =>
    rule({ name: `${a(role)} may not use this package`, from, to: { pathNot: ['^src/', ...allowed.map(packagePattern)] } })
  return [
    ...others.map((other) =>
      typesFrom.includes(other)
        ? {
            name: `${a(role)} may import only types from ${other}`,
            to: { path: roleFile(other), pathNot: featureTestFiles, dependencyTypesNot: ['type-only'] },
          }
        : { name: `${a(role)} may not import ${a(other)}`, to: { path: roleFile(other) } },
    ),
    { name: `${a(role)} may not import the old Layers`, to: { path: '^src/', pathNot: [inFeature, ...oldLayers.map(inFolder)] } },
  ]
    .map(rule)
    .concat([
      mayUse({ path: roleFile(role), pathNot: featureTestFiles }, packages),
      mayUse({ path: roleFile(role) }, [...packages, ...tests]),
    ])
}

// A file in a feature folder with no role in its name; like belongsToNoLayer, matching every module, used or not.
const hasNoRole = [{ numberOfDependentsLessThan: 1 }, { numberOfDependentsMoreThan: 0 }].map((count) => ({
  name: 'has no role',
  comment: `Every file in a feature folder has its role in its name (ADR 0012): ${roleNames.join(', ')}, as in SearchView.view.tsx or search.logic.test.ts.`,
  severity: 'error',
  module: { path: inFeature, pathNot: roleNames.map(roleFile), ...count },
  from: {},
}))

const onlyAppUsesFramework = {
  name: 'only the app may use the framework',
  comment: `Only the app may use TanStack Start and Router (${framework.join(', ')}): every other Layer is plain code.`,
  severity: 'error',
  from: { path: '^src/', pathNot: [inFolder('app'), inFeature] },
  to: { path: framework.map(packagePattern) },
}

// Rules on a module count its dependents; together these two match every module, used or not.
const inNoLayer = { path: '^src/', pathNot: [...names.map(inFolder), inFeature] }
const belongsToNoLayer = [{ numberOfDependentsLessThan: 1 }, { numberOfDependentsMoreThan: 0 }].map((count) => ({
  name: 'belongs to no Layer',
  comment: `Every file under src/ is in one Layer: ${names.join(', ')}. Add a Layer here, or move the file into one.`,
  severity: 'error',
  module: { ...inNoLayer, ...count },
  from: {},
}))

const onlyTestsMayImport = {
  name: 'for tests and stories only',
  comment: 'Only tests and stories may import the fakes, the Storybook decorators, and the other files for tests and stories.',
  severity: 'error',
  from: { pathNot: [...names.map(testFilesIn), featureTestFiles, '^model-comparison/.*\\.test\\.ts$'] },
  to: { path: [...names.map(testFilesIn), featureTestFiles] },
}

// The end-to-end suite (e2e/) is its own owned area: it tests the app as a user meets it, through a browser and HTTP.
const e2eImportsNoApp = {
  name: 'the end-to-end suite may not import the app',
  comment: 'the end-to-end suite may import nothing from the app (src/): it tests the app as a user meets it.',
  severity: 'error',
  from: { path: '^e2e/' },
  to: { path: '^src/' },
}

// The model comparison (model-comparison/) drives an Engine directly, so it may use only the feature folders, where the
// Engines and the Adapter that asks a model are, and what is left of the server and infrastructure.
const comparisonUsesOnlyEngines = {
  name: 'the model comparison may import only the server and infrastructure',
  comment: 'the model comparison may import only the server and infrastructure from the app (src/): it drives an Engine directly.',
  severity: 'error',
  from: { path: '^model-comparison/' },
  to: { path: '^src/', pathNot: [inFolder('server'), inFolder('infrastructure'), inFeature] },
}

module.exports = {
  forbidden: [
    ...belongsToNoLayer,
    onlyTestsMayImport,
    onlyAppUsesFramework,
    ...Object.entries(layers).flatMap(([name, layer]) => rulesFor(name, layer)),
    ...Object.entries(layers).flatMap(([name, layer]) => featureImports(name, layer)),
    ...hasNoRole,
    ...Object.entries(roles).flatMap(([role, spec]) => rulesForRole(role, spec)),
    e2eImportsNoApp,
    comparisonUsesOnlyEngines,
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    preserveSymlinks: true, // name a package node_modules/<package>/..., not by pnpm's real path
    tsPreCompilationDeps: true,
  },
}
