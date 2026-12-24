'use strict';

// Keep filesystem entries separate from the repository index and sync targets.
window.folderBrowser = function (root, changed, discovered) {
  const levels = new Map(), pending = new Map();
  const key = window.projectKey;
  // Remember paths only. Revalidate each level against its parent on restart.
  const storageKey='explorer.levels:'+key(root || '');
  const visited=new Set();
  function remember() {
    try { window.localStorage?.setItem(storageKey,JSON.stringify([...visited])); }
    catch { /* Storage is optional. */ }
  }
  async function restore(selected) {
    try {
      const saved=JSON.parse(window.localStorage?.getItem(storageKey) || '[]');
      if(Array.isArray(saved)) for(const path of saved) {
        if(typeof path==='string' && path.startsWith(key(root)+'/')) visited.add(path);
      }
    } catch { /* Ignore damaged preferences. */ }
    if(!root) return;
    const selectedKey=key(selected || '');
    const selectedRead=selected && selectedKey!==key(root) ? read(selected,true) : null;
    const queue=[root];
    while(queue.length) {
      const batch=queue.splice(0,3);
      await Promise.all(batch.map(parent=>key(parent)===selectedKey && selectedRead ? selectedRead : read(parent,true)));
      for(const parent of batch) {
        for(const child of levels.get(key(parent))?.slice(1) || []) {
          if(key(child)===selectedKey || (visited.has(key(child)) && !pending.has(key(child)))) queue.push(child);
        }
      }
    }
  }
  function read(parent, quiet = false) {
    if (!parent || parent === '@outside' || !root) return;
    const id = key(parent);
    if (id !== key(root) && !id.startsWith(key(root) + '/')) return;
    const ticket = {};
    pending.set(id,ticket);
    return invoke('folders',{parent}).then(result=>{
      const [paths,projects]=Array.isArray(result?.[0]) ? result : [result,[]];
      if (pending.get(id)!==ticket || !Array.isArray(paths)) return;
      const previous = levels.get(id)?.slice(1);
      if (previous) for (const old of previous) {
        if (paths.includes(old)) continue;
        const prefix = key(old);
        for (const k of [...levels.keys(),...pending.keys()]) if (k===prefix || k.startsWith(prefix+'/')) {
          visited.delete(k);
          levels.delete(k);
          pending.delete(k);
        }
      }
      levels.set(id,[parent,...paths]);
      if(id!==key(root)) visited.add(id);
      if(id!==key(root) || previous) remember();
      const updated=projects.length && discovered?.(projects);
      if (!updated && previous && paths.length===previous.length && paths.every((p,i)=>p===previous[i])) return;
      changed();
    }).catch(error=>{ if (!quiet && pending.get(id)===ticket) message(String(error)); });
  }
  function create(parent) {
    modal(t('explorer.newFolder'), '<form id="newFolder"><p dir="auto" style="overflow-wrap:anywhere">' +
      esc(parent) + '</p><label>' + t('explorer.folderName') +
      '<input name="name" required autocomplete="off"></label><p role="alert"></p>' +
      '<button class="primary" type="submit">' + t('explorer.newFolder') + '</button></form>');
    const form = $('#newFolder');
    form.onsubmit = async event=>{
      event.preventDefault();
      const submit = form.querySelector('button');
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        const path = await invoke('create_folder',{parent,name:form.elements.name.value});
        if (form.isConnected && box.open) box.close();
        const id = key(parent);
        pending.delete(id);
        levels.set(id,[...new Set([...(levels.get(id)||[]),path])]);
        changed(path);
        read(parent,true);
      } catch(error) {
        form.querySelector('[role=alert]').textContent = String(error);
        submit.disabled=false;
      }
    };
  }
  return {root,read,restore,create,paths:()=>[...levels.values()].flat(),loaded:path=>levels.has(key(path))};
};
