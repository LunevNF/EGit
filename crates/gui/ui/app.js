const prefs = localStorage;
const main = $('#body'),
  box = $('dialog');
const states = new Map();
let revision = 0,
  pending = false,
  timer,
  projects = [],
  state = { view: 'catalog', path: '', root: prefs.root || '', pro: prefs.mode !== 'easy', log: [] };
const desktopSession = navigationStore('desktop',()=>{
  if (!state.path || !state.working) return;
  const row = state.working[state.currentFiles.get('changes')];
  return {path:state.path, root:state.root, scopeRef:state.scope ? state.scopeRef : '',
    view:['revision','pair','blame'].includes(state.view)?'history':state.view,
    selectedSha:state.selected, scope:state.scope, scroll:state.graphScroll,
    file:row?.path,fileMode:row?.mode};
});
const tabs = [
  ['history', t('ui.history'), 'clock'],
  ['changes', t('ui.changes'), 'file'],
  ['branches', t('ui.branches'), 'branch'],
  ['reviews', 'PR / MR', 'pr'],
  ['flow', 'Git Flow', 'graph'],
];
const kinds = ['feature', 'release', 'hotfix'];
const fileName = (path) => path.split(/[\\/]/).filter(Boolean).pop() || path;
const action = (op, value = '', path = state.path) => invoke('action', { path, op, value });
function message(text) {
  if (splitGitError(text).detail) return failure(text);
  $('#feedback').textContent = String(text);
  clearTimeout(timer);
  timer = setTimeout(() => ($('#feedback').textContent = ''), 3200);
}
function modal(title, content) {
  box.innerHTML =
    '<div class="block"><div class="row"><h2 id="modalTitle">' +
    esc(title) +
    '</h2><div class="spacer"></div>' +
    btn('close', t('ui.close'), 'close') +
    '</div>' +
    content +
    '</div>';
  if (!box.open) box.showModal();
  box.querySelector('input,textarea,select')?.focus();
}
function dialog(title, text, label) {
  box.returnValue = '';
  modal(
    title,
    '<pre>' +
      errorHtml(text) + '</pre>' +
      (label
        ? '<form method="dialog" class="row"><button value="no">' + t('ui.cancel') + '</button><button class="primary spacer" value="yes">' +
          esc(label) +
          '</button></form>'
        : ''),
  );
  return new Promise((resolve) => {
    function close() {
      if (box.open) return;
      box.removeEventListener('close', close);
      resolve(box.returnValue === 'yes');
    }
    box.addEventListener('close', close);
  });
}
function failure(e) {
  if (String(e) === 'EGIT_NOT_ROOT') e = t('ui.gitRoot');
  auditResult(t('ui.operationFailed'),String(e));
}
function lock(value) {
  pending = value;
  $('#workspace').inert = $('footer').inert = value;
  for (const item of document.querySelectorAll('body > header > :not(.windowControls)')) item.inert = value;
}
function recentProjects() {
  try {
    const list = JSON.parse(prefs.recent || '[]');
    return Array.isArray(list)
      ? list.filter((p) => p && typeof p.path === 'string' && typeof p.name === 'string')
      : [];
  } catch {
    return [];
  }
}
function remember(item) {
  const id = window.projectKey(item.path);
  const other = p => window.projectKey(p.path) !== id;
  const indexed = projects.find(p => !other(p));
  // Opening a repository updates its branch. Keep scanner metadata so returning
  // to a large catalog doesn't drop the activity date until the next scan.
  if (indexed) item = {...item, kind:indexed.kind || item.kind, provider:indexed.provider, activity:indexed.activity || 0};
  const recent = recentProjects().filter(other);
  recent.push(item);
  try {
    prefs.recent = JSON.stringify(recent.slice(-25));
  } catch {
    message(t('ui.couldNotSaveRecentProjects'));
  }
  projects = [item, ...projects.filter(other)];
}
function frame(view) {
  document.querySelector('.auditPanel')?.dismiss?.(false);
  if (typeof closeHistoryMenu === 'function') closeHistoryMenu();
  document.querySelector("#branchPicker")?.closePicker?.();
  // openRepo can replace state before this frame releases the previous catalog.
  if (workspace.view) {
    workspace.scroll = document.querySelector('.catalogRows')?.scrollTop || 0;
    workspace.view.stop();
    workspace.view = null;
  }
  state.view = view;
  desktopSession.schedule();
  document.body.classList.toggle('focus', false);
  document.body.classList.toggle('pro', state.pro);
  $('#top').innerHTML = '';
  $('#historyBar').replaceChildren();
  main.className = 'full';
  main.innerHTML = '';
  sidebar();
  for (const key of ['easy', 'pro'])
    $('[data-do=' + key + ']').classList.toggle('on', state.pro === (key === 'pro'));
  if (!state.pro && state.path && !['catalog','server','flow','reviews','releases'].includes(view)) {
    const step = state.working.length
      ? ['changes', t('ui.stageChanges')]
      : state.status.behind
        ? (state.status.ahead ? ['branches', t('ui.branchesDiverged')] : ['pull', t('ui.pullChanges')])
      : state.status.ahead
        ? ['push', t('ui.pushCommits')]
        : ['reviewNew', t('ui.openPrMr')];
    $('#top').innerHTML =
      '<div class="tools nextSteps" style="padding-left:0"><b>' + t('ui.nextStep') + '</b>' +
      btn(step[0], step[1], 'check', 'outline') +
      btn('flow', t('ui.taskOrRelease'), 'graph') +
      '</div>';
  }
  return ++revision;
}
async function render(view = state.view) {
  if (!state.path) view = 'catalog';
  if (view === 'operations') {
    if (!$('#body').firstElementChild) await render('history');
    return operations(view);
  }
  if (view === 'branches') {
    await render('history');
    if (state.view === 'history') return pickBranch();
    return;
  }
  if (state.view === 'catalog' && view !== 'catalog' && state.reloadAfterSync)
    return openRepo(state.path,false,{view});
  const returnToGraph = ['pair', 'revision'].includes(state.view);
  if (view === 'history' && state.view === 'pair') state.file = state.beforePair || 0;
  const id = frame(view);
  try {
    switch (view) {
      case 'catalog':
        return catalog();
      case 'history':
        return await loadHistory(id, returnToGraph);
      case 'changes':
        state.file = state.currentFiles.get('changes') || 0;
        if (!state.working[state.file]) state.file = 0;
        return workingDiff();
      case 'revision':
      case 'pair':
      case 'head':
      case 'reviewDiff':
        return openEditor();
      case 'flow':
      case 'reviews':
      case 'releases':
        return await window.openHub(view);
      case 'blame':
        return await blameView();
      case 'hosting':
        return hosting();
      case 'server':
        return await operations(view);
    }
  } catch (e) {
    if (id === revision) {
      main.innerHTML = '<div class="clean">' + btn('refresh', t('ui.retry'), 'sync') + '</div>';
      failure(e);
    }
  }
}
async function openRepo(path, initial = false, launch = {}) {
  if (state.path!==path) desktopSession.save();
  const saved = launch.resume ? desktopSession.restore(path) : null;
  const token = ++revision;
  try {
    const [status,branchIndex] = await Promise.all([invoke('status',{path}), readBranchIndex(path)]);
    if (!status.upstream) {
      const remotes = await action('remotes', '', path);
      status.hasOrigin = remotes.split(/\r?\n/).includes('origin');
    }
    if (token !== revision) return;
    const root = state.root,
      pro = state.pro;
    if (!states.has(path))
      states.set(path, {
        path,
        commit: 0,
        pair: [],
        scope: '',
        filter: '',
        historyFile: '',
        collapsed: new Set(),
        currentFiles: new Map(),
        file: 0,
        draft: '',
        log: [],
      });
    state = states.get(path);
    if (typeof launch.draft === 'string') state.draft = launch.draft;
    if (typeof launch.filter === 'string') state.filter = launch.filter;
    if (typeof launch.historyFile === 'string') state.historyFile = launch.historyFile;
    if (validHash(launch.selectedSha)) state.selected = launch.selectedSha;
    const previous = state.working?.[state.currentFiles.get('changes')];
    const working = workingRows(status.files);
    if (previous) {
      const sameName = working.findIndex((p) => p.path === previous.path);
      const sameMode = working.findIndex((p) => p.path === previous.path && p.mode === previous.mode);
      state.currentFiles.set('changes', Math.max(0, sameMode < 0 ? sameName : sameMode));
    }
    const staged = new Set(working.flatMap((f, i) => (f.mode === 'staged' ? [i] : [])));
    const conflicts = new Set(working.filter(row => row.conflict).map(row => row.path));
    Object.assign(state, {
      root,
      pro,
      status,
      branch: status.branch, branchIndex,
      working,
      picked: new Set(),
      pickAnchor: null,
      staged,
      conflicts,
      reloadAfterSync: false,
      inspected: null,
      commits: null,
      paths: null,
    });
    remember({ name: fileName(path), path, branch: status.branch, kind: 'Git' });
    if (saved) {
      launch = {...launch,view:saved.view};
      const index = working.findIndex(row=>row.path===saved.file && row.mode===saved.fileMode);
      state.currentFiles.set('changes',Math.max(0,index<0 ? working.findIndex(row=>row.path===saved.file) : index));
      state.selected = saved.selectedSha;
      state.scope = saved.scope;
      state.scopeRef = saved.scopeRef;
      state.graphScroll = saved.scroll;
      state.filter = state.historyFile = '';
    }
    const file = launch.file || '';
    if (file) {
      const n = working.findIndex((row) => row.path === file);
      if (n !== -1) state.currentFiles.set('changes', n);
      else if (launch.view === 'changes') message(t('ui.unchangedFile') + ' ' + file);
    }
    const view =
      !launch.view || launch.view === 'auto' ? (working.length ? 'changes' : 'history') : launch.view;
    if (view === 'head' && file) {
      const mode = working.some(r=>r.path===file && r.mode==='untracked') ? 'untracked' : 'head';
      const raw = await invoke('diff',{path,file,mode,a:'',b:''});
      if (token !== revision) return;
      state.snapshot = {file, files:parsePatch(raw)};
      state.file = 0;
      return render('head');
    }
    if (['stage','unstage'].includes(view) && file) {
      await render('changes');
      if (state.conflicts.has(file)) return advanced('conflict', {file});
      const staged = view==='stage';
      const title=staged?t('ui.stageFile'):t('ui.unstageFile');
      if (await approveIndexChange(working.filter(row=>row.path===file),staged)) await mutate('stage',{path,file,staged},title);
      return;
    }
    if (view === 'compare') {
      state.pair = [launch.a, launch.b];
      state.historyFile = launch.historyFile || '';
      return await openPair(false, file);
    }
    if (file && ['history', 'blame'].includes(view)) state.historyFile = launch.historyFile ?? file;
    if (['pair', 'revision', 'reviewDiff'].includes(view) && !state.snapshot) return render('history');
    return await render(view);
  } catch (e) {
    if (token !== revision) return;
    if (launch.scanFolder && String(e) === 'EGIT_NOT_ROOT') return scan(path);
    await render('catalog');
    if (launch.resume && initial) return;
    if (!initial || launch.view === 'compare' || String(e) !== 'EGIT_NOT_ROOT') failure(e);
  }
}
async function mutate(command, args, note, next = 'changes') {
  if (pending) return;
  lock(true);
  try {
    const result = await invoke(command, args);
    if (args.op === 'rebase-apply' && result) note = result;
    if (command === 'commit') {
      state.draft = '';
      state.selected = '';
      state.graphScroll = 0;
      state.filter = state.historyFile = state.scope = '';
    }
    state.log.unshift(note);
    await openRepo(args.path, false, { view: next });
  } catch (e) {
    await openRepo(args.path, false, { view: 'changes' });
    failure(e);
  } finally {
    lock(false);
  }
}
async function stageRow(n) {
  const row = state.working[n];
  if (!row || pending) return;
  state.currentFiles.set('changes', n);
  const staged = row.mode !== 'staged';
  if (state.conflicts.has(row.path)) {
    await render('changes');
    return advanced('conflict', { file: row.path });
  }
  if (!await approveIndexChange([row],staged)) return;
  await mutate(
    'stage',
    { path: state.path, file: row.path, staged },
    (staged ? t('ui.staged') + ' ' : t('ui.unstaged') + ' ') + row.path,
    'changes',
  );
}
async function stageBlock(n, index) {
  const row = state.working[n];
  if (!row || pending) return;
  if (row.conflict) return advanced('conflict', {file:row.path});
  const staged = row.mode !== 'staged';
  await mutate(
    'hunk',
    { path: state.path, file: row.path, staged, patch: row.raw, index },
    t('ui.updatedHunk') + ' ' + (index + 1),
    'changes',
  );
}
async function stageAll(add, rows = state.working) {
  if (pending) return;
  const { path } = state;
  const list = rows.filter((row) => (add ? row.mode !== 'staged' : row.mode === 'staged'));
  if (!list.length) return;
  if (list.some(row => row.conflict)) return message(t('ui.resolveConflictsOneFileAt'));
  if (!await approveIndexChange(list,add)) return;
  const scroll = $('.fileTree')?.scrollTop;
  const toolbar = $('.fileTools');
  const busy = setTimeout(() => {
    if (!toolbar?.isConnected) return;
    toolbar.setAttribute('aria-busy','true');
    toolbar.dataset.busy = t('ui.updatingIndex',{count:list.length});
  }, 200);
  lock(true);
  try {
    try {
      await stageFiles(path, list, add);
      state.log.unshift((add ? t('ui.staged') + ' ' : t('ui.unstaged') + ' ') + list.length);
    } catch (e) {
      failure(e);
    }
    await openRepo(path, false, { view: 'changes' });
    const tree = $('.fileTree');
    if (tree && scroll !== undefined && state.path === path) tree.scrollTop = scroll;
  } finally {
    clearTimeout(busy);
    toolbar?.removeAttribute('aria-busy');
    lock(false);
  }
}
async function commit() {
  if (state.conflicts.size) return message(t('ui.resolveConflictsBeforeCommitting'));
  if (!state.staged.size || !state.draft.trim()) return message(t('ui.selectFilesAndEnterA'));
  return mutate('commit', { path: state.path, message: state.draft }, t('ui.commitCreated'), 'history');
}
async function ai() {
  const token = revision;
  let server;
  try {
    server = await action('ai-server');
  } catch (error) {
    if (token === revision) message(t('catalog.aiUnavailable') + ' ' + error);
    return;
  }
  if (token !== revision) return;
  if (!state.path || state.view === 'catalog') return message(t('catalog.openFirst'));
  if (!state.staged.size) return message(t('ui.stageChangesFirst'));
  if (
    !(await dialog(
      t('ui.suggestACommitMessage'),
      server +
        '\n' + t('ui.theEntireStagedPatchWill') + '\n\n' + [...state.staged].map(i=>state.working[i].path).join('\n'),
      t('ui.sendPatch'),
    ))
  )
    return;
  lock(true);
  try {
    const suggestion = await action('suggest');
    if (token!==revision) return;
    suggestDraft($('#draft'),suggestion,()=>{
      state.draft += (state.draft ? '\n' : '') + suggestion;
      $('#draft').value = state.draft;
    });
  } finally {
    lock(false);
  }
}

const projectIcon = (p, i) =>
  `<span class="badge" ${tone(i)}>${icon(window.repoGlyph(p.provider),16)}</span>`;
function sidebar() {
  const { path, view, pro } = state;
  const p = { name: path ? fileName(path) : t('ui.projects'), path: path || state.root, kind: !path };
  const selected = view === 'head' ? 'changes' : ['revision', 'pair'].includes(view)
    ? 'history'
    : ['reviewDiff', 'hosting'].includes(view)
      ? 'reviews'
      : view === 'operations'
        ? 'branches'
        : view === 'blame'
          ? 'history'
          : view;
  const nav = [
    ['changes', t('ui.edits'), 'edit'],
    ['history', t('ui.history'), 'clock'],
    ['branches', t('ui.branches'), 'branch'],
    ['reviews', 'PR / MR', 'pr'],
    ['flow', 'Git Flow', 'graph'],
  ];
  $('#side').innerHTML =
    btn('catalog', t('ui.projects'), 'grid', view === 'catalog' ? 'on' : '') +
    '<hr>' +
    (p.kind
      ? ''
      : nav
          .filter(([id]) => pro || id !== 'branches')
          .map(([id, title, ic]) => btn(id, title, ic, id === selected ? 'on' : ''))
          .join('')) +
    '<div style="margin-top:auto"></div>' +
    (p.kind ? btn('oauth',t('ui.accounts'),'server') : btn('server', t('ui.server'), 'server')) +
    (view === 'catalog' ? '' : btn('init', t('ui.initGit'), 'plus'));
  $('#context').innerHTML =
    btn('switchProject', '<strong class="ell">' + esc(p.name) + '</strong>' + icon('down', 13), p.kind ? 'layers' : window.repoGlyph(projects.find(r=>window.projectKey(r.path)===window.projectKey(p.path))?.provider)) +
    (p.kind
      ? ''
      : btn('branches', '<span class="ell">' + esc(state.branch) + '</span>' + icon('down', 13), 'branch') +
        symbol('new', t('ui.newBranch'), 'plus') +
        (state.view==='history'?symbol('tag',t('ops.tags'),'tag'):''));
  $('#context [data-do=switchProject]').title = p.path;
  if (!p.kind) $('#context [data-do=branches]').title = state.branch;
  $('header .search').title = t('ui.quickSearch') + ' (Ctrl+K)';
  $('#sync').innerHTML = ['catalog','server','flow','reviews','releases'].includes(state.view) || p.kind
    ? ''
    : syncBar(state.status);
  $('#commitActions')?.remove?.();
  if (view === 'history' && path && $('#sync').insertAdjacentHTML) {
    $('#sync').insertAdjacentHTML('beforebegin',
      '<button class="outline" type="button" id="commitActions" aria-label="'+esc(t('commit.actions'))+'" data-tip="'+esc(t('commit.hint'))+'" aria-haspopup="menu" aria-expanded="false">'+
      icon('branch',16)+'<span>'+esc(t('commit.actions'))+'</span>'+icon('down',13)+'</button>');
    $('#commitActions').onclick = event => {
      const row = $('#rows .current');
      if (row && !pending) openCommitActions({anchor:event.currentTarget, hash:row.dataset.historyHash});
    };
  }
  $('footer span').textContent = p.path;
}
function matches(p, q) {
  const data = [p.name, p.path, p.branch, p.kind, p.provider].join(' ').toLowerCase().replaceAll('\\', '/');
  return q
    .trim()
    .toLowerCase()
    .replaceAll('\\', '/')
    .split(/\s+/)
    .every((w) => data.includes(w));
}
function results(q, commands = false, choices = projects) {
  const actions = [
    ['catalog', t('ui.allProjects'), 'grid'],
    ['catalog', t('ui.findNestedProjects'), 'folder'],
    ['init', t('ui.initGit'), 'plus'],
    ['shell', t('ui.settingsGitPathLanguageDefault'), 'terminal'],
    ['oauth', t('ui.accountsGithubGitlabForgejo'), 'server'],
    ['theme', t('ui.theme'), 'sun'],
    ['server', t('ui.setUpServer'), 'server'],
    ['refresh', t('ui.refresh'), 'sync'],
    ['stash',t('ops.stashes'),'clock'],
    ['tag',t('ops.tags'),'tag'],
    ['worktree',t('ops.worktrees'),'folder'],
    ['mergePreview', t('ui.previewMerge'), 'branch'],
    ['conflict', t('ui.resolveConflicts'), 'edit'],
    ['rebase', 'Rebase', 'branch'],
    ['externalTUI', t('ui.openInSystemTerminal'), 'branch'],
    ['manual', t('ui.compareBySha'), 'split'],
    ...tabs,
    ['new', t('ui.newBranch'), 'branch'],
    ['ai', t('ui.aiAssistant'), 'spark'],
  ];
  const commandList = commands
    ? (!state.path ? actions.slice(0, 6) : actions)
        .filter(([key, name]) => (name + ' ' + key).toLowerCase().includes(q.toLowerCase()))
        .map((a) => btn(...a))
        .join('')
    : '';
  const list = choices
    .map((p, i) =>
      matches(p, q)
        ? btn(
            'repo:' + i,
            projectIcon(p, i) +
              '<span><b>' +
              esc(p.name) +
              '</b> ' +
              tag(p.branch, 1) +
              '<br><small>' +
              esc(p.path) +
              ' - ' +
              esc(p.kind || 'Git') +
              '</small></span>',
          )
        : '',
    )
    .join('');
  return (
    (q ? list + commandList : commandList + list) ||
    '<p class="empty">' + t('ui.noResultsTryPartOf') + '</p>'
  );
}
let lastQuery = '';
let paletteProjects = [];
function quickSwitch(scoped) {
  const group = scoped && currentProject();
  paletteProjects = group ? group.items : projects.slice();
  modal(group ? group.path : t('ui.quickSwitch'),
    '<input id="paletteQuery" aria-label="' + t('ui.search') + '" placeholder="' + t('ui.nameBranchPath') +
    '"><div class="list" id="paletteResults"></div>' + (scoped && state.pro && state.path ? btn('worktree',t('ops.worktrees'),'folder','dialog-action') : '') +
    (group ? btn('catalog', t('ui.allProjects'), 'tree', 'dialog-action') : ''));
  const input = $('#paletteQuery');
  const paint = () => { $('#paletteResults').innerHTML = results(input.value, !group, paletteProjects); };
  paint();
  input.oninput = paint;
  input.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const first = $('#paletteResults button');
      if (first) e.key === 'Enter' ? first.click() : first.focus();
    }
  };
}
