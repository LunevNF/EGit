'use strict';

// The prototype never reads the filesystem or contacts a remote.
const demoSync = new Map();
function demoStatus(p) {
  const local = states.get(p.index);
  const branch = local?.branch ?? p.branch;
  const remote = p.name === 'sdk' ? null : 'origin';
  const {ahead,behind} = demoSync.get(p.path) ?? {
    ahead:(local?.ahead || 0) + (p.name === 'frontend' ? 2 : 0),
    behind:p.name === 'backend' ? 3 : 0,
  };
  const changed = local?.dirty.length ?? p.changes ?? 0;
  return {branch,changed,conflicts:0,ahead,behind,remote,upstream:remote && remote + '/' + branch,
    pull_id:remote && behind && !ahead && !changed ? p.path : null,
    push_id:remote && ahead && !behind ? p.path : null,
    fetch_id:remote ? p.path : null};
}
window.demoProjectSync = {
  autoStatus:true,
  readStatus:async p => demoStatus(p),
  async fetchProject(p) {
    await new Promise(resolve => setTimeout(resolve, 450));
    const {ahead,behind} = demoStatus(p);
    demoSync.set(p.path,{ahead,behind:behind + Number(!ahead)});
    return demoStatus(p);
  },
  async syncProject(p,action,id) {
    await new Promise(resolve => setTimeout(resolve, 450));
    const s = demoStatus(p);
    if (!id || id !== s[action+'_id']) throw Error(t('batch.unavailable'));
    demoSync.set(p.path,{ahead:0,behind:0});
    return demoStatus(p);
  },
};
