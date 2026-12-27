function uniqueProjects(list) {
  return [...new Map([...recentProjects().reverse(), ...list].map(p => [window.projectKey(p.path), p])).values()];
}
function readBranchFolds(key) {
  try {
    const saved = JSON.parse(prefs[key] || '[]');
    if (Array.isArray(saved)) return new Set(saved.filter(value => typeof value === 'string'));
  } catch { /* Invalid preferences start expanded. */ }
  return new Set();
}

function pickerTree(group, rows, searching, branchFolds) {
  const root = {dirs:new Map(), leaves:[], count:0};
  for (const row of rows) {
    const parts = row.name.split('/');
    const leaf = parts.pop();
    let node = root;
    node.count++;
    for (const part of parts) {
      if (!node.dirs.has(part)) node.dirs.set(part,{dirs:new Map(),leaves:[],count:0});
      node = node.dirs.get(part);
      node.count++;
    }
    node.leaves.push({...row,leaf});
  }
  function render(node, path) {
    const leaves = node.leaves.map(({name,leaf,remote,index,row})=>{
      const attr = remote ? 'data-track="'+index+'" data-tip="'+esc(t('branch.track'))+'"' :
        'data-do="switch:'+index+'" aria-current="'+(index===0)+'"';
      const pathLabel = remote ? name : row?.upstream || (name===leaf && row ? t('batch.untracked') : name);
      return '<button class="branchLeaf" '+(row?.hash?'data-history-hash="'+esc(row.hash)+'" data-ref-name="'+esc(name)+'" ':'')+attr+'>'+icon(remote?'server':'branch',15)+
        '<span class="branchLines"><span class="ell" data-tip="'+esc(name)+'">'+esc(leaf)+'</span>'+
        '<span class="branchPair ell" data-tip="'+esc(pathLabel)+'">'+esc(pathLabel)+'</span></span>'+
        (!remote && !index?'<small>'+t('ui.current')+'</small>':'')+(remote?icon('plus',14):localDelta(state,name))+'</button>';
    }).join('');
    return leaves + Array.from(node.dirs,([part,child])=>{
      const key = JSON.stringify([group,path+part]);
      const open = searching || !branchFolds.has(key);
      return '<div class="branchNode"><button class="branchDir" data-fold="'+esc(key)+'" aria-expanded="'+open+'">'+
        icon('right',13)+icon('folder',15)+'<span class="ell">'+esc(part)+'</span><small>'+child.count+'</small></button>'+
        '<div class="branchKids"'+(open?'':' hidden')+'>'+render(child,path+part+'/')+'</div></div>';
    }).join('');
  }
  return '<div class="pickerGroup">'+esc(t(group))+' ('+root.count+')</div>'+render(root,'');
}
function pickBranch() {
  const anchor = $('#context [data-do=branches]');
  if (!anchor) return;
  const foldKey = 'branchFolds:' + window.projectKey(state.path);
  const branchFolds = readBranchFolds(foldKey);
  const remotes = state.branchIndex?.remoteOnly || [];
  const previous = $('#branchPicker');
  if (previous) return previous.closePicker();
  const id = revision;
  const panel = document.createElement('div');
  panel.id = 'branchPicker';
  panel.popover = 'manual';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label',t('ui.localBranches'));
  panel.innerHTML = '<input aria-label="'+t('ui.search')+'" placeholder="'+t('ui.search')+'">' +
    '<div class="branchOptions">'+t('ui.loadingBranches')+'</div>' +
    btn('new', t('ui.newBranch'), 'plus', 'branchAdd') +
    btn('mergePreview', t('ops.checkMerge'), 'branch') + btn('rebase','Rebase','graph');
  document.body.append(panel);
  const input = panel.querySelector('input');
  const options = panel.querySelector('.branchOptions');
  const lifetime = new AbortController();
  const close = () => {
    lifetime.abort();
    panel.remove();
    anchor.setAttribute('aria-expanded','false');
  };
  panel.closePicker = close;
  const position = () => {
    if (!anchor.isConnected || id !== revision) return close();
    const rect = anchor.getBoundingClientRect();
    panel.style.left = Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,rect.left))+'px';
    panel.style.top = Math.max(8,Math.min(innerHeight-panel.offsetHeight-8,rect.bottom+6))+'px';
  };
  const outside = event => {
    if (!panel.contains(event.target) && !anchor.contains(event.target) && !event.target.closest('.commitMenu')) close();
  };
  const config = {signal:lifetime.signal};
  document.addEventListener('pointerdown',outside,config);
  document.addEventListener('focusin',outside,config);
  window.addEventListener('resize',position,config);
  panel.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    event.stopPropagation();
    if (button.dataset.fold) {
      const wasOpen = button.getAttribute('aria-expanded') === 'true';
      button.nextElementSibling.hidden = wasOpen;
      button.setAttribute('aria-expanded',String(!wasOpen));
      if (!input.value.trim()) {
        if (wasOpen) branchFolds.add(button.dataset.fold);
        else branchFolds.delete(button.dataset.fold);
        try { prefs[foldKey] = JSON.stringify([...branchFolds]); }
        catch (error) { failure(error); }
      }
      return;
    }
    close();
    if (revision !== id || !anchor.isConnected) return;
    if (button.dataset.track !== undefined) {
      runBranchAction(remotes[Number(button.dataset.track)],'track',state.path).catch(failure);
    } else dispatch(button.dataset.do);
  };
  panel.onkeydown = event => {
    event.stopPropagation();
    if (event.key === 'Escape') { close(); anchor.focus(); }
    if (event.key === 'Enter' && event.target === input && !event.isComposing)
      options.querySelector('button[data-do]:not([hidden] *)')?.click();
    if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const items = [input,...panel.querySelectorAll('button:not([hidden] *)')];
    items[(items.indexOf(event.target)+(event.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
  };
  if (panel.showPopover) panel.showPopover();
  else panel.classList.add('floating');
  anchor.setAttribute('aria-expanded','true');
  position();
  input.focus();
  return action('branches').then(result => {
    if (!panel.isConnected || revision !== id || !anchor.isConnected) return close();
    const names = result.split(/\r?\n/).filter(name => name && name !== state.branch);
    state.refs = [state.branch,...names];
    input.oninput = () => {
      const query = input.value.trim().toLowerCase();
      const groups = new Map(['branch.paired','branch.localOnly','ui.remoteBranchRemoved','ui.localBranches','branch.remoteOnly'].map(key=>[key,[]]));
      const matches = text => text.toLowerCase().includes(query);
      state.refs.forEach((name,i)=>{
        const row=state.branchIndex?.local.get(name);
        if (!matches(name) && !matches(row?.upstream || '')) return;
        const group=!row?'ui.localBranches':row.gone?'ui.remoteBranchRemoved':row.upstream?'branch.paired':'branch.localOnly';
        groups.get(group).push({name,index:i,row});
      });
      remotes.forEach((row,index)=>{
        if(matches(row.name))groups.get('branch.remoteOnly').push({name:row.name,index,remote:true,row});
      });
      options.innerHTML = Array.from(groups,([key,rows])=>rows.length?pickerTree(key,rows,!!query,branchFolds):'').join('') || '<p>'+t('ui.noResultsTryPartOf')+'</p>';
      options.scrollTop=0;
      position();
    };
    input.oninput();
  }, error => { if (panel.isConnected) { close(); throw error; } });
}

function createBranch(index, source) {
  const flow = Number.isInteger(index);
  const base = flow ? (index === 2 ? 'main' : 'develop') : state.branch;
  const prefix = flow ? kinds[index] + '/' : '';
  modal(
    t('ui.createBranch'),
    tag(source?.name || base) +
      '<form id="newBranch"><label>' + t('ui.branchName') + '<input id="name" required value="' +
      prefix +
      '"></label><div class="row">' +
      (flow ? '<button value="pr" class="outline">' + icon('pr') + t('ui.createAndOpenPr') + '</button>' : '') +
      '<button value="create" class="primary">' +
      icon('check') +
      t(source?'ui.newBranch':'ui.createAndSwitch') + '</button></div></form>',
  );
  $('#newBranch').onsubmit = async (e) => {
    e.preventDefault();
    let value = $('#name').value.trim();
    if (flow && value.startsWith(prefix)) value = value.slice(prefix.length);
    if (!value) return $('#name').focus();
    box.close();
    if (source) {
      if (source.path === state.path) changeVersion(source.path,source.hash,'branch',value).catch(failure);
      return;
    }
    const success = await perform(flow ? kinds[index] : 'branch', value);
    if (success && e.submitter?.value === 'pr') dispatch('reviewNew');
  };
}
async function pickCommit() {
  const id = revision;
  const c = state.view === 'revision' ? state.snapshot : entries()[state.commit];
  if (!c) return;
  const refs = (await action('branches')).split(/\r?\n/).filter(Boolean);
  if (id !== revision) return;
  if (!refs.includes(state.branch)) refs.unshift(state.branch);
  modal(
    t('ui.cherryPickCommit'),
    `<code>${esc(c.hash)}</code><p>${esc(c.title)}</p>
    <form id="pick"><label>${t('ui.targetBranch')}<select id="target">${refs.map((r) => '<option' + (r === state.branch ? ' selected' : '') + '>' + esc(r) + '</option>').join('')}</select></label>
    <small id="where"></small><button class="primary">${icon('check')}Cherry-pick</button></form>`,
  );
  const target = $('#target');
  target.onchange = () =>
    ($('#where').textContent =
      target.value === state.branch
        ? commitPickTip(c)
        : t('ui.useASeparateWorkingCopy'));
  target.onchange();
  $('#pick').onsubmit = async (e) => {
    e.preventDefault();
    box.close();
    if (target.value === state.branch) return perform('cherry-pick', c.hash);
    lock(true);
    try {
      const info = await action('pick-into', JSON.stringify({ branch: target.value, hash: c.hash }));
      await openRepo(state.path, false, { view: 'history' });
      state.log.unshift('Cherry-pick - ' + short(c.hash) + ' (' + target.value + ')');
      message(info || state.log[0]);
    } catch (error) {
      failure(error);
    } finally {
      lock(false);
    }
  };
}
async function builds() { await action('builds'); }
async function route(id) {
  const [key, value] = id.split(':'),
    i = Number(value);
  if (key === 'close') return box.close();
  if (pending) return;
  if (box.open && key !== 'choose') box.close();
  if (key === 'branches' && state.path)
    return pickBranch();
  if (tabs.some((t) => t[0] === key) || ['catalog', 'operations', 'hosting', 'server', 'blame'].includes(key))
    return render(key);
  switch (key) {
    case 'easy':
    case 'pro':
      state.pro = key === 'pro';
      prefs.mode = key;
      return render(!state.pro && ['branches', 'operations'].includes(state.view) ? 'history' : state.view);
    case 'theme':
      return chooseTheme();
    case 'refresh':
      if (!state.path || state.view === 'catalog') return scan($('#root')?.value || state.root);
      return withRefreshIndicator(() => openRepo(state.path, false, {
        view: state.view,
        file: state.view === 'head' ? state.snapshot.file : '',
      }));
    case 'search':
      return quickSwitch(false);
    case 'switchProject':
      return state.path ? quickSwitch(true) : render('catalog');
    case 'repo':
      return openRepo(paletteProjects[i].path,false,{resume:true});
    case 'open':
      return openRepo($('#root').value.trim(), false, { scanFolder: true, resume:true });
    case 'choose': {
      const input = $('#root');
      const path = await invoke('choose', { root: input.value || state.root });
      if (path && input.isConnected) {
        input.value = path;
        if (!box.open && state.view === 'catalog') return scan(path);
      }
      return;
    }
    case 'scan':
      return scan($('#root')?.value || state.root);
    case 'clone':
      return globalThis.openClone(workspace.view?.selectedPath?.() || $('#root')?.value || state.root);
    case 'init':
      return startSetup(false, { path: state.view==='catalog' && $('#root')?.value===state.root ? workspace.view?.selectedPath?.() || state.root : $('#root')?.value || '', paths: projects.map((p) => p.path) });
    case 'publish':
      return startSetup(true, { path: state.path, name: fileName(state.path), branch: state.branch });
    case 'fetch':
    case 'pull':
    case 'push':
    case 'finish':
      return perform(key);
    case 'switch':
      return i ? perform('switch', state.refs[i]) : null;
    case 'new':
      return createBranch();
    case 'flowStart':
      return createBranch(i);
    case 'rewrite': return advanced('rewrite', {hash: entries()[state.commit].hash});
    case 'pick':
      return pickCommit();
    case 'revert':
      return perform(
        'revert',
        state.view === 'revision' ? state.snapshot.hash : entries()[state.commit].hash,
      );
    case 'commit':
      state.commit = i;
      document.querySelectorAll('.entry').forEach((n) => {
        const current = n.dataset.do === id;
        n.classList.toggle('on', current);
        n.closest('.logRow').classList.toggle('current', current);
      });
      detail();
      if (innerWidth <= 820) $('#details').scrollIntoView();
      return;
    case 'fileLayout': {
      const current = revision;
      await setFileLayout(value);
      if (current !== revision) return;
      if (state.view === 'history') detail();
      else openEditor();
      $('[data-do="fileLayout:' + value + '"]')?.focus({ preventScroll: true });
      return;
    }
    case 'file':
      state.file = i;
      return state.view === 'history' ? showCommit() : openEditor();
    case 'pin':
      return pin(i);
    case 'manual':
      return manualPair();
    case 'mergePreview':
      return inspectMerge();
    case 'compare':
      return openPair();
    case 'reverse':
      if (state.view === 'pair') return openPair(true);
      state.pair.reverse();
      return drawRows();
    case 'clearPair':
      state.pair = [];
      return drawRows();
    case 'locate':
      return locate(value);
    case 'reset':
      delete state.outsideFilter;
      state.scope = state.filter = '';
      return render();
    case 'split':
    case 'inline':
    case 'wrap':
    case 'focus':
    case 'zoomInCode':
    case 'zoomOutCode':
    case 'prevBlock':
    case 'nextBlock':
    case 'nextFile':
    case 'previousFile':
    case 'toggle':
    case 'hunk':
      return editorAction(key);
    case 'fileHistory':
      return fileHistory(patches[state.file].path);
    case 'allCommits':
      return fileHistory('');
    case 'stageAll':
    case 'unstageAll':
      return stageAll(key === 'stageAll', state.picked.size ? pickedFiles() : state.working);
    case 'save':
      return commit();
    case 'ai':
      return ai();
    case 'reloadLanguage':
    case 'externalTUI':
    case 'terminal': {
      const [a = '', b = ''] = ['pair','history'].includes(state.view) && state.pair.length===2 ? state.pair : [];
      const params = {
        path: state.path || state.root,
        a,
        b,
        file: $('.canvas') ? patches[state.file]?.path || '' : state.historyFile || '',
      };
      if (key === 'externalTUI') return invoke('terminal', params);
      const view = !state.path ? 'projects' : a && b ? 'compare' : state.view === 'changes' ? 'changes' : 'history';
      sessionStorage.egitTransfer = JSON.stringify({...params,view,root:state.root,
        draft:state.draft,filter:state.filter,historyFile:state.historyFile,
        selectedSha:entries()[state.commit]?.hash || state.selected});
      if (key === 'reloadLanguage') return window.location.reload();
      window.location.href = 'terminal.html';
    }
    case 'shell':
      return window.shellPreferences();
    case 'log': return showAuditLog();
    case 'stash':
    case 'tag':
    case 'worktree':
    case 'sequence':
      if (!state.path) return message(t('catalog.openFirst'));
      return repositoryTool(key==='sequence'?'conflict':key,document.querySelector('[data-do="'+key+'"]'));
    case 'conflict':
      return advanced(key, { file: state.view === 'changes' ? patches[state.file]?.path || '' : '' });
    case 'rebase':
    case 'oauth':
      return advanced(key, {});
    case 'reviewNew':
      return newReview();
    case 'build':
      return builds();
    case 'review':
      return showReview(i);
    case 'discussion':
      return advanced('review', { ...state.profile, head: String(state.reviews[i].number) });
  }
}
function dispatch(id) {
  route(id).catch(failure);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]');
  if (!b) return;
  e.preventDefault();
  if (b.matches('.entry') && (e.ctrlKey || e.metaKey || e.shiftKey)) {
    const index = Number(b.dataset.do.split(':')[1]);
    if (!state.pair.length && state.commit !== index) state.pair = [entries()[state.commit].hash];
    return pin(index);
  }
  dispatch(b.dataset.do);
});
document.addEventListener('keydown', (e) => {
  if (pending || document.activeElement?.id === 'egit-setup' || document.querySelector('dialog.shell-options[open],dialog.line-review[open]')) return;
  if (e.target.matches('.entry,.choose,.workingRow,.list button') && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    const row = e.target.closest('.logRow') || e.target;
    const adjacent = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
    const next = adjacent?.querySelector('.entry') || adjacent;
    next?.focus();
    if (next?.matches('.entry')) next.click();
    return;
  }
  if (box.open || e.target.closest('.auditPanel,.filePicker')) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
    e.preventDefault();
    return dispatch('search');
  }
  if (e.key === 'F5') {
    e.preventDefault();
    return dispatch('refresh');
  }
  if (e.key === 'Escape' && e.target.id === 'needle' && !e.target.value)
    return $('#rows .on')?.focus();
  if (e.target.matches('input:not([type=checkbox]),textarea,select')) return;
  if (state.view === 'history' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (['KeyA', 'KeyB'].includes(e.code) && $('#rows .on')) {
      const h = entries()[state.commit].hash;
      state.pair = (e.code === 'KeyA' ? [h, state.pair[1]] : [state.pair[0], h]).filter(
        (v, i, arr) => v && arr.indexOf(v) === i,
      );
      drawRows();
      $('#rows .on')?.focus();
      return;
    }
    if (e.key === 'Enter' && state.pair.length === 2 && e.target.matches('.entry,.choose')) {
      e.preventDefault();
      return dispatch('compare');
    }
    if (e.key === 'Escape' && state.pair.length) return dispatch('clearPair');
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    if (main.classList.contains('expanded')) return main.classList.remove('expanded');
    if (state.view === 'head') return dispatch('changes');
    if (state.view === 'reviewDiff') return dispatch('reviews');
    if (state.view === 'hosting') return dispatch('server');
    if (state.view !== 'history') return dispatch('history');
  }
});
const themes = new Map([
  ['dark', t('ui.dark')], ['light', t('ui.light')], ['matrix', t('ui.matrix')],
  ['mono', t('ui.whiteOnBlack')], ['paper', t('ui.blackOnWhite')],
  ...window.egitPalettes,
]);
function applyTheme(name) {
  const selected = themes.has(name) ? name : 'dark';
  document.documentElement.className = selected;
  document.querySelector('[data-do="theme"]').title = t('ui.currentTheme') + ' ' + themes.get(selected);
}
function chooseTheme() {
  const {entries, split} = groupThemes(themes, ([id]) => id);
  const before = document.documentElement.className;
  const panel = auditPanel(t('ui.currentTheme') + ' ' + themes.get(before), '<div class="themeChoices">' +
    entries.map(([id, name]) =>
      '<button data-palette="' + id + '" aria-pressed="' + (document.documentElement.className === id) +
      '"><span aria-hidden="true"></span>' + name + (document.documentElement.className===id?icon('check',16):'') + '</button>').join('') + '</div>', $('[data-do=theme]'));
  const list = panel.querySelector('.themeChoices');
  const buttons = Array.from(list.children);
  labelThemeGroups(buttons, split);
  panel.onDismiss = () => applyTheme(before);
  list.onmouseover = list.onfocusin = e => {
    const button = e.target.closest('[data-palette]');
    if (button) applyTheme(button.dataset.palette);
  };
  const current = list.querySelector('[aria-pressed=true]');
  current.focus();
  list.onkeydown = event => {
    if (!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    buttons[themeDestination(buttons, buttons.indexOf(event.target), event.key)].focus();
  };
  list.onclick = e => {
    const button = e.target.closest('[data-palette]');
    if (!button) return;
    prefs.theme = button.dataset.palette;
    panel.onDismiss=null;
    applyTheme(prefs.theme);
    panel.dismiss();
  };
}
async function start() {
  await window.catalogExclusions?.init(() => scan(state.root,workspace.dirtyOnly,true));
  applyTheme(prefs.theme);
  if (await syncLanguage()) return;
  await loadFileLayout();
  const transfer = sessionStorage.egitTransfer;
  sessionStorage.removeItem('egitTransfer');
  let [path, launch] = transfer ? [JSON.parse(transfer).path,JSON.parse(transfer)] : await Promise.all([invoke('root'), invoke('launch')]);
  if (window.shouldOpenConsole(launch, transfer)) {
    sessionStorage.egitTransfer = JSON.stringify({...launch, path, root:path});
    return window.location.replace('terminal.html');
  }
  if (launch.resume) {
    const saved = desktopSession.restore();
    if (saved) { path = saved.path; launch.root = saved.root; }
  }
  state.root = launch.root || (launch.view === 'projects' ? path : state.root || path);
  projects = uniqueProjects([]);
  if (launch.view === 'dirty') {
    state.root = path;
    return scan(path,true);
  }
  if (launch.view === 'projects' && !launch.command) return scan(path);
  if (launch.view === 'new') {
    await render('catalog');
    return startSetup(false, { path, paths: projects.map((p) => p.path) });
  }
  if (transfer && launch.command === 'init') {
    await render('catalog');
    return startSetup(false, { path, paths: projects.map((p) => p.path) });
  }
  const previousScan = workspace.generation;
  // Recents alone cannot tell us whether this is a large discovery root.
  workspace.indexState = 'loading';
  const cached = invoke('cached', { root: state.root }).catch(() => null);
  if (launch.view === 'projects') await render('catalog');
  else await openRepo(path, true, launch);
  if (['new','flow','reviews','reviewNew','publish','clone','operations','server','oauth','conflict','rebase','init'].includes(launch.command)) dispatch(launch.command);
  const saved = await cached;
  if (previousScan !== workspace.generation) return;
  workspace.indexState = saved ? 'ready' : 'unavailable';
  const restored = uniqueProjects(saved || []);
  const missing = await window.EGitDiscovery.removed(restored);
  if (previousScan !== workspace.generation) return;
  window.EGitDiscovery.forget(missing);
  projects = uniqueProjects(saved || []).filter(p => !missing.has(window.projectKey(p.path)));
  if (state.view === 'catalog') drawCatalog(true);
}
start().catch(failure);
