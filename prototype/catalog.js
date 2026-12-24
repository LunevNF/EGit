// Shared demo identities. Resolve known paths only, never use a query as a filesystem path.
const sampleProjects = [
  ['Orbit/orbit-api', 'feature/session-cache', 3],
  ['Orbit/orbit-web', 'develop', 0],
  ['Orbit/orbit-api/tools/cli', 'main', 0],
  ['Orbit/orbit-api/tools/sdk', 'release/2.5', 1],
  ['Orbit/mobile/android', 'fix/navigation', 4],
  ['Orbit/mobile/ios', 'main', 0],
  ['Orbit/labs/experiments/orbit-api', 'exp/metrics', 2],
  ['Atlas/design-system', 'main', 1],
  ['Atlas/apps/atlas-mobile', 'release/1.2.0', 2],
  ['Atlas/apps/atlas-desktop', 'main', 0],
  ['Atlas/tools/mock', 'develop', 3],
  ['Lab/infrastructure', 'main', 1],
  ['Lab/cli', 'hotfix/args', 0],
  ['Demo/Cinema/backend', 'feature/checkout', 0],
  ['Demo/Cinema/backend/tools/sdk', 'develop', 1],
  ['Demo/Cinema/frontend', 'release/2.5', 2],
  ['Demo/Studio/backend', 'main', 0],
  ['Demo/Studio/frontend', 'feature/dashboard', 2],
];
const requestedPath = new URLSearchParams(location.search).get('repo');
const initialProject = Math.max(
  0,
  sampleProjects.findIndex(([path]) => path === requestedPath),
);
const projectUrl = (page, path) => page + '.html?repo=' + encodeURIComponent(path);
