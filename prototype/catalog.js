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
const explorerDemo = location.pathname?.endsWith('/explorer.html') ||
  new URLSearchParams(location.search).get('demo') === 'explorer';
if (explorerDemo) {
  const extras = [
    ['Northstar/api','feature/payments',3,4], ['Northstar/dashboard','develop',0,42],
    ['Northstar/gateway','main',1,26], ['Northstar/notifications','fix/delivery',0,2880],
    ['Northstar/mobile/android','release/3.2',2,14], ['Northstar/mobile/ios','develop',0,104],
    ['Northstar/mobile/shared/design-kit','main',0,36], ['Northstar/mobile/shared/sdk','develop',1,288],
    ['Northstar/reports/backend','main',0,7], ['Northstar/reports/frontend','feature/export',3,75],
    ['Northstar/reports/workers/pdf','main',0,940], ['Northstar/reports/workers/scheduler','main',0,4380],
    ['Northstar/services/billing','fix/limits',2,480], ['Northstar/services/search','main',0,360],
    ['Atlas/apps/frontend','main',0,375], ['Atlas/apps/backend','develop',0,380],
    ['Atlas/infra','main',1,2445], ['Sandbox/experiments/renderer','dev',0,3500],
    ['Sandbox/cli','main',0,120], ['Tools/migrator','main',0,1700], ['Tools/inspector','main',0,200],
    ['Studio/mobile/android','main',1,190], ['Studio/mobile/ios','main',0,320],
  ];
  for (const [path,branch,changes,minutes] of extras)
    sampleProjects.push(['Demo/'+path,branch,changes,minutes]);
}
const initialProject = Math.max(
  0,
  sampleProjects.findIndex(([path]) => path === requestedPath),
);
const projectUrl = (page, path) => (explorerDemo && page === 'index' ? 'explorer' : page) + '.html?repo=' +
  encodeURIComponent(path) + (explorerDemo ? '&demo=explorer' : '');
