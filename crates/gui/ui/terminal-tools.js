'use strict';

// The terminal keeps its four panels mounted. Shared repository operations render
// into the current terminal's command window, with a second layer for confirmations.
const prefs = localStorage;
const box = $('#confirm'), workspace = $('#workspace'), main = $('#body');
let revision = 0, pending = false;
const state = {
  view: 'history',
  get root() { return root; },
  get path() { return repo.path; },
  get branch() { return repo.branch; },
  get pro() { return pro; },
  get status() { return repo; },
  get log() { return repo.events ??= []; },
};
const action = (op, value = '', path = repo.path) => invoke('action', { path, op, value });
const parsePatch = raw => parse(raw);

function lock(value) {
  pending = value;
  for (const selector of ['header','main','footer','#workspace','#task']) $(selector).inert = value;
}
function modal(title, content) {
  box.innerHTML = '<div class="block"><div class="row"><h3 id="modalTitle">' + esc(title) +
    '</h3><div class="spacer"></div>' + btn('close',t('term.close')) + '</div>' + content + '</div>';
  if (!box.open) box.showModal();
  box.querySelector('input,textarea,select')?.focus();
}
function dialog(title, text, label) {
  box.returnValue = '';
  modal(title, '<pre>' + esc(text) + '</pre>' +
    (label ? '<form method="dialog" class="bottom"><button value="no">' + t('term.cancel') + '</button><button class="primary" value="yes">' +
      esc(label) + '</button></form>' : ''));
  return new Promise(resolve => {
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
  message(String(e));
  return dialog(t('term.failure'), String(e));
}
function frame(view) {
  state.view = view;
  main.innerHTML = '';
  main.className = pro ? 'pro' : '';
  $('#context').textContent = repo.name + (repo.branch ? ' (' + repo.branch + ')' : '');
  if (!workspace.open) workspace.showModal();
  workspace.scrollTop = 0;
  return ++revision;
}
workspace.oncancel = e => {
  if (pending) e.preventDefault();
  else if (['reviewDiff','hosting'].includes(state.view)) {
    e.preventDefault();
    routeTerminal('back').catch(failure);
  }
};
workspace.onclose = () => {
  if (workspace.open) return;
  ++revision;
  main.replaceChildren();
  state.view = repo.source === 'files' ? 'changes' : 'history';
};
box.oncancel = e => {
  if (box.querySelector('.block')?.inert) e.preventDefault();
};

async function render(view) {
  if (view === 'reviews') return reviews(frame(view));
  if (view === 'reviewDiff') {
    const { files, type, number, title } = state.snapshot;
    frame(view);
    main.innerHTML = '<h3>' + esc(type + ' #' + number + ': ' + title) + '</h3>' +
      '<div class="bar">' + btn('reviews',t('term.requests')) + btn('discussionNumber',t('term.discussion')) +
      btn('lines',t('term.lines')) + '</div>' +
      '<select aria-label="' + esc(t('term.reviewFile')) + '" id="reviewFile">' +
      files.map((file,i) => '<option value="' + i + '">' + esc(file.path) + '</option>').join('') +
      '</select><pre tabindex="0" id="reviewBody"></pre>';
    const file = $('#reviewFile');
    attachFilePicker(file);
    file.onchange = () => {
      const patch = files[file.selectedIndex];
      $('#reviewBody').innerHTML = patch ? patchText(patch, '') : t('term.noChanges');
      $('#reviewBody').scrollTop = 0;
    };
    return file.onchange();
  }
  if (view === 'server' || view === 'operations') return operations(view);
  if (view === 'hosting') return hosting();
  return openRepo(repo.path, false, { view });
}
async function openRepo(path, initial = false, options = {}) {
  const view = options.view;
  await load(path, options);
  if (view === 'server' || view === 'operations') return operations(view, options.scroll || 0);
  if (workspace.open) workspace.close();
}
async function mutate(command, args, note, next = 'changes') {
  if (pending) return;
  lock(true);
  try {
    const result = await invoke(command, args);
    const summary = args.op === 'rebase-apply' && result?.trim() ? result.trim() : note;
    state.log.unshift(summary);
    await openRepo(args.path, false, { view: next });
    message(summary);
  } catch (error) {
    await load(args.path, { view: 'changes' });
    failure(error);
  } finally { lock(false); }
}

function rememberProject() {
  const {name,path,branch} = repo;
  sessionStorage.terminalPath = path;
  if (state.lastPath !== path) {
    state.lastPath = path;
    state.profile = null;
    state.reviews = [];
  }
  try {
    const recent = JSON.parse(prefs.recent || '[]').filter(item => item.path !== path);
    recent.push({name,path,branch,kind:'Git'});
    prefs.recent = JSON.stringify(recent.slice(-25));
  } catch {
    message(t('term.recentSave'));
  }
}
function createRepository(path = '') {
  return window.startSetup(false, { path, paths: repos.map(item => item.path) });
}
function publish() {
  return window.startSetup(true, { path: repo.path, branch: repo.branch, name: repo.name });
}
function flow() {
  promptTask(t('term.flowNew'),
    '<label>' + t('term.scenario') + '<select name="kind"><option value="feature">' + t('term.feature') + '</option>' +
    '<option value="release">' + t('term.release') + '</option><option value="hotfix">' + t('term.hotfix') + '</option></select></label>' +
    '<label>' + t('term.nameVersion') + '<input required name="value" autocomplete="off"></label>' +
    '<p class="muted" id="route"></p><p>' + esc(repo.path) + '<br>' + esc(repo.branch) + '</p>' +
    '<button type="button" data-do="finish">' + t('term.finish') + '</button>', t('term.begin'), async data => {
      const op = data.get('kind'), value = data.get('value').trim();
      if (!value) throw Error(t('term.enterName'));
      await action(op, value);
      await load(repo.path, {view:'history'});
      message(t('term.branchCreated', { branch: repo.branch }));
    });
  const kind = taskBox.querySelector('select');
  kind.onchange = () => {
    taskBox.querySelector('input').placeholder = {feature:'session-timeout', release:'2.5.0', hotfix:'2.4.1'}[kind.value];
    $('#route').textContent = {
      feature:t('term.featureRoute'),
      release:t('term.releaseRoute'),
      hotfix:t('term.hotfixRoute'),
    }[kind.value];
  };
  kind.onchange();
}
async function pick() {
  const source = currentCommit(), path = repo.path;
  if (!source) return message(t('term.noPick'));
  const branches = (await action('branches')).trim().split(/\r?\n/).filter(Boolean);
  if (path !== repo.path) return;
  promptTask('Cherry-pick', '<p>' + esc(source.hash + ': ' + source.title) +
    '</p><label>' + t('term.pickTarget') + '<select required name="branch">' +
    branches.map(name => '<option ' + (name === repo.branch ? 'selected' : '') + '>' + esc(name) + '</option>').join('') +
    '</select></label><small>' + t('term.worktreeNote') + '</small>',
    t('term.apply'), async data => {
      const branch = data.get('branch');
      try {
        if (branch === repo.branch) await action('cherry-pick', source.hash);
        else await action('pick-into', JSON.stringify({branch, hash:source.hash}));
      } finally { await load(path); }
      message(t('term.picked', { hash: source.hash.slice(0, 7), branch }));
    });
}
async function suggest() {
  if (!repo.staged.size) return message(t('term.stageFirst'));
  const path = repo.path;
  const server = await action('ai-server');
  if (repo.path !== path || !taskBox.open) return;
  if (!(await dialog(t('term.suggestTitle'), server +
      '\n' + t('term.sensitive'), t('term.sendPatch')))) return;
  lock(true);
  try {
    const text = await action('suggest');
    if (await dialog(t('term.commitMessage'), text, t('term.appendDraft'))) {
      repo.draft += (repo.draft ? '\n' : '') + text;
      taskBox.querySelector('textarea').value = repo.draft;
    }
  } finally { lock(false); }
}
function canStageHunk(patch) {
  return patch.editable && !patch.created && !patch.deleted && patch.blocks > 0;
}
function hunkChoices(patch) {
  // Match the exact LF-delimited marker used by git.rs::hunk, including CRLF content.
  return patch.raw.split('\n@@ -').slice(1).map((body) => '@@ -' + body);
}
function selectHunk() {
  const patch = repo.cache?.patches[0], row = repo.files[repo.file];
  if (!pro || comparing() || repo.source !== 'files' || !row || row.conflict || !patch || !canStageHunk(patch) ||
      patch.path !== row.path || JSON.parse(repo.cache.key).mode !== row.mode)
    return message(t('term.chooseText'));
  const path = repo.path;
  const staged = row.mode !== 'staged';
  const hunks = hunkChoices(patch);
  promptTask(staged ? t('term.stageHunk') : t('term.unstageHunk'),
    '<p>' + esc(row.path) + '</p><select aria-label="' + esc(t('term.hunk')) + '" name="index">' +
    hunks.map((h,i) => '<option value="' + i + '">' + (i+1) + ': ' + esc(h.split('\n')[0]) + '</option>').join('') +
    '</select><pre id="piece" tabindex="0"></pre>', t('term.confirm'), async data => {
      if (repo.path !== path) throw Error(t('term.chooseAgain'));
      await invoke('hunk', {path,file:row.path,staged,patch:patch.raw,index:Number(data.get('index'))});
      await load(path, {working:true});
      message(t('term.indexUpdated'));
    });
  const select = taskBox.querySelector('select');
  select.onchange = () => $('#piece').textContent = hunks[select.selectedIndex];
  select.onchange();
}

function palette() {
  const available = [
    ['scan',t('term.scan')],
    ['dirty',t('term.dirty')],
    ['init',t('term.initFolder')],
    ['clone',t('term.cloneRepo')],
    ['settings',t('term.preferences')],
    ['oauth',t('term.accounts')],
    ['help',t('term.keys') + ' (?)'],
  ];
  if (memory.has(repo.path)) available.unshift(
    ['operations',t('term.operations') + ' (G)'],
    ['mergePreview',t('term.preview')],
    ['flow','Git Flow (F)'],
    ['server',t('term.remote') + ' (S)'],
    ['reviews',t('term.reviews') + ' (R)'],
    ['hosting',t('term.hosting')],
    ['manual',t('term.manual') + ' (D)'],
    ['fileHistory',t('term.fileHistory') + ' (L)'],
    ['blame',t('term.blame') + ' (V)'],
    ['head',t('term.compareHead')],
    ['conflict',t('term.conflicts')],
    ['rebase','Rebase'],
    ['pick','Cherry-pick (Y)'],
    ['revert',t('term.revert')],
    ['hunk',t('term.chooseHunk') + ' (U)'],
    ['build',t('term.builds')],
    ['log',t('term.log')],
  );
  promptTask(t('term.commandsTitle'),
    '<input type="search" aria-label="' + esc(t('term.commandSearch')) + '" placeholder="' + esc(t('term.commandHint')) + '"><div id="actions"></div>');
  const input = taskBox.querySelector('input');
  input.oninput = () => {
    const words = input.value.toLowerCase().trim().split(/\s+/);
    const matches = text => words.every(t => text.toLowerCase().replaceAll('\\','/').includes(t.replaceAll('\\','/')));
    const projects = input.value.trim() ? repos.filter(r => matches(r.path + ' ' + r.branch)).slice(0,12) : [];
    const commands = available.filter(pair => matches(pair.join(' '))).map(([id,label]) => btn(id, label)).join('');
    $('#actions').innerHTML = projects.map(r => btn('repo-' + repos.indexOf(r),
      '<span>' + esc(r.path) + ' <b>' + esc(r.branch) + '</b></span>')).join('') + commands || '<p>' + t('term.noMatches') + '</p>';
  };
  input.oninput();
  input.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const first = $('#actions button');
      if (e.key === 'Enter') first?.click();
      else first?.focus();
    }
  };
  $('#actions').onkeydown = e => {
    if (!(e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
    e.preventDefault();
    (e.key === 'ArrowUp' ? e.target.previousElementSibling || input : e.target.nextElementSibling)?.focus();
  };
}
async function scanProjects(directory, dirty = false) {
  if (dirty && !(await dialog(t('term.scanConfirm'),
    t('term.scanWarning') + '\n' +
    directory, t('term.check')))) return;
  const token = ++request;
  root = prefs.root = directory;
  message(t('term.searching'));
  const results = await invoke('scan',{root:directory});
  if (token !== request) return;
  let failures = 0;
  if (dirty) {
    const changed = [];
    for (const [i,r] of results.entries()) {
      if (token !== request) return;
      message(t('term.checking', { index: i + 1, total: results.length, name: r.name }));
      try {
        const status = await invoke('status', {path:r.path});
        if (token !== request) return;
        if (status.files.length) changed.push({...r, files:status.files});
      } catch { failures++; }
    }
    if (token !== request) return;
    dirtyOnly = true;
    repos = changed;
  } else {
    dirtyOnly = false;
    synchronize(results);
  }
  if (token !== request) return;
  $('#search').value = '';
  renderTree();
  focusPanel(1);
  message(failures ? t('term.unavailable', { count: repos.length, failed: failures }) : t('term.found', { count: repos.length }));
}
function selectedPath() {
  return comparing() ? repo.comparison[repo.patch]?.path :
    repo.source === 'files' ? repo.files[repo.file]?.path : repo.historyFile || repo.cache?.patches[repo.patch]?.path;
}
async function inspectFile(op, file = selectedPath()) {
  if (!file) return message(t('term.selectFile'));
  if (op === 'fileHistory') {
    const path = repo.path;
    await load(path,{historyFile:file,view:'history'});
    if (path !== repo.path) return;
    if (workspace.open) workspace.close();
    clearPair();
    repo.query = '';
    repo.commit = 0;
    paint();
    return focusPanel(2);
  }
  const path = repo.path;
  const blame = op === 'blame';
  const mode = repo.files.some(row => row.path === file && row.mode === 'untracked') ? 'untracked' : 'head';
  const text = blame ? await action('blame',file) : await invoke('diff',{path,file,mode,a:'',b:''});
  if (path !== repo.path) return;
  frame(op);
  main.innerHTML = '<h3>' + (blame ? t('term.blame') : t('term.head')) + ': ' + esc(file) +
    '</h3><div class="bar">' + btn('fileHistory',t('term.fileHistory')) +
    (blame ? '<label>' + t('term.line') + ' <input id="line" type="number" min="1" value="1"></label>' : '') +
    '</div><pre tabindex="0" id="fileData"></pre>';
  state.inspectedFile = file;
  const view = $('#fileData');
  if (!text) view.textContent = blame ? t('term.emptyFile') : t('term.noDiff');
  else if (!blame) view.innerHTML = parse(text).map(p => patchText(p,'HEAD')).join('');
  else {
    view.innerHTML = text.trimEnd().split('\n').map(line => '<div>' + esc(line) + '</div>').join('');
    $('#line').max = view.children.length;
    $('#line').oninput = e => {
      view.querySelector('.selected')?.classList.remove('selected');
      const target = view.children[e.target.valueAsNumber - 1];
      if (!target) return;
      target.classList.add('selected');
      target.scrollIntoView({block:'center'});
    };
  }
  view.focus();
}
function compareParent() {
  const commit = currentCommit();
  if (!commit?.parents.length) return message(t('term.noParent'));
  promptTask(t('term.compareParent'), '<p>' + esc(commit.title) +
    '</p><label>' + t('term.parent') + '<select name="parent">' +
    commit.parents.map((hash, i) => '<option value="' + esc(hash) + '">' + (i + 1) + ': ' + esc(hash) +
      '</option>').join('') + '</select></label>', t('term.compare'), async data => {
    const hash = data.get('parent');
    repo.a = repo.log.find(c => c.hash === hash) || {hash};
    repo.b = commit;
    repo.patch = 0;
    repo.source = 'log';
    panel = 2;
    paint();
  });
}
function manualPair() {
  const field = (name, value) => '<label>' + name +
    '<input required name="' + name + '" pattern="[a-fA-F0-9]{40}|[a-fA-F0-9]{64}" placeholder="' + esc(t('term.fullSha')) + '" value="' +
    esc(value || '') + '"></label>';
  promptTask(t('term.compareCommits'), field('A',repo.a?.hash || currentCommit()?.hash) + field('B',repo.b?.hash),
    t('term.compareAB'), async data => {
      const a = data.get('A').toLowerCase(), b = data.get('B').toLowerCase();
      if (a === b) throw Error(t('term.selectDifferent'));
      const args = {path:repo.path,mode:'pair',a,b,file:repo.historyFile || ''};
      const patches = parse(await invoke('diff',args));
      repo.cache = {key:JSON.stringify(args),patches};
      repo.a = repo.log.find(c => c.hash === a) || {hash:a};
      repo.b = repo.log.find(c => c.hash === b) || {hash:b};
      repo.patch = 0;
      repo.source = 'log';
      panel = 2;
      paint();
    });
}
async function routeTerminal(id) {
  if ((pending || busy) && id !== 'close') return;
  const [key, index] = id.split(':');
  switch (key) {
    case 'close': return box.close();
    case 'back':
      if (state.view === 'reviewDiff') return render('reviews');
      if (state.view === 'hosting') return operations('server');
      return workspace.close();
    case 'scan':
    case 'dirty': {
      const directory = await invoke('choose', {root:root || repo.path});
      if (directory) return scanProjects(directory, key === 'dirty');
      return;
    }
    case 'clone':
      return promptTask(t('term.cloneRepo'),
        '<label>' + t('term.url') + '<input name="url" required></label><label>' + t('term.folder') + '<input name="path" required></label>',
        t('term.clone'), async data => {
          const path = data.get('path').trim(), value = data.get('url').trim();
          if (!path || !value || /^https?:\/\/[^/]*@/i.test(value)) throw Error(t('term.noCredentials'));
          await action('clone',value,path);
          await load(path,{view:'history'});
        });
    case 'manual': return manualPair();
    case 'mergePreview': return inspectMerge();
    case 'fileHistory': return inspectFile(key, workspace.open ? state.inspectedFile : selectedPath());
    case 'head':
    case 'blame': return inspectFile(key);
    case 'operations':
    case 'reviews':
    case 'hosting': return render(key);
    case 'publish': return publish();
    case 'reviewNew': return newReview();
    case 'review': return showReview(Number(index));
    case 'discussion': return advanced('review', {...state.profile, head:String(state.reviews[index].number)});
    case 'discussionNumber': return advanced('review', {...state.profile, head:String(state.snapshot.number)});
    case 'lines': return window.openLineReview({...state.profile, head:String(state.snapshot.number),invoke});
    case 'oauth':
    case 'rebase':
    case 'conflict': return advanced(key, {file:selectedPath()});
    case 'finish': return perform('finish');
    case 'revert':
      if (!currentCommit()) return message(t('term.noSelection'));
      return perform('revert',currentCommit().hash);
    case 'log': return dialog(t('term.logTitle', { name: repo.name }), state.log.join('\n') || t('term.emptyList'));
    case 'build': return change('builds','',t('term.openBuilds'),t('term.openCI'));
    default: return run(key);
  }
}
document.addEventListener('click', e => {
  const target = e.target.closest('[data-do]');
  if (!target || (!workspace.contains(target) && !taskBox.contains(target) && !box.contains(target))) return;
  e.preventDefault();
  if (taskBox.contains(target)) taskBox.close();
  routeTerminal(target.dataset.do).catch(failure);
});

async function launchTerminal() {
  if (!repo.path) repo = empty(await invoke('root'));
  const {view, file} = session;
  if (typeof session.search === 'string') $('#search').value = session.search;
  if (['dirty','projects'].includes(view)) root = session.root || repo.path;
  root ||= repo.path;
  synchronize(await invoke('cached',{root}).catch(() => []));
  paint();
  if (view === 'dirty' || view === 'projects') return scanProjects(root,view === 'dirty');
  if (view === 'new') return createRepository(repo.path);
  try { await load(repo.path, session); }
  catch (error) {
    message(String(error) === 'EGIT_NOT_ROOT' ? t('ui.gitRoot') : String(error));
    if (!repos.length) await scanProjects(root);
    focusPanel(1);
    return;
  }
  if ([1, 2, 3, 4].includes(session.restorePanel)) focusPanel(session.restorePanel);
  else if (view === 'history' || view === 'compare') focusPanel(2);
  if (view === 'head' || view === 'blame') return inspectFile(view, file);
  if ((view === 'stage' || view === 'unstage') && file) {
    const staged = view === 'stage';
    const title = staged ? t('term.add') : t('term.remove');
    const row = repo.files.find(r => r.path === file);
    if (row?.conflict) return advanced('conflict', {file});
    if (await dialog(title + '?', repo.path + '\n' + file, title))
      await mutate('stage', {path:repo.path,file,staged}, title);
  }
  if (session.command) return routeTerminal(session.command);
  if (repos.length === 1 && root !== repo.path) {
    const directory = root;
    const items = await invoke('scan',{root});
    if (root === directory) synchronize(items);
  }
}
