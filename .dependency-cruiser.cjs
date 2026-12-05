// Layer boundaries, checked by `task boundaries`.
// Each layer may import from inside its own folder, and from the layers listed here. Anything else fails.
// Every layer may also `import type` from core: core is the shared domain vocabulary.
const mayImport = {
  core: [], // nothing of ours, and no React
  features: ['core'],
  hooks: ['features'],
  components: [], // Chakra, and react-markdown with remark-gfm and remend to format a Reply
  widgets: ['hooks', 'components'],
  pages: ['widgets'],
  app: ['core', 'features', 'hooks', 'components', 'widgets', 'pages'],
}

const layers = Object.keys(mayImport)

const allowedList = (layer) => {
  if (layer === 'core') return 'core may not import any other layer'
  const allowed = mayImport[layer].join(', ')
  if (mayImport[layer].includes('core')) return `${layer} may import only ${allowed}`
  return `${layer} may import only ${allowed ? `${allowed}, and ` : ''}types from core`
}

const forbiddenImport = (layer, other) =>
  other === 'core'
    ? {
        name: `${layer} may import only types from core`,
        to: { path: '^src/core/', dependencyTypesNot: ['type-only'] },
      }
    : {
        name: `${layer} may not import ${other}`,
        to: { path: `^src/${other}/` },
      }

const layerRules = layers.flatMap((layer) =>
  layers
    .filter((other) => other !== layer && !mayImport[layer].includes(other))
    .map((other) => ({
      ...forbiddenImport(layer, other),
      comment: allowedList(layer),
      severity: 'error',
      from: { path: `^src/${layer}/` },
    })),
)

module.exports = {
  forbidden: [
    ...layerRules,
    {
      name: 'core may not import react',
      comment: 'core is pure domain logic: no React',
      severity: 'error',
      from: { path: '^src/core/' },
      to: { path: 'node_modules/(@types/)?react(-dom)?/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
  },
}
