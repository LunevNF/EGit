'use strict';

function commitPickTip(c) {
  return t('commit.copyHint',{sha:c.hash.slice(0,8),to:state.branch});
}

// Both the toolbar and the context menu operate on the exact selected object,
// including remote tips that do not have a matching local branch.
function openCommitActions({anchor,hash,branch,point}) {
  if (!hash || pending || box.open) return;
  if (closeHistoryMenu) {
    closeHistoryMenu();
    if (!point) return;
  }
  const index = state.branchIndex || state.status?.branchIndex;
  const items = Array.from(index?.tips.get(hash)?.values() || []);
  const head = index?.local.get(state.branch)?.hash;
  const ref = item => item.hash === hash ? item.name : item.upstream;
  const names = items.map(ref);
  const selectedTag = document.querySelector('[data-history-hash="'+hash+'"] .versionTag')?.dataset.version;
  const from = branch || names[0] || selectedTag || hash.slice(0,8);
  const ctx = {path:state.path,hash,from,to:state.branch,sha:hash.slice(0,8)};
  const events = new AbortController();
  const listen = (target,type,fn) => target.addEventListener(type,fn,{capture:true,signal:events.signal});
  function panel() {
    const el = document.createElement('div');
    el.className = 'projectMenu historyMenu commitMenu';
    el.popover = 'manual';
    el.setAttribute('role','menu');
    el.setAttribute('aria-label',t('commit.actions'));
    (anchor.closest('dialog[open]') || document.body).append(el);
    el.showPopover?.();
    return el;
  }
  const root = panel();
  let child,active;
  function close(focus = false) {
    events.abort();
    child?.remove();
    root.remove();
    closeHistoryMenu = null;
    if (!point) anchor.setAttribute('aria-expanded','false');
    if (focus && anchor.isConnected) anchor.focus({preventScroll:true});
  }
  closeHistoryMenu = close;
  if (!point) anchor.setAttribute('aria-expanded','true');
  function place(el,x,y) {
    el.style.left = Math.max(5,Math.min(innerWidth-el.offsetWidth-5,x))+'px';
    el.style.top = Math.max(5,Math.min(innerHeight-el.offsetHeight-5,y))+'px';
  }
  function button(key,glyph,label,tip=label,disabled=false,expand=false) {
    return '<button role="menuitem" type="button" data-cmd="'+key+'" data-tip="'+esc(tip)+'"'+
      (expand?' aria-haspopup="menu" aria-expanded="false"':'')+(disabled?' disabled':'')+'>'+
      icon(glyph,15)+'<bdi class="ell">'+esc(label)+'</bdi>'+(expand?icon('right',14):'')+'</button>';
  }
  const same = hash === head;
  const action = (key,glyph,label,tip) => button(key,glyph,t(label,ctx),same?t('commit.same'):t(tip,ctx),same);
  const rule = '<div role="separator"></div>';
  root.innerHTML = '<div class="commitRoute" data-tip="'+esc(t('ops.route',ctx))+'">'+icon('branch',15)+
    '<bdi class="ell">'+esc(from)+'</bdi>'+icon('back',14)+'<bdi class="ell">'+esc(ctx.to)+'</bdi>'+
    (from===ctx.sha?'':'<code>'+esc(ctx.sha)+'</code>')+'</div>'+
    button('compare','split',t('commit.compare',ctx),same?t('commit.same'):t('commit.compareHint',ctx),same)+
    action('outside','history','commit.outside','commit.outsideHint')+
    action('merge-preview','check','ops.checkMerge','commit.preview')+
    action('merge','pr','commit.merge','ops.mergeHint')+rule+
    action('cherry-pick','copy','commit.copy','commit.copyHint')+
    button('branch','plus',t('commit.branch'),t('commit.branchHint',ctx))+
    button('tag','tag',t('commit.tag'),t('commit.tag')+' ('+ctx.sha+')')+
    (index?.local.get(from)?.hash===hash && !same ? button('rebase','graph','Rebase',t('hist.rebase',ctx)) : '')+
    button('revert','back',t('hist.revert',ctx),t('ops.revertHint')+' (revert)')+rule+
    button('copy','copy',t('commit.sha'),t('commit.shaHint'))+
    button('more','more',t('commit.more'),t('commit.more'),false,true);
  // Only right-click adds branch synchronization, keeping the toolbar compact.
  if (point && items.length) root.insertAdjacentHTML('beforeend',rule+items.map((item,i)=>
    '<button role="menuitem" aria-haspopup="menu" aria-expanded="false" data-branch="'+i+'" data-tip="'+esc(item.name)+'">'+
    icon(item.remote?'server':'branch',15)+'<bdi class="ell">'+esc(item.name)+'</bdi>'+branchBadge(item)+icon('right',14)+'</button>').join(''));
  const r = anchor.getBoundingClientRect();
  const picker = anchor.closest('#branchPicker')?.getBoundingClientRect();
  if (picker && picker.right+root.offsetWidth < innerWidth)
    place(root,picker.right-1,r.top-5);
  else place(root,point ? point.clientX || r.left : r.right-root.offsetWidth,point ? point.clientY || r.top : r.bottom+5);
  function hideChild() {
    child?.remove();
    active?.setAttribute('aria-expanded','false');
    child=active=null;
  }
  function expand(trigger) {
    if (active===trigger) return;
    hideChild();
    if (!trigger?.hasAttribute('aria-haspopup')) return;
    active=trigger;
    active.setAttribute('aria-expanded','true');
    const item = items[Number(trigger.dataset.branch)];
    child=panel();
    child.classList.add('commitSubmenu');
    if (item) {
      const hint = item.gone?'ui.remoteBranchRemoved':!item.upstream?'ui.noTrackingBranch':
        item.ahead && item.behind?'ui.branchesDiverged':'';
      child.innerHTML='<bdi class="branchDestination">'+esc(item.upstream||item.name)+'</bdi>'+
        (item.remote?button('track','branch',t('branch.track')):hint?'<small>'+esc(t(hint))+'</small>':
        button('pull','pull',t('ui.pull'),t('ops.route',{from:item.upstream,to:item.name}))+button('push','up',t('ui.push'),t('ops.route',{from:item.name,to:item.upstream}))+
        button('sync','sync',t('branch.auto')));
    } else {
      child.innerHTML=button('contains','branch',t('commit.contains'))+
        button('worktree','folder-open',t('commit.worktree'),t('commit.worktree')+' ('+ctx.sha+')')+
        button('restore','file',t('commit.restore'),t('commit.overwrite',ctx))+
        button('patch','up',t('commit.patch'),t('commit.patch')+' ('+ctx.sha+')');
    }
    const bounds=root.getBoundingClientRect();
    const left = bounds.right+child.offsetWidth>innerWidth-5 ||
      (document.dir==='rtl' && bounds.left>child.offsetWidth);
    place(child,left?bounds.left-child.offsetWidth+1:bounds.right-1,trigger.getBoundingClientRect().top-5);
    child.onclick = e=>choose(e,item);
  }
  function choose(e,item) {
    e.stopPropagation();
    const target=e.target.closest('button');
    if (!target || target.disabled) return;
    if (target.hasAttribute('aria-haspopup')) {
      expand(target);
      if (!e.detail) child.querySelector('button')?.focus();
      return;
    }
    const cmd=target.dataset.cmd;
    close(true);
    $('#branchPicker')?.closePicker?.();
    if (pending || state.path!==ctx.path || ctx.to!==state.branch) return;
    (item?runBranchAction(item,cmd,ctx.path):runCommitAction(ctx,cmd)).catch(failure);
  }
  root.onpointerover=e=>{const b=e.target.closest('button');if(b)expand(b);};
  root.onclick=e=>choose(e);
  listen(window,'pointerdown',e=>{
    if(!root.contains(e.target) && !child?.contains(e.target) && (point || !anchor.contains(e.target)))close();
  });
  listen(window,'resize',()=>close());
  listen(window,'blur',e=>{if(e.target===window)close();});
  listen(window,'scroll',e=>{if(e.target===root)hideChild();else if(e.target!==child)close();});
  listen(window,'keydown',e=>{
    const inChild=child?.contains(e.target);
    if (e.key==='Tab') {close(true);return;}
    if ((e.key==='ArrowLeft' && inChild) || (e.key==='Escape' && child)) {active.focus();hideChild();}
    else if (e.key==='Escape') close(true);
    else if(e.key==='ArrowRight' && !inChild) {expand(e.target);child?.querySelector('button')?.focus();}
    else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
      const buttons=[...(inChild?child:root).querySelectorAll('button:enabled')];
      const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:
        (buttons.indexOf(e.target)+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;
      buttons[next]?.focus();
      if(!inChild)hideChild();
    } else {e.stopPropagation();return;}
    e.stopPropagation();e.preventDefault();
  });
  root.querySelector('button:enabled')?.focus({preventScroll:true});
}

async function runCommitAction(ctx,op) {
  const {path,hash,from,to,sha} = ctx;
  const call = (kind,value='') => invoke('history_action',{path,op:kind,hash,value});
  const host = tagContext();
  if (op==='copy') return navigator.clipboard.writeText(hash);
  if (op==='tag') return createCommitTag({hash});
  if (op==='rebase') return advanced('rebase',{base:from});
  if (op==='merge-preview') return inspectMerge(ctx);
  if (op==='branch') return versionForm(path,hash,'branch',sha);
  if (op==='cherry-pick' || op==='revert') return perform(op,hash,path);
  if (op==='worktree') return worktreeAt(ctx);
  if (op==='compare') {
    const id=revision;
    const head=await call('head');
    if (path!==state.path || id!==revision) return;
    if (head===hash) return auditResult(t('commit.compare',ctx),t('commit.same'));
    return host.compare({hash:head,tag:to},{hash,tag:from});
  }
  lock(true);
  try {
    if (op==='merge') {
      const report=JSON.parse(await call('merge-preview'));
      if (report.head!==hash || !Array.isArray(report.files) || typeof report.clean!=='boolean')
        throw Error(t('ops.invalidPreview'));
      const clean=report.clean && !report.files.length;
      const text=[t('ops.route',ctx),t('ops.localPreview'),t(clean?'ops.clean':'ops.risk'),...report.files].join('\n');
      const fast = clean && report.fast_forward===true;
      const label=t('ops.merge');
      if (!fast && !await dialog(t('commit.merge',ctx)+'?',text,clean?label:t('ops.acceptRisk',{action:label}))) return;
      if (path!==state.path || state.branch!==to || (await call('head'))!==report.base)
        throw Error(t('ops.staleCommit'));
      try {
        await call(fast?'merge-ff':'merge-checked',report.base);
        state.log.unshift(t('commit.merge',ctx));
      } finally {
        await openRepo(path,false,{view:'history'});
      }
    } else if (op==='restore') {
      const files=JSON.parse(await call('restore-list'));
      if (!files.length) return auditResult(t('commit.restore'),t('ui.noChangesFound'));
      const status = await invoke('status',{path});
      if (state.path===path) restoreFilesAt(ctx,files,status.files);
    } else if (['contains','outside','patch'].includes(op)) {
      const id = revision;
      const result = await call(op==='outside'?'outside-ids':op);
      if (id!==revision || path!==state.path) return;
      if (op==='outside') return filterHistory(ctx,result);
      if (op==='patch') return exportResult(t('commit.patch')+' / '+sha,result);
      const branches = result.split(/\r?\n/).filter(Boolean);
      const selected = document.querySelector('[data-history-hash="'+hash+'"] .entry,[data-history-hash="'+hash+'"] .commit');
      const html = branches.map(name=>'<div class="historyBranchLine">'+icon('branch',14)+'<bdi>'+esc(name)+'</bdi></div>').join('');
      auditPanel(t('commit.contains')+' / '+sha,html || esc(t('commit.empty')),selected);
    }
  } finally { lock(false); }
}

function worktreeAt({path,hash,sha}) {
  modal(t('commit.worktree')+' / '+sha,
    '<form class="commitForm block"><label>'+t('ops.worktreePath')+
    '<input required autocomplete="off" name="path" value="'+esc(path.replace(/[\\/]+$/,'')+'-'+sha)+'"></label>'+
    '<span role="alert"></span><button class="primary">'+t('ops.worktree')+'</button></form>');
  const form=box.querySelector('.commitForm');
  form.onsubmit=async e=>{
    e.preventDefault();
    if (pending || state.path!==path) return;
    const value=form.elements.path.value.trim();
    if (!value) return;
    lock(true);
    form.querySelector('button').disabled=true;
    try {
      await invoke('history_action',{path,hash,op:'worktree',value});
      state.log.unshift(t('ops.worktree')+' '+value);
      if (form.isConnected) box.close();
      await openRepo(value,false,{view:'history',selectedSha:hash});
    } catch (error) {
      form.querySelector('button').disabled=false;
      form.querySelector('[role=alert]').textContent=String(error);
    } finally {lock(false);}
  };
}

function restoreFilesAt(ctx,files,changes=[]) {
  const local = new Map(changes.map(f=>[f.path,f]));
  const fileLabel = (file,i) => {
    const row=local.get(file);
    const blocked=row && row.worktree.trim()!=='';
    const note=blocked ? t('hist.modified') : row ? t('hist.staged') : '';
    return '<label><input type="checkbox" name="file" value="'+i+'"'+(blocked?' disabled':'')+
      '><bdi>'+esc(file)+'</bdi>'+(note?'<small>'+esc(note)+'</small>':'')+'</label>';
  };
  const {path,hash,sha}=ctx;
  modal(t('commit.restoreFiles'),
    '<form class="commitForm block"><p>'+esc(t('commit.overwrite',ctx))+'</p>'+
    '<label><input type="checkbox" name="all">'+t('ui.selectAll')+'</label>'+
    '<div class="restoreList">'+files.map(fileLabel).join('')+
    '</div><button class="primary" disabled>'+t('commit.restoreFiles')+'</button></form>');
  const form=box.querySelector('.commitForm');
  const all=form.elements.all, inputs=Array.from(form.querySelectorAll('input[name=file]:enabled'));
  all.disabled=!inputs.length;
  form.onchange=e=>{
    if (e.target===all) inputs.forEach(el=>{el.checked=all.checked;});
    const count=inputs.filter(el=>el.checked).length;
    all.checked=count===inputs.length;
    all.indeterminate=count>0 && !all.checked;
    form.querySelector('button').disabled=!count;
    form.querySelector('button').textContent=t('commit.restoreFiles')+' ('+count+')';
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const selected=inputs.filter(el=>el.checked).map(el=>files[Number(el.value)]);
    if (!selected.length || pending || path!==state.path) return;
    box.close();
    mutate('history_action',{path,hash,op:'restore',value:JSON.stringify(selected)},t('commit.restore')+' '+sha,'changes').catch(failure);
  };
}

function exportResult(title,file) {
  auditResult(title,file,{folder:file.replace(/[\\/][^\\/]+$/,'')});
}

// A filter belongs to the loaded graph, not to the repository after a refresh.
function historyAuditMatch(target,c) {
  const filter = target.outsideFilter;
  if (!filter) return true;
  if (filter.rows !== (target.commits || target.log)) {
    delete target.outsideFilter;
    return true;
  }
  return filter.ids.has(c.hash);
}

function mountOutsideFilter(target,root,redraw) {
  const filter = target.outsideFilter;
  if (!filter || !root) return;
  const clear = document.createElement('button');
  clear.type='button';
  clear.className='historyOutside';
  const loaded=filter.rows.reduce((n,row)=>n+Number(filter.ids.has(row.hash)),0);
  const label=t('commit.outsideHint',filter.ctx)+' ('+loaded+'/'+filter.ids.size+')';
  clear.dataset.tip=label+' / '+t('ui.clearFilters');
  clear.setAttribute('aria-label',clear.dataset.tip);
  clear.innerHTML=icon('history',14)+'<span class="ell">'+esc(label)+'</span>'+icon('close',14);
  clear.onclick=e=>{
    e.stopPropagation();
    delete target.outsideFilter;
    redraw();
  };
  root.prepend(clear);
}

function filterHistory(ctx,result) {
  const terminal=!!window.tagHost;
  const target=terminal?repo:state;
  const ids=new Set(result.split(/\r?\n/).filter(Boolean));
  const rows=terminal?target.log:target.commits;
  if (!rows || !rows.some(c=>ids.has(c.hash)))
    return auditResult(t('commit.outside',ctx),t(ids.size?'hist.noLoaded':'commit.empty'));
  target.outsideFilter={ctx,ids,rows};
  if (terminal) {
    alignHistorySelection();
    mark(2);
    paint();
    $('#commits').scrollTop=0;
  } else {
    target.graphScroll=0;
    return render('history');
  }
}
