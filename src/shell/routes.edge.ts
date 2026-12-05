// The routes: which file answers at each Address, as the Framework's route tree, written as plain data (a virtual file
// route config). `vite.config.ts` names this file to the router's generator, which writes `routeTree.gen.edge.ts` from
// it. Files are named from this folder; a feature's route is an edge file in the feature's own folder.
type RouteNode =
  | { type: 'index'; file: string }
  | { type: 'route'; path: string; file: string }
  | { type: 'physical'; pathPrefix: string; directory: string }

export const routes: { type: 'root'; file: string; children: RouteNode[] } = {
  type: 'root',
  file: 'rootRoute.edge.tsx',
  children: [
    { type: 'index', file: 'homeRoute.edge.tsx' },
    { type: 'route', path: '/search', file: '../search/searchRoute.edge.tsx' },
    // The Assistant's routes, still named for their Addresses in the old app Layer: every route file in that folder,
    // until the Assistant moves into its own (feature-roles tickets 04 and 05).
    { type: 'physical', pathPrefix: '', directory: '../app/routes' },
  ],
}
