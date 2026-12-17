// Tests should time the game after Vite has compiled its own client graph.
// The real app still boots in an empty browser cache with normal scene loading.
// Scan only the entry under test. Old screenshot sessions can include copies
// of index.html and whole production bundles which aren't part of this graph.
export function qaGraph() {
  return {cacheDir:'node_modules/.vite-opensz-qa', optimizeDeps:{entries:['index.html']}}
}

export async function prepareStreet(server) {
  const client = server.environments.client
  const roots = ['/src/main.jsx', '/src/sz3/StreetGame.jsx', '/src/perf/DisplaySettings.jsx']
  await Promise.all(roots.map(entry => client.warmupRequest(entry)))
  await client.waitForRequestsIdle()
}
