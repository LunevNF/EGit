'use strict';

// Resolve labels by full object ID. Decoration strings can contain HEAD,
// comma-separated branches, symbolic refs and tags sharing the same name.
async function readBranchIndex(path) {
  const local=new Map(), tips=new Map(), tracking=new Map();
  const refs=await invoke('branch_refs',{path}).catch(()=>[]);
  if(!Array.isArray(refs))return {local,tips};
  for(const ref of refs) {
    if(ref.remote)continue;
    local.set(ref.name,ref);
    if(ref.upstream){
      if(!tracking.has(ref.upstream))tracking.set(ref.upstream,[]);
      tracking.get(ref.upstream).push(ref);
    }
  }
  for(const ref of refs){
    if(!tips.has(ref.hash))tips.set(ref.hash,new Map());
    const rows=tips.get(ref.hash);
    if(!ref.remote)rows.set(ref.name,ref);
    else if(tracking.has(ref.name)){
      for(const pair of tracking.get(ref.name))rows.set(pair.name,pair);
    }else rows.set('remote:'+ref.name,ref);
  }
  return {local,tips,remoteOnly:refs.filter(r=>r.remote && !tracking.has(r.name))};
}
function branchBadge(row) {
  if(!row)return '';
  if(row.remote)return '<span class="remoteOnly" data-tip="'+esc(t('branch.remoteOnly'))+'">'+icon('server',13)+'</span>';
  if(row.gone || !row.upstream)return '<span class="noPair" data-tip="'+esc(t(row.gone?'ui.remoteBranchRemoved':'ui.noTrackingBranch'))+'">'+icon('minus',14)+'</span>';
  if(!row.behind && !row.ahead)return '<span class="syncedBranch" data-tip="'+esc(row.upstream+' ('+t('batch.clean')+')')+'">'+icon('check',14)+'</span>';
  const tone=row.behind&&row.ahead?'both':row.behind?'incoming':'outgoing';
  return '<span class="historyCounts" data-tone="'+tone+'" data-tip="'+esc(t('ops.route',{from:row.name,to:row.upstream}))+'">'+branchDelta(row)+'</span>';
}
function localDelta(target,name) {
  return branchBadge(target?.branchIndex?.local.get(name));
}
// Git decorations are separated by comma-space. Spaces cannot occur in ref names.
function historyChips(target,c,mode='row') {
  const tips=target.branchIndex?.tips.get(c.hash);
  const labels=new Map();
  for(const label of (c.ref||'').split(', ').filter(Boolean)) {
    labels.set(label.replace(/^HEAD -> /,''),{label});
  }
  for(const row of tips?.values() || []) {
    const remote=row.remote || row.hash!==c.hash;
    const name=remote && !row.remote ? row.upstream : row.name;
    const chip=labels.get(name) || {label:name};
    chip.remoteOnly=row.remote;
    if(!row.remote && (remote ? row.behind : row.ahead)) {
      chip.badge=branchBadge({...row,behind:remote?row.behind:0,ahead:remote?0:row.ahead});
    }
    labels.set(name,chip);
  }
  if(!labels.size)return '';
  const items=[...labels.values()];
  // Promote only the exact current branch. Preserve Git's order for every other ref.
  const current=labels.get(target.branch);
  const isHead=item=>item.label==='HEAD' || item.label.startsWith('HEAD -> ');
  const afterHead=current && !isHead(current) && isHead(items[0]);
  if(current) {
    const index=items.indexOf(current);
    const slot=afterHead ? 1 : 0;
    if(index>slot)items.splice(slot,0,...items.splice(index,1));
  }
  const limit=mode==='detail'?Infinity:mode==='terminal'?2:innerWidth<1100?(afterHead?2:1):3;
  const renderChip=({label,badge='',remoteOnly})=>{
    if(label.startsWith('tag: '))return versionChip(label.slice(5),c.hash,mode);
    if(mode==='terminal')return '<span class="ref" data-ref-name="'+esc(label.replace(/^HEAD -> /,''))+'" data-tip="'+esc(label.replace(/^HEAD -> /,'HEAD / '))+'" style="color:var(--'+laneColors[c.lane%4]+')">'+(remoteOnly?icon('server',13):'')+'<span class="ell">'+refText(label)+'</span>'+badge+'</span>';
    return tag(label,c.lane,badge,remoteOnly?'server':'branch');
  };
  const chips=items.slice(0,limit).map(renderChip);
  if(items.length>limit){
    const count=items.length-limit;
    chips.push('<span class="extraRefs tag" role="button" tabindex="0" aria-expanded="false" aria-haspopup="menu">+'+count+'</span>'+
      '<span class="refOverflow" role="menu" popover="manual">'+items.slice(limit).map(renderChip).join('')+'</span>');
  }
  return '<span class="refGroup'+(current || isHead(items[0])?' hasHead':'')+(afterHead?' withCurrent':'')+'">'+chips.join('')+'</span>';
}
async function runBranchAction(row,action,path) {
  if(pending || state.path!==path)return;
  const branch=row.remote?row.name.slice(row.name.indexOf('/')+1):row.name;
  const upstream=row.remote?row.name:row.upstream;
  const label=t({'track':'branch.track','pull':'ui.pull','push':'ui.push','sync':'branch.auto'}[action]);
  lock(true);
  document.body.dataset.syncBusy=action==='sync'?'fetch':action;
  try {
    await invoke('branch_sync',{path,branch,upstream,head:row.hash,action});
    state.log.unshift(label+' '+branch+' ('+upstream+')');
    await openRepo(path,false,{view:'history'});
  } catch(error) {
    await openRepo(path,false,{view:'history'});
    failure(error);
  } finally {
    delete document.body.dataset.syncBusy;
    lock(false);
  }
}

let closeHistoryMenu;
document.addEventListener('contextmenu',event=>{
  event.preventDefault();
  closeHistoryMenu?.();
  const row=event.target.closest('[data-history-hash]');
  if(!row || pending || box.open)return;
  const hash=row.dataset.historyHash;
  const branch=event.target.closest('[data-ref-name]')?.dataset.refName;
  const anchor=row.querySelector('.entry,.commit') || row;
  if (row.classList.contains('logRow') && !row.classList.contains('current')) {
    dispatch(anchor.dataset.do);
  } else if (row.classList.contains('historyRow')) {
    window.tagHost?.select(hash);
  }
  openCommitActions({anchor,hash,branch,point:event});
},true);

// Keep overflow chips in the original row so typography, lane colors and
// context actions use the same commit, even in the terminal layout.
(() => {
  if (!globalThis.HTMLElement) return;
  let active;
  function show(trigger) {
    if (active?.trigger === trigger) return active;
    active?.close();
    const menu = trigger.nextElementSibling;
    if (!menu?.classList.contains('refOverflow')) return;
    const controller = new AbortController();
    const listen = (node,type,fn) => node.addEventListener(type,fn,{capture:true,signal:controller.signal});
    let timer;
    function close() {
      clearTimeout(timer);
      controller.abort();
      trigger.setAttribute('aria-expanded','false');
      if (menu.matches(':popover-open')) menu.hidePopover();
      active = null;
    }
    function inside(node) { return trigger.contains(node) || menu.contains(node); }
    for (const chip of menu.children) {
      chip.tabIndex = -1;
      chip.setAttribute('role','menuitem');
    }
    menu.style.maxHeight = "";
    menu.showPopover();
    trigger.setAttribute('aria-expanded','true');
    const r = trigger.getBoundingClientRect();
    const x = document.dir==='rtl' ? r.right-menu.offsetWidth : r.left;
    const below = innerHeight-r.bottom-6, above = r.top-6;
    const up = menu.offsetHeight>below && above>below;
    menu.style.maxHeight = Math.min(300,Math.max(1,up?above:below))+'px';
    menu.style.left = Math.max(6,Math.min(x,innerWidth-menu.offsetWidth-6))+'px';
    menu.style.top = (up ? r.top-menu.offsetHeight : r.bottom)+'px';
    menu.scrollTop = 0;
    for (const node of [trigger,menu]) {
      listen(node,'pointerenter',()=>clearTimeout(timer));
      listen(node,'pointerleave',e=>{
        if(e.target===node && !inside(e.relatedTarget)) timer=setTimeout(close,180);
      });
    }
    listen(document,'pointermove',e=>{
      if(inside(e.target))return;
      const b=menu.getBoundingClientRect();
      if(e.clientX < b.left-10 || e.clientX > b.right+10 ||
         e.clientY < Math.min(r.top,b.top)-8 || e.clientY > Math.max(r.bottom,b.bottom)+8)close();
    });
    listen(window,'blur',e=>{if(e.target===window)close();});
    listen(window,'resize',close);
    listen(document,'scroll',e=>{if(!menu.contains(e.target))close();});
    listen(document,'pointerdown',e=>{if(!inside(e.target))close();});
    listen(document,'focusin',e=>{if(!inside(e.target))close();});
    listen(menu,'contextmenu',()=>queueMicrotask(close));
    listen(menu,'click',e=>{
      const chip=e.target.closest('[data-ref-name]');
      if (!chip) return;
      e.stopPropagation();
      e.preventDefault();
      const bounds=chip.getBoundingClientRect();
      chip.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,
        clientX:e.clientX || bounds.right,clientY:e.clientY || bounds.top}));
    });
    active={trigger,menu,close};
    return active;
  }
  document.addEventListener('pointerover',e=>{
    const trigger=e.target.closest('.extraRefs');
    if(trigger && !e.buttons && e.pointerType!=='touch')show(trigger);
  });
  document.addEventListener('click',e=>{
    const trigger=e.target.closest('.extraRefs');
    if(!trigger)return;
    e.preventDefault();
    e.stopPropagation();
    show(trigger)?.menu.firstElementChild.focus({preventScroll:true});
  },true);
  document.addEventListener('keydown',e=>{
    const trigger=e.target.closest('.extraRefs');
    const chip=e.target.closest('.refOverflow > [role=menuitem]');
    if(e.key==='Escape' && active){
      const {trigger,menu,close}=active;
      const restore=menu.contains(document.activeElement);
      close();
      if(restore)trigger.focus({preventScroll:true});
    }else if(trigger && ['Enter',' ','ArrowDown','ArrowUp'].includes(e.key)){
      const {menu}=show(trigger);
      (e.key==='ArrowUp'?menu.lastElementChild:menu.firstElementChild).focus();
    }else if(chip && ['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      const menu=chip.parentElement;
      const next=e.key==='Home'?menu.firstElementChild:e.key==='End'?menu.lastElementChild:
        e.key==='ArrowUp'?chip.previousElementSibling||menu.lastElementChild:chip.nextElementSibling||menu.firstElementChild;
      next.focus();
    }else if(chip && ['Enter',' '].includes(e.key))chip.click();
    else return;
    e.preventDefault();
    e.stopPropagation();
  },true);
})();
