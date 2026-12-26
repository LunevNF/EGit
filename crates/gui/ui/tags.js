'use strict';

function versionColor(name) {
  if (/^v?\d+\.\d+\.\d+$/.test(name)) return 'gold';
  return /-(rc|alpha|beta|pre)/i.test(name) ? 'purple' : 'blue';
}
function versionChip(name, hash, mode) {
  const hint = esc(t('tags.actions', {tag:name}));
  return '<span role="button" tabindex="0" aria-haspopup="menu" aria-label="'+hint+'" data-tip="'+hint+
    '" class="versionTag '+(mode === 'terminal' ? 'ref' : 'tag')+'" data-version="'+esc(name)+
    '" data-sha="'+esc(hash)+'" style="--c:var(--'+versionColor(name)+')">'+icon('tag',12)+
    '<span class="ell">'+esc(name)+'</span></span>';
}

const historyTagHost = {
  path: () => state.path,
  branch: () => state.branch,
  select(hash) {
    const index = entries().findIndex(c => c.hash === hash);
    if (index >= 0 && index !== state.commit) dispatch('commit:'+index);
  },
  async compare(a,b,file) {
    state.versionPair = new Map([[a.hash,a.tag],[b.hash,b.tag]]);
    state.pair = [a.hash,b.hash];
    await openPair(false,file);
  },
  async refresh(hash) {
    state.selected = hash;
    state.graphScroll = $('.scroll')?.scrollTop;
    state.commits = null;
    state.branchIndex = await readBranchIndex(state.path);
    await render('history');
  },
};
const tagContext = () => window.tagHost || historyTagHost;

function createCommitTag(c) {
  versionForm(tagContext().path(),c.hash,'tag','');
}

async function changeVersion(path,hash,op,value) {
  const host = tagContext();
  if (pending || host.path() !== path) return;
  lock(true);
  try {
    await invoke('history_action',{path,op,hash,value});
    if (op === 'remove-tag' || op === 'remove-safe-tag') sentVersions.get(path)?.delete(value);
    if (path === host.path()) await host.refresh(hash);
  } finally { lock(false); }
}

function versionForm(path, hash, op, name) {
  const branch = op === 'branch';
  if (branch && !window.tagHost) return createBranch(undefined,{path,hash,name});
  const title = branch ? t('ui.newBranch')+' / '+name : t('ops.tag')+' / '+hash.slice(0,8);
  modal(title,'<form class="versionForm block"><label>'+t(branch?'ui.branchName':'ops.tagName')+
    '<input name="version" autocomplete="off" required placeholder="'+(branch?'fix/…':'v1.5.0')+
    '"></label><span role="alert"></span><button class="primary">'+t(branch?'ui.newBranch':'ops.tag')+'</button></form>');
  const form = box.querySelector('.versionForm');
  form.onsubmit = async e => {
    e.preventDefault();
    if (pending) return;
    form.querySelector('button').disabled = true;
    try {
      await changeVersion(path,hash,op,form.elements.version.value);
      if (form.isConnected) box.close();
    } catch (error) {
      form.querySelector('button').disabled = false;
      form.querySelector('[role=alert]').textContent = String(error);
    }
  };
}

function showVersionMenu(chip) {
  const host = tagContext(), path = host.path(), branch = host.branch() || 'HEAD';
  const {version:name,sha:hash} = chip.dataset;
  const rect = chip.getBoundingClientRect();
  host.select(hash);
  const call = (op,value=name) => invoke('history_action',{path,op,hash,value});
  const menu = document.createElement('div');
  menu.className = 'projectMenu historyMenu tagPopup';
  menu.popover = 'auto';
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label',t('tags.actions',{tag:name}));
  menu.style.setProperty('--c','var(--'+versionColor(name)+')');
  menu.innerHTML = '<div class="tagTitle">'+icon('tag',16)+'<bdi>'+esc(name)+'</bdi><code>'+hash.slice(0,8)+'</code></div>';
  function item(key,glyph,label,fn,hint=label) {
    const button = document.createElement('button');
    button.dataset.versionOp = key;
    button.dataset.tip = hint;
    button.setAttribute('role','menuitem');
    button.innerHTML = icon(glyph,15)+'<bdi>'+esc(label)+'</bdi>';
    button.disabled = !fn;
    button.onclick = async () => {
      menu.hidePopover();
      if (host.path() !== path || pending) return;
      try { await fn(); } catch (error) { failure(error); }
    };
    menu.append(button);
    return button;
  }
  function line() { menu.insertAdjacentHTML('beforeend','<div class="tagRule"></div>'); }
  const current = {hash,tag:name};
  const head = item('head','split',t('tags.compare',{name:branch}),null);
  const previous = item('previous-tag','history',t('tags.previous'),null);
  function resolve(button,request,fromHead) {
    request.then(ref => {
      if (!menu.isConnected) return;
      const label = ref ? t('tags.compare',{name:ref.tag}) : t('tags.none');
      button.querySelector('bdi').textContent = label;
      button.dataset.tip = ref?.hash === hash ? t('tags.same') : label;
      if (!ref || ref.hash === hash) return;
      button.disabled = false;
      button.onclick = () => {
        menu.hidePopover();
        if (host.path() === path && !pending)
          Promise.resolve(fromHead ? host.compare(current,ref) : host.compare(ref,current)).catch(failure);
      };
    }).catch(error => { button.dataset.tip = String(error); });
  }
  resolve(head,call('head','').then(hash => ({hash,tag:branch})),true);
  resolve(previous,call('previous-tag').then(JSON.parse),false);
  line();
  item('branch','branch',t('tags.from'),()=>versionForm(path,hash,'branch',name),t('ui.newBranch')+' / '+hash.slice(0,8));
  item('copy','copy',t('tags.copy'),()=>navigator.clipboard.writeText(name));
  line();
  item('release','server',t('tags.release'),()=>call('release'));
  item('archive','pull',t('tags.archive'),async()=>{
    const file = await call('archive');
    if (host.path() === path) exportResult(t('tags.archive'),file);
  });
  const sent = sentVersions.get(path)?.get(name) === hash;
  item('push-tag','up',t(sent?'tags.sent':'tags.push'),sent?null:async()=>{
    lock(true);
    document.body.dataset.syncBusy = 'push';
    try {
      await call('push-tag');
      if (!sentVersions.has(path)) sentVersions.set(path,new Map());
      sentVersions.get(path).set(name,hash);
    } finally { delete document.body.dataset.syncBusy; lock(false); }
  },t('ops.pushTagHint'));
  line();
  item('remove-tag','close',t('tags.remove'),async()=>{
    const risk=JSON.parse(await call('tag-risk'));
    if (pending || host.path()!==path || box.open) return;
    if (risk.annotated===false && risk.unique===false)
      return changeVersion(path,hash,'remove-safe-tag',name);
    const reason=[risk.annotated && t('hist.annotation'),risk.unique && t('hist.unique',{sha:hash.slice(0,8)})].filter(Boolean);
    modal(t('tags.remove')+' / '+name,
      reason.map(text=>'<p>'+esc(text)+'</p>').join('')+
      '<form method="dialog" class="row"><button value="no">'+t('ui.cancel')+'</button>'+
      '<button class="primary spacer" type="button" value="yes">'+t('tags.delete')+'</button></form>');
    box.querySelector('[value=no]').focus();
    box.querySelector('[value=yes]').onclick = () => {
      box.close();
      changeVersion(path,hash,'remove-tag',name).catch(failure);
    };
  });
  document.body.append(menu);
  const close = () => menu.hidePopover();
  const scroll = e => { if (!menu.contains(e.target)) close(); };
  menu.ontoggle = () => {
    if (menu.matches(':popover-open')) return;
    window.removeEventListener('resize',close);
    document.removeEventListener('scroll',scroll,true);
    menu.remove();
  };
  menu.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') {
      close();
      chip.focus({preventScroll:true});
    } else if (['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
      e.preventDefault();
      const items = [...menu.querySelectorAll('button:enabled')];
      const index = items.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1);
      items[e.key==='Home'?0:e.key==='End'?items.length-1:(index+items.length)%items.length].focus();
    }
  };
  menu.showPopover();
  menu.style.left = Math.max(5,Math.min(innerWidth-menu.offsetWidth-5,rect.left))+'px';
  menu.style.top = Math.max(5,Math.min(innerHeight-menu.offsetHeight-5,rect.bottom+3))+'px';
  menu.querySelector('button:enabled').focus({preventScroll:true});
  window.addEventListener('resize',close);
  document.addEventListener('scroll',scroll,true);
}
const sentVersions = new Map();
function handleVersionEvent(e) {
  const chip = e.target.closest?.('.versionTag');
  if (!chip || (e.type==='keydown' && !['Enter',' ','ContextMenu'].includes(e.key))) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (!pending && !box.open) showVersionMenu(chip);
}
for (const type of ['click','contextmenu','keydown']) window.addEventListener(type,handleVersionEvent,true);
