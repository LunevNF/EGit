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
  return {branch,changed,conflicts:0,ahead,behind,remote,has_remote:Boolean(remote),upstream:remote && remote + '/' + branch,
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
    if(action==='push' && states.has(p.index))states.get(p.index).ahead=0;
    return demoStatus(p);
  },
};

// The same four actions apply to the current repository or to the catalog selection.
const syncActions = {
  refresh:['Обновить статус','sync'],
  fetch:['Извлечь','fetch'],
  pull:['Вытянуть','pull'],
  push:['Отправить','up'],
  stop:['Остановить','close'],
};
function setupSyncButtons(group) {
  group.classList.add('syncIcons');
  for(const button of group.querySelectorAll('button')){
    const action=button.dataset.command || button.dataset.do;
    const [label,glyph]=syncActions[action];
    button.removeAttribute('title');
    button.setAttribute('aria-label',label);
    button.innerHTML=icon(glyph,17);
  }
}
function renderRepoSync() {
  const toolbar=$('#sync');
  toolbar.replaceChildren();
  toolbar.hidden=view==='catalog';
  if(toolbar.hidden)return;
  toolbar.innerHTML=['refresh','fetch','pull','push'].map(action=>btn(action,'')).join('');
  setupSyncButtons(toolbar);
}

window.syncTipDetail = button => {
  const action=button.dataset.command || button.dataset.do;
  const batch=!!button.dataset.command;
  const status=batch?null:demoStatus({...projects[repo],index:repo});
  let target=batch?'Выбранные репозитории':projects[repo].name;
  if(batch && action==='refresh')target='Все репозитории в папке';
  if(batch && button.disabled)target=button.closest('.catalogSync').querySelector('input').disabled?
    'Операция недоступна':'Отметьте репозитории';
  if(!batch && action==='push')target+='. Исходящие: '+status.ahead;
  if(!batch && action==='pull')target+='. Входящие: '+status.behind;
  return target;
};
