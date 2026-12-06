// The routes: which file answers at each Address, as the Framework's route tree, written as plain data (a virtual file
// route config). `vite.config.ts` names this file to the router's generator, which writes `routeTree.gen.edge.ts` from
// it. Files are named from this folder; a feature's route is an edge file in the feature's own folder.
type RouteNode = { type: 'index'; file: string } | { type: 'route'; path: string; file: string; children?: RouteNode[] }

export const routes: { type: 'root'; file: string; children: RouteNode[] } = {
  type: 'root',
  file: 'rootRoute.edge.tsx',
  children: [
    { type: 'index', file: 'homeRoute.edge.tsx' },
    { type: 'route', path: '/search', file: '../search/searchRoute.edge.tsx' },
    { type: 'route', path: '/assistant/{-$id}', file: '../assistant/assistantRoute.edge.tsx' },
    // The app's own Assistant API, at the default Assistant API base URL.
    { type: 'route', path: '/api/assistant/questions', file: '../assistant/questionsRoute.edge.ts' },
    {
      type: 'route',
      path: '/api/assistant/conversations',
      file: '../assistant/conversationsRoute.edge.ts',
      children: [{ type: 'route', path: '/$id', file: '../assistant/conversationRoute.edge.ts' }],
    },
    { type: 'route', path: '/api/assistant/workspaces/$id', file: '../assistant/workspaceRoute.edge.ts' },
  ],
}
