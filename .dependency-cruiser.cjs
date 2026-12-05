// Layer boundaries, checked by `task boundaries` (ADR 0006).
// An allow-list: every file under src/ is in exactly one Layer, and a Layer may import only from its own folder, the
// Layers it lists, and the packages it lists. Anything else fails, a new folder or package included.
const { builtinModules } = require('node:module')

// The framework, TanStack Start and Router: only the app may use it.
const framework = ['@tanstack/react-start', '@tanstack/react-router', '@tanstack/react-router-ssr-query']

// Each Layer: the Layers it may import (`typesFrom`: only `import type` from those), the packages it may use ('node:*'
// for every Node built-in), and the packages its tests and stories may use as well. Optional: its `folder` (by default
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

const onlyAppUsesFramework = {
  name: 'only the app may use the framework',
  comment: `Only the app may use TanStack Start and Router (${framework.join(', ')}): every other Layer is plain code.`,
  severity: 'error',
  from: { path: '^src/', pathNot: inFolder('app') },
  to: { path: framework.map(packagePattern) },
}

// Rules on a module count its dependents; together these two match every module, used or not.
const inNoLayer = { path: '^src/', pathNot: names.map(inFolder) }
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
  from: { pathNot: [...names.map(testFilesIn), '^model-comparison/.*\\.test\\.ts$'] },
  to: { path: names.map(testFilesIn) },
}

// The end-to-end suite (e2e/) is its own owned area: it tests the app as a user meets it, through a browser and HTTP.
const e2eImportsNoApp = {
  name: 'the end-to-end suite may not import the app',
  comment: 'the end-to-end suite may import nothing from the app (src/): it tests the app as a user meets it.',
  severity: 'error',
  from: { path: '^e2e/' },
  to: { path: '^src/' },
}

// The model comparison (model-comparison/) drives an Engine directly, so it may use only the server, where the Engines
// are, and infrastructure, where the Adapter that asks a model is.
const comparisonUsesOnlyEngines = {
  name: 'the model comparison may import only the server and infrastructure',
  comment: 'the model comparison may import only the server and infrastructure from the app (src/): it drives an Engine directly.',
  severity: 'error',
  from: { path: '^model-comparison/' },
  to: { path: '^src/', pathNot: [inFolder('server'), inFolder('infrastructure')] },
}

module.exports = {
  forbidden: [
    ...belongsToNoLayer,
    onlyTestsMayImport,
    onlyAppUsesFramework,
    ...Object.entries(layers).flatMap(([name, layer]) => rulesFor(name, layer)),
    e2eImportsNoApp,
    comparisonUsesOnlyEngines,
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    preserveSymlinks: true, // name a package node_modules/<package>/..., not by pnpm's real path
    tsPreCompilationDeps: true,
  },
}

// Who imports whom, for `task check` (ADR 0006): these Layers and every Layer that may import one of them, directly or
// through another Layer, types only included, in the order of their folders. A Layer for tests only, such as the fakes,
// is no Layer's import here: its own check runs every test and story that uses it. Run as a script,
// `node .dependency-cruiser.cjs hooks` prints one Layer a line: app, hooks, pages, widgets.
const importersOf = (name) =>
  names.filter((other) => [...layers[other].imports, ...(layers[other].typesFrom ?? [])].includes(name))
function withImporters(touched) {
  const found = new Set(touched.filter((name) => names.includes(name)))
  for (const name of found) for (const importer of importersOf(name)) found.add(importer)
  return [...found].sort()
}

if (require.main === module) console.log(withImporters(process.argv.slice(2)).join('\n'))
