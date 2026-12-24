const prefs = localStorage;
const main = $('#body'),
  box = $('dialog');
const states = new Map();
let revision = 0,
  pending = false,
  timer,
  projects = [],
  state = { view: 'catalog', path: '', root: prefs.root || '', pro: prefs.mode !== 'easy', log: [] };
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
  $('#toast').textContent = String(text);
  $('#toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('#toast').hidden = true), 3200);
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
      esc(text) +
      '</pre>' +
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
  state.log.unshift(t('ui.error') + ' ' + String(e));
  dialog(t('ui.operationFailed'), String(e));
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
  const recent = recentProjects().filter((p) => p.path !== item.path);
  recent.push(item);
  try {
    prefs.recent = JSON.stringify(recent.slice(-25));
  } catch {
    message(t('ui.couldNotSaveRecentProjects'));
  }
  projects = [item, ...projects.filter((p) => p.path !== item.path)];
}
function frame(view) {
  state.view = view;
  if (!['changes', 'revision', 'pair', 'head', 'reviewDiff'].includes(view)) editorOptions.focus = false;
  document.body.classList.toggle('focus', editorOptions.focus);
  document.body.classList.toggle('pro', state.pro);
  $('#top').innerHTML = '';
  $('#historyBar').replaceChildren();
  main.className = 'full';
  main.innerHTML = '';
  sidebar();
  for (const key of ['easy', 'pro'])
    $('[data-do=' + key + ']').classList.toggle('on', state.pro === (key === 'pro'));
  if (!state.pro && state.path && view !== 'catalog') {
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
      case 'branches':
        return await branches(id);
      case 'flow':
        return flow();
      case 'reviews':
        return await reviews(id);
      case 'blame':
        return await blameView();
      case 'hosting':
        return hosting();
      case 'server':
      case 'operations':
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
  const token = ++revision;
  try {
    const status = await invoke('status', { path });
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
      branch: status.branch,
      working,
      staged,
      conflicts,
      inspected: null,
      commits: null,
      paths: null,
    });
    remember({ name: fileName(path), path, branch: status.branch, kind: 'Git' });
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
      if (await dialog(title+'?', path+'\n'+file,title)) await mutate('stage',{path,file,staged},title);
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
    await render('catalog');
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
    message(note);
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
  await mutate(
    'stage',
    { path: state.path, file: row.path, staged },
    (staged ? t('ui.staged') + ' ' : t('ui.unstaged') + ' ') + row.path,
  );
}
async function stageBlock(n, index) {
  const row = state.working[n];
  if (row.conflict) return advanced('conflict', {file:row.path});
  const staged = row.mode !== 'staged';
  if (
    !(await dialog(
      staged ? t('ui.stageThisHunk') : t('ui.unstageThisHunk'),
      row.path + ' - ' + (index + 1) + ' / ' + row.blocks,
      t('ui.confirm'),
    ))
  )
    return;
  await mutate(
    'hunk',
    { path: state.path, file: row.path, staged, patch: row.raw, index },
    t('ui.updatedHunk') + ' ' + (index + 1),
  );
}
async function stageAll() {
  const { path, working } = state;
  const add = working.some((row) => row.mode !== 'staged');
  const list = working.filter((row) => (add ? row.mode !== 'staged' : row.mode === 'staged'));
  if (state.conflicts.size) return message(t('ui.resolveConflictsOneFileAt'));
  if (
    !(await dialog(
      add ? t('ui.stageAllChanges') : t('ui.unstageAllChanges'),
      list.map((row) => row.path).join('\n'),
      t('ui.confirm'),
    ))
  )
    return;
  lock(true);
  try {
    await stageFiles(path, list, add);
    state.log.unshift((add ? t('ui.staged') + ' ' : t('ui.unstaged') + ' ') + list.length);
  } catch (e) {
    failure(e);
  } finally {
    await openRepo(path, false, { view: 'changes' });
    lock(false);
  }
}
async function commit() {
  if (state.conflicts.size) return message(t('ui.resolveConflictsBeforeCommitting'));
  if (!state.staged.size || !state.draft.trim()) return message(t('ui.selectFilesAndEnterA'));
  if (
    !(await dialog(
      t('ui.commitTo') + ' ' + state.branch + '?',
      state.path +
        '\n\n' +
        state.draft +
        '\n\n' +
        [...state.staged].map((i) => state.working[i].path).join('\n'),
      t('ui.createCommit'),
    ))
  )
    return;
  return mutate('commit', { path: state.path, message: state.draft }, t('ui.commitCreated'), 'history');
}
async function ai() {
  if (!state.path || !state.staged.size) return dialog(t('ui.aiAssistant'), t('ui.stageChangesFirst'));
  const token = revision;
  const server = await action('ai-server');
  if (token !== revision) return;
  if (
    !(await dialog(
      t('ui.suggestACommitMessage'),
      server +
        '\n' + t('ui.theEntireStagedPatchWill'),
      t('ui.sendPatch'),
    ))
  )
    return;
  lock(true);
  try {
    const suggestion = await action('suggest');
    if (await dialog(t('ui.commitMessage'), suggestion, t('ui.addToDraft'))) {
      state.draft += (state.draft ? '\n' : '') + suggestion;
      await render('changes');
    }
  } finally {
    lock(false);
  }
}

const projectIcon = (i) =>
  `<span class="badge" ${tone(i)}>${esc(projects[i].name.slice(0, 1).toUpperCase())}</span>`;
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
    btn('init', t('ui.initGit'), 'plus');
  $('#context').innerHTML =
    btn('search', '<strong class="ell">' + esc(p.name) + '</strong>' + icon('down', 13), 'box') +
    (p.kind
      ? ''
      : btn('branches', '<span class="ell">' + esc(state.branch) + '</span>' + icon('down', 13), 'branch') +
        symbol('new', t('ui.newBranch'), 'plus'));
  $('#context').title = p.path;
  $('#context [data-do=search]').title = p.path + ' (Ctrl+K)';
  if (!p.kind) $('#context [data-do=branches]').title = state.branch;
  $('header .search').title = t('ui.quickSearch') + ' (Ctrl+K)';
  $('#sync').innerHTML = p.kind
    ? ''
    : syncBar(state.status);
  $('footer span').textContent = p.path;
}
function matches(p, q) {
  const data = [p.name, p.path, p.branch, p.kind].join(' ').toLowerCase().replaceAll('\\', '/');
  return q
    .trim()
    .toLowerCase()
    .replaceAll('\\', '/')
    .split(/\s+/)
    .every((w) => data.includes(w));
}
function results(q, commands = false) {
  const actions = [
    ['catalog', t('ui.allProjects'), 'grid'],
    ['catalog', t('ui.findNestedProjects'), 'folder'],
    ['init', t('ui.initGit'), 'plus'],
    ['shell', t('ui.settingsGitPathLanguageDefault'), 'terminal'],
    ['oauth', t('ui.accountsGithubGitlabForgejo'), 'server'],
    ['theme', t('ui.theme'), 'sun'],
    ['server', t('ui.setUpServer'), 'server'],
    ['refresh', t('ui.refresh'), 'sync'],
    ['operations', t('ui.operations'), 'branch'],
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
  const list = projects
    .map((p, i) =>
      matches(p, q)
        ? btn(
            'repo:' + i,
            projectIcon(i) +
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
function searchable(palette) {
  $(palette ? '#paletteQuery' : '#query').oninput = (e) => {
    if (!palette) lastQuery = e.target.value;
    $(palette ? '#paletteResults' : '#results').innerHTML = results(e.target.value, palette);
  };
  $(palette ? '#paletteQuery' : '#query').onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const first = $(palette ? '#paletteResults button' : '#results button');
      if (first) e.key === 'Enter' ? first.click() : first.focus();
    }
  };
}
const searchBox =
  '<input id="query" aria-label="' + t('ui.search') + '" placeholder="' + t('ui.nameBranchPath') + '"><div class="list" id="results"></div>';
function catalog() {
  $('#top').innerHTML =
    '<div class="bar" style="padding-bottom:16px"><h1>' + t('ui.allProjectsLabel') + ' ' +
    projects.length +
    '</h1><div class="spacer"></div>' +
    (state.path ? btn('history', t('ui.backToGraph'), 'clock') : '') +
    btn('clone', t('ui.clone'), 'pull') +
    btn('import', t('ui.importCatalog'), 'folder', 'outline') +
    btn('init', t('ui.initGit'), 'plus', 'primary') +
    '</div>';
  $('#body').innerHTML =
    '<div class="block"><div class="row"><input id="root" aria-label="' + t('ui.projectsFolder') + '" value="' +
    esc(state.root) +
    '">' +
    btn('choose', t('ui.browse'), 'folder') +
    btn('open', t('ui.open'), '', 'outline') +
    btn('scan', t('ui.findNested'), 'search', 'primary') +
    '</div>' +
    searchBox +
    '</div>';
  $('#root').onkeydown = (e) => {
    if (e.key === 'Enter') dispatch('scan');
  };
  $('#results').style.maxHeight = 'none';
  $('#query').value = lastQuery;
  $('#results').innerHTML = results(lastQuery);
  searchable(false);
  $('#query').focus();
}

function flow() {
  $('#body').innerHTML =
    '<div class="cards">' +
    [t('ui.newTask'), t('ui.prepareRelease'), t('ui.hotfix')]
      .map(
        (title, i) =>
          `<section class="block card"><span class="cap">${kinds[i]}</span><h2>${title}</h2><div class="row">${tag(i === 2 ? 'main' : 'develop', 1)} -> ${tag(kinds[i] + '/*', i)}</div><p>${[t('ui.workOnASeparateBranch'), t('ui.stabilizeOpenAPrTo'), t('ui.fixFromMainPublishA')][i]}</p>${btn('flowStart:' + i, t('ui.start'), 'plus', 'outline')}</section>`,
      )
      .join('') +
    '</div><div class="block"><h2>' + t('ui.currentBranch') + '</h2>' +
    tag(state.branch) +
    btn('reviewNew', t('ui.preparePrMr'), 'pr', 'outline') +
    btn('finish', t('ui.finish'), 'check', 'outline') +
    btn('build', t('ui.buildAndPublish'), 'box', 'primary') +
    '</div>';
}

function importData() {
  modal(
    t('ui.importCatalog'),
    '<p>' + t('ui.selectJsonFromToolsDiscover') + '</p><input id="json" aria-label="' + t('ui.jsonFile') + '" type="file" accept=".json"><span id="error" role="alert"></span>',
  );
  $('#json').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const error = $('#error');
    try {
      if (file.size > 5000000) throw Error();
      const list = JSON.parse(await file.text());
      if (
        !Array.isArray(list) ||
        !list.every(
          (p) =>
            p && ['name', 'branch', 'kind', 'path'].every((k) => typeof p[k] === 'string' && p[k].length),
        )
      )
        throw Error();
      if (!box.open || !error.isConnected) return;
      const paths = new Set(projects.map((p) => p.path));
      let added = 0;
      for (const { name, branch, kind, path } of list)
        if (!paths.has(path)) {
          projects.push({ name, branch, kind, path });
          paths.add(path);
          added++;
        }
      box.close();
      lastQuery = '';
      render('catalog');
      message(t('ui.projectsAdded') + ' ' + added);
    } catch {
      error.textContent = t('ui.selectAValidDiscoverPy');
    }
  };
}
