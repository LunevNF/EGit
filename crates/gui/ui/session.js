// Persist only navigation. Never replay commands, dialogs, index operations or drafts.
function navigationStore(shell, snapshot) {
  const key = 'egit.navigation.v1.' + shell;
  const views = ['changes','history','flow','reviews','releases','server','hosting'];
  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(data)) return data.filter(r=>typeof r?.path==='string' && views.includes(r.view));
    } catch { /* Missing or disabled storage. */ }
    return [];
  }
  function restore(path) {
    const row = read().find(r=>!path || window.projectKey(r.path)===window.projectKey(path));
    if (!row) return null;
    const hash = s=>typeof s==='string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(s) ? s : '';
    return {
      path:row.path, root:typeof row.root==='string'?row.root:'',
      view:row.view, scopeRef:typeof row.scopeRef==='string'?row.scopeRef:'', selectedSha:hash(row.selectedSha), scope:hash(row.scope),
      file:typeof row.file==='string'?row.file:'', fileMode:row.fileMode,
      scroll:Number.isFinite(row.scroll)?Math.max(0,row.scroll):0,
      restorePanel:[1,2,3,4].includes(row.restorePanel)?row.restorePanel:undefined
    };
  }
  function save() {
    const item = snapshot();
    if (!item?.path || !views.includes(item.view)) return;
    try {
      const others = read().filter(r=>window.projectKey(r.path)!==window.projectKey(item.path));
      localStorage.setItem(key,JSON.stringify([item,...others.slice(0,49)]));
    } catch { /* Navigation must still work with read-only storage. */ }
  }
  let timer;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(save,120);
  }
  for (const event of ['click','keyup','scroll']) window.addEventListener(event,schedule,true);
  for (const event of ['pagehide','blur']) window.addEventListener(event,save);
  return {save,restore,schedule};
}
