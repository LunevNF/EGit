'use strict';

const escapeText = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const button = (action, label, cls = '', tip = '') =>
  `<button class="${cls}" data-action="${action}" type="button"${tip ? ' data-tip="' + esc(tip) + '"' : ''}>${label}</button>`;

const session = JSON.parse(sessionStorage.egitTransfer || '{}');
sessionStorage.removeItem('egitTransfer');
let root = session.root || localStorage.root || session.path;
const terminalSession = navigationStore('terminal',()=>{
  if (!memory.has(repo.path)) return;
  const file = repo.files[repo.file];
  return {path:repo.path,root,branch:repo.branch,view:repo.source==='log'?'history':'changes',
    file:file?.path,fileMode:file?.mode,selectedSha:repo.log[repo.commit]?.hash,
    restorePanel:panel,scroll:$('#commits').scrollTop};
});
if (session.resume) {
  const saved = terminalSession.restore();
  if (saved) {
    Object.assign(session,saved,{historyFile:''});
    root = saved.root || saved.path;
  }
}
const memory = new Map();
const empty = (path) => ({
  path,
  name: path.split(/[\\/]/).at(-1),
  branch: '',
  ahead: 0,
  behind: 0,
  remote: '',
  files: [],
  staged: new Set(),
  log: [],
  file: 0,
  patch: 0,
  commit: 0,
  query: '',
  source: 'files',
  draft: '',
  comparison: [],
  patchFolders: new Set(),
  workFolders: new Set(),
});
// A catalog root can have hundreds of children. Only restore the selected path,
// never a launch operation such as --stage, after a WebView reload.
let repo = empty(session.path || sessionStorage.terminalPath || ''),
  repos = [],
  dirtyOnly = false,
  busy = false,
  request = 0,
  diffRequest = 0;
let pro = localStorage.mode !== 'easy',
  panel = 3;
const taskBox = $('#task');
function message(text) {
  const {summary,detail} = splitGitError(text);
  $('#message').textContent = summary;
  if (detail) return auditResult(t('term.failure'),String(text));
}

const displayPath = (r) => r.path.replaceAll('\\', '/');
const laneColors = ['hot', 'alt', 'ok', 'warn'];
function currentCommit() {
  const commit = repo.log[repo.commit];
  return commit && matchesQuery(commit) ? commit : undefined;
}
const comparing = () => Boolean(repo.a && repo.b);

const matchesQuery = (c) => historyAuditMatch(repo,c) &&
    repo.query
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((t) => [c.title, c.hash, c.ref, c.author, c.email, c.original_author, c.original_email, c.mapped_email, ...(c.linked_emails||[]), c.date, ...(repo.pager?.paths?.get(c.hash)||[])].join(' ').toLowerCase().includes(t));
const selectedCommits = () => orderedHistory(repo.log.filter(matchesQuery),repo.historySort);
function terminalMore(scroll=false) {
  const target=repo, pager=target.pager;
  if (!pager || pager.busy) return;
  if (scroll && pager.limit<pager.matches) {
    pager.limit+=historyBatch;
    return renderHistory();
  }
  const full=()=>Boolean(target.query.trim() || target.historySort || target.outsideFilter || pager.seek);
  if (!scroll && !full()) return;
  return extendHistory(target,target.log,()=>repo===target,full,(row,i)=>{
    target.indices.set(row.hash,i);
    row.ref=row.refs;
    return row;
  },()=>{
    if (pager.seek && target.indices.has(pager.seek)) target.commit=target.indices.get(pager.seek);
    pager.seek=null;
    target.laneWidth=Math.min(19,63/target.log.reduce((n,c)=>Math.max(n,c.lane),1));
    if (!full()) pager.limit=target.log.length;
    alignHistorySelection();
    renderHistory();
    if (pager.restore!=null) {
      $('#commits').scrollTop=pager.restore;
      delete pager.restore;
    }
    if (target.source==='log') renderDiff();
  },()=>load(target.path,{historyFile:target.historyFile}));
}
async function terminalPaths(target) {
  const pager=target.pager;
  if (!pager || pager.paths || pager.searching || target.historyFile) return;
  pager.searching=true;
  try {
    const raw=await action('paths','',target.path);
    if (repo!==target || pager!==target.pager) return;
    pager.paths=parseHistoryPaths(raw);
    alignHistorySelection();
    renderHistory();
    if(target.source==='log') renderDiff();
  } catch(e) { if(repo===target) message(String(e)); }
  finally {pager.searching=false;}
}
function alignHistorySelection() {
  if (currentCommit()) return;
  const first = repo.log.findIndex(matchesQuery);
  if (first >= 0) repo.commit = first;
  if (!comparing()) repo.patch = 0;
}
// Sweep each visible rail once instead of rescanning every earlier commit.
function graphEdges(limit) {
  const edges = Array.from({length:limit},()=>[]);
  if (repo.query.trim() || repo.historySort || repo.outsideFilter) return edges;
  for (let index=0; index<limit; index++) {
    const source=repo.log[index];
    source.parents.forEach((hash,parentIndex)=>{
      const target=repo.indices.get(hash);
      if (target == null) return;
      const a=source.lane, b=repo.log[target].lane;
      const edge={index,target,a,b,lane:parentIndex===0?a:b};
      for (let i=index; i<=target && i<limit; i++) edges[i].push(edge);
    });
  }
  return edges;
}
function graph(row,edges=graphEdges(row+1)) {
  const dense = compactHistory();
  const mid = dense ? 11 : 16;
  const bend = dense ? 6 : 9;
  const x = (lane) => 10 + lane * repo.laneWidth;
  const c = repo.log[row];
  let svg = '';
  for (const {index,target,a,b,lane} of edges[row] || []) {
        const start = index === row,
          end = target === row;
        const x1 = x(start ? a : lane),
          x2 = x(end ? b : lane),
          y1 = start ? mid : 0,
          y2 = end ? mid : mid * 2;
        svg +=
          '<path d="M' +
          x1 +
          ' ' +
          y1 +
          ' C' +
          x1 +
          ' ' +
          (y1 + bend) +
          ' ' +
          x2 +
          ' ' +
          (y2 - bend) +
          ' ' +
          x2 +
          ' ' +
          y2 +
          '" stroke="var(--' +
          laneColors[lane % 4] +
          ')" stroke-width="2.3" fill="none"/>';
  }
  const color = 'var(--' + laneColors[c.lane % 4] + ')';
  return `<svg viewBox="0 0 78 ${mid * 2}" preserveAspectRatio="none" aria-hidden="true">${svg}<circle cx="${x(c.lane)}" cy="${mid}" r="${c.parents.length > 1 ? (dense ? 5 : 6) : (dense ? 3.5 : 5)}" fill="${c.parents.length > 1 ? 'var(--bg)' : color}" stroke="${color}" stroke-width="2"/></svg>`;
}
// Shared graph menus use full revisions even when a comparison endpoint is
// beyond the loaded history page. Keep query, worktree and graph selection.
window.tagHost = {
  path: () => repo.path,
  branch: () => repo.branch,
  select(hash) {
    const index = repo.indices.get(hash);
    if (index == null) return;
    repo.commit = index;
    repo.source = 'log';
    panel = 2;
    if (!comparing()) repo.patch = 0;
    mark(2);
    for (const row of document.querySelectorAll('#commits .historyRow')) {
      row.classList.toggle('selected', row.dataset.historyHash === hash);
    }
    renderDiff();
  },
  compare: (a, b) => window.compareCommits(a.hash, b.hash, a.tag, b.tag),
  refresh: selectedSha => load(repo.path, { view: 'history', selectedSha }),
};
window.compareCommits = async (a, b, from = '', to = '') => {
  const resolve = hash => repo.log.find(c => c.hash === hash) || { hash };
  repo.a = resolve(a);
  repo.b = resolve(b);
  repo.pairTags = new Map([[a, from], [b, to]]);
  repo.patch = 0;
  repo.source = 'log';
  panel = 2;
  paint();
  focusPanel(2);
};
function renderHistory() {
  const filtered = selectedCommits();
  const pager=repo.pager;
  if (pager) {
    const key=JSON.stringify([repo.query,repo.historySort]);
    if (pager.key!==key) { pager.key=key; pager.limit=historyBatch; }
    pager.matches=filtered.length;
    if (!pager.failed && repo.log.length<pager.total) terminalMore();
    const selected=filtered.indexOf(repo.log[repo.commit]);
    if (selected>=pager.limit) pager.limit=selected+1;
    $('#commits').onscroll=()=>{if(nearHistoryEnd($('#commits'))) terminalMore(true);};
  }
  const edges=graphEdges(Math.min(filtered.length,pager?.limit ?? historyBatch));
  $('#logOrder').value=repo.historySort ? repo.historySort.key+(repo.historySort.desc?'-desc':'-asc') : 'graph';
  $('#commitQuery').value = repo.query;
  $('#remote').textContent =
    (repo.upstream_gone ? t('term.gone') : repo.upstream || t(`batch.${window.trackingState(repo)}`)) +
    ': ' +
    historyCount(pager,repo.log.length,filtered.length);
  $('#remote').title = repo.historyFile || repo.upstream || repo.remote || '';
  if (repo.historyFile) $('#remote').innerHTML = button('fullHistory', icon('close',15) + escapeText(repo.historyFile)+' '+historyCount(pager,repo.log.length,filtered.length));
  $('#pair').innerHTML =
    button('pinA', 'A ' + escapeText(repo.a?.hash.slice(0, 7) ?? t('term.start')), repo.a ? 'from' : '') +
    button('swap', icon('swap',17), 'swap') +
    button('pinB', 'B ' + escapeText(repo.b?.hash.slice(0, 7) ?? t('term.end')), repo.b ? 'to' : '') +
    button('clear', t('term.reset'), 'clear') +
    button('commitActions', icon('more', 15), 'termActions');
  const menu = $('#pair .termActions');
  menu.disabled = !currentCommit();
  menu.dataset.tip = t('commit.actions') + ' (Shift+F10)';
  menu.setAttribute('aria-label', menu.dataset.tip);
  menu.setAttribute('aria-haspopup', 'menu');
  menu.onclick = event => {
    event.stopPropagation();
    if (!busy && !pending && currentCommit())
      openCommitActions({ anchor: menu, hash: currentCommit().hash });
  };
  $('#pair .swap').disabled = !comparing();
  $('#pair .swap').setAttribute('aria-label',t('term.swapTitle'));
  $('#pair .swap').dataset.tip = t('term.swapTitle');
  $('#pair .clear').disabled = !repo.a && !repo.b;
  $('#pair [data-action=pinA]').title = t('term.startTitle');
  $('#pair [data-action=pinB]').title = t('term.endTitle');
  $('#commits').innerHTML =
    filtered.slice(0,pager?.limit ?? historyBatch)
      .map((c) => {
        const i = repo.indices.get(c.hash);
        const tag = historyChips(repo,c,'terminal');
        const marker = repo.a === c ? 'A' : repo.b === c ? 'B' : ' ';
        const hash = escapeText(c.hash.slice(0, 7));
        const name = escapeText(c.title);
        return `<div data-history-hash="${esc(c.hash)}" class="historyRow${i === repo.commit ? ' selected' : ''}">
 <button type="button" class="marker ${marker === 'A' ? 'from' : marker === 'B' ? 'to' : ''}" aria-label="${escapeText(t('term.compareHash', { hash }))}" aria-pressed="${marker !== ' '}" title="${escapeText(t('term.choosePair'))}" data-action="pin-${i}"><span class="termBox">${marker}</span></button>
 <button class="commit" data-action="commit-${i}">${graph(i,edges)}<span class="hash">${hash}</span>${tag}<span class="clip" data-tip="${name}">${name}</span><small class="author" data-tip="${escapeText(c.author)}" data-tip-detail="${escapeText(authorInfoText(c))}">${avatar(c.author,c)}${escapeText(c.author)}</small><small class="age">${escapeText(shortCommitDate(c.date))}</small></button></div>`;
      })
      .join('') ||
    '<p class="empty">' + t('term.emptyLog') + ' ' + (repo.query ? button('resetQuery', t('term.resetFilter')) : '') + '</p>';
  authorPhotos($('#commits'),repo.path,filtered.slice(0,pager?.limit ?? historyBatch));
  mountOutsideFilter(repo,$('#commits'),()=>{alignHistorySelection();mark(2);paint()});
}
function selectPair(slot, index = repo.commit) {
  const candidate = repo.log[index];
  if (!candidate || !selectedCommits().includes(candidate)) return message(t('term.chooseCommit'));
  if (slot === 'pin') {
    slot = repo.a === candidate ? 'pinA' : repo.b === candidate ? 'pinB' : !repo.a ? 'pinA' : 'pinB';
  }
  const key = slot === 'pinA' ? 'a' : 'b';
  if (repo[key === 'a' ? 'b' : 'a'] === candidate)
    return message(t('term.different'));
  repo[key] = repo[key] === candidate ? null : candidate;
  repo.commit = index;
  repo.patch = 0;
  repo.source = 'log';
  panel = 2;
  message(
    comparing()
      ? t('term.pairHelp')
      : repo.a || repo.b
        ? t('term.chooseOther', { key: repo.a ? 'B' : 'A' })
        : t('term.pairReset'),
  );
}
function clearPair() {
  repo.pairTags = null;
  repo.a = null;
  repo.b = null;
  repo.patch = 0;
  repo.source = repo.log.length ? 'log' : 'files';
  panel = 2;
  message(t('term.pairClosed'));
}
// View order is independent of the indices Git uses for staging and diff requests.
let visibleFiles = [];
function foldedFolders() {
  return comparing() ? repo.patchFolders : repo.workFolders;
}
function fileEntries(files, tree) {
  const root = { folders: new Map(), files: [] };
  files.forEach((file, index) => {
    const parts = file.path.split('/');
    const name = parts.pop();
    const directory = parts.join('/');
    let group = root;
    if (tree) {
      for (const part of parts) {
        if (!group.folders.has(part)) {
          const path = group.path ? group.path + '/' + part : part;
          group.folders.set(part, { name: part, path, folders: new Map(), files: [] });
        }
        group = group.folders.get(part);
      }
    }
    group.files.push({ file, index, name, directory });
  });
  const result = [];
  function visit(group, depth, parent, lines = []) {
    let left = group.folders.size + group.files.length;
    for (const folder of group.folders.values()) {
      const expanded = !foldedFolders().has(folder.path);
      const action = 'folder-' + result.length;
      const guides = depth ? [...lines,--left === 0] : [];
      result.push({ action, name: folder.name, path: folder.path, expanded, depth, parent, guides });
      if (expanded) visit(folder, depth + 1, action, guides);
    }
    for (const entry of group.files) {
      const action = (comparing() ? 'patch-' : 'file-') + entry.index;
      result.push({ ...entry, depth, parent, action, guides:depth ? [...lines,--left === 0] : [] });
    }
  }
  visit(root, 0, '');
  return result;
}

function renderFileRows(files, pair) {
  const tree = localStorage.fileLayout === 'tree';
  document.querySelectorAll('#fileToolbar button').forEach(el =>
    el.setAttribute('aria-pressed', String(el.dataset.action === (tree ? 'layout-tree' : 'layout-list'))));
  visibleFiles = fileEntries(files, tree);
  const container = $('#files');
  container.dataset.layout = tree ? 'tree' : 'list';
  container.innerHTML = visibleFiles.map(({file, index, name, directory, path, action, expanded, guides}) => {
    const indent = guides.length ? projectLines(guides) : "";
    if (!file) {
      return `<button type="button" class="row folder" data-action="${action}" aria-expanded="${expanded}" title="${escapeText(path)}">${indent}${icon('right',14)}<span dir="auto">${escapeText(name)}</span></button>`;
    }
    const selected = index === (pair ? repo.patch : repo.file) ? ' selected' : '';
    const staged = repo.staged.has(file);
    const part = !pair && file.partial ? `<small>${t(staged ? 'term.indexPart' : 'term.workPart')}</small>` : '';
    const dir = !tree && directory ? `<small dir="ltr">${escapeText(directory)}</small>` : '';
    const label = `<span class="filename" title="${escapeText(file.path)}"><span dir="auto">${escapeText(name)}</span>${dir}</span>`;
    const status = file.conflict ? '<b class="del">U</b>' : file.created ? '<b class="ok">A</b>' : file.deleted ? '<b class="del">D</b>' : '<b class="warn">M</b>';
    if (pair) {
      return `<button type="button" class="row file${selected}" data-action="${action}">${indent}${status}${label}<small class="ok">+${file.added}</small><small class="del">−${file.removed}</small></button>`;
    }
    const toggleLabel = file.conflict ? t('term.resolve') + ': ' + file.path : t('term.toggleIndex', { path: file.path });
    const toggle = `<button type="button" class="toggle ${staged ? 'ok' : 'muted'}" data-action="stage-${index}" aria-pressed="${staged}" aria-label="${escapeText(toggleLabel)}">${staged ? '<span class="termBox">'+icon('check',14)+'</span>' : '<span class="termBox"></span>'}</button>`;
    return `<div class="row file${selected}">${indent}${toggle}${status}${button(action, label + part, 'clip')}</div>`;
  }).join('') || '<p class="empty">' + t(pair ? 'term.same' : 'term.clean') + '</p>';
}
function renderPairFiles() {
  $('#fileMode').textContent = t('term.comparison');
  $('#summary').textContent = t('term.files', { count: repo.comparison.length });
  renderFileRows(repo.comparison, true);
  $('#stage').innerHTML = button('swap', 'X ' + t('term.swap')) + button('clear', t('term.exitKey'), 'primary');
}
function renderFiles() {
  if (comparing()) return renderPairFiles();
  $('#fileMode').textContent = t('term.changes');
  $('#summary').textContent = t(pro ? 'term.stagedCount' : 'term.selectedCount', { count: repo.files.length, selected: repo.staged.size });
  renderFileRows(repo.files, false);
  $('#stage').innerHTML =
    button('all', repo.files.length && repo.files.length === repo.staged.size ? t('term.clearAll') : t('term.selectAll')) +
    button('save', t('term.commitCount', { count: repo.staged.size }), 'primary');
}
function revealFile() {
  if (localStorage.fileLayout !== 'tree') return;
  const file = comparing() ? repo.comparison[repo.patch] : repo.files[repo.file];
  if (!file) return;
  const folders = foldedFolders();
  for (const path of folders) if (file.path.startsWith(path + '/')) folders.delete(path);
}
function focusEntry(action) {
  const target = $('#files [data-action="' + action + '"]');
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'nearest' });
}
function navigateFiles(key, action) {
  const current = visibleFiles.findIndex(entry => entry.action === action);
  const row = visibleFiles[current];
  if (!row) return;
  const folder = !row.file;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const right = key === 'ArrowRight';
    if (folder && row.expanded !== right) return trigger(action);
    if (!right && row.parent) return focusEntry(row.parent);
    if (right && !folder && comparing()) return trigger('nextPatch');
    if (!right || !folder) return;
  }
  const next = visibleFiles[current + (key === 'ArrowUp' ? -1 : 1)];
  if (next) return next.file ? trigger(next.action) : focusEntry(next.action);
}
const shortcuts = [
  ['/', 'find', t('term.find')],
  ['Space', 'stage', t('term.stage')],
  ['C', 'save', t('term.commit')],
  ['P', 'push', t('term.push')],
  ['F', 'flow', 'Git Flow'],
  ['R', 'review', 'PR / MR'],
  ['Y', 'pick', 'Cherry-pick'],
  ['?', 'help', t('term.keys')],
];
function shortcutHelp() {
  const keys = [
    ['1 2 3 4', t('term.panelHelp')], ['↑ ↓', t('term.moveHelp')],
    ['/', t('term.searchHelp')], ['Enter', t('term.enterHelp')],
    ['H', t('term.searchHistory')], ['A B', t('term.pairKeys')],
    ['X', t('term.swap')], ['Z', t('term.expand')], ['→', t('term.nextHelp')],
    ['Space', t('term.stageHelp')], ['C', t('term.commit')], ['P', t('term.push')],
    ['F', 'Git Flow'], ['R', 'PR / MR'], ['Y', t('term.pickHelp')],
    ['Esc', t('term.escapeHelp')], ['Ctrl+K', t('term.commands')],
    ['G', t('term.branchesHelp')], ['S', t('term.server')],
    ['L', t('term.fileHistory')], ['V', t('term.blame')],
    ['D', t('term.manual')], ['U', t('term.stageHunk')], ['F5', t('term.refresh')],
  ];
  return '<p>' + keys.map(([key, label]) => `<kbd dir="ltr">${key}</kbd> ${escapeText(label)}`).join('<br>') + '</p>';
}
function paint() {
  $('.tools button[data-action=server]').title = repo.remote || t('term.publish');

  $('#location').title = displayPath(repo);
  $('#location').innerHTML =
    `<b><bdi dir="ltr">${escapeText(displayPath(repo))}</bdi></b><br><span class="ok termBranch">${icon('branch',14)}${escapeText(repo.branch)}</span>`;
  $('#mode').textContent = pro ? t('term.pro') : t('term.easy');

  $('#termSync').innerHTML = memory.has(repo.path) ? syncBar(repo, true) : '';
  const counts = Array(21).fill(0);
  const localDay = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  const day = localDay(new Date());
  for (const entry of repo.log) {
    const n = 20 - day + localDay(new Date(entry.date));
    if (n >= 0 && n <= 20) counts[n]++;
  }
  const peak = Math.max(1,...counts);
  $('.activity').innerHTML =
    t('term.activity') + '<b aria-hidden="true">' +
    counts.map(n=>'<i style="height:'+Math.max(2,Math.round(16*n/peak))+'px"></i>').join('') +
    '</b>';
  $('.activity').title = t('term.activityTitle', { count: counts.reduce((n, x) => n + x, 0) });
  $('nav').innerHTML = (
    comparing()
      ? [
          ['H', 'query', t('term.history')],
          ['A', 'pinA', t('term.startKey')],
          ['B', 'pinB', t('term.endKey')],
          ['X', 'swap', t('term.swap')],
          ['Z', 'zoom', t('term.expand')],
          ['Esc', 'clear', t('term.exit')],
        ]
      : shortcuts
  )
    .filter(([key]) => pro || !['Space', 'Y'].includes(key))
    .map(([key, id, label]) => button(id, `<kbd>${key}</kbd> ${label}`))
    .join('');
  renderTree();
  renderHistory();
  renderFiles();
  renderDiff();
  mark(panel);
}
function mark(n) {
  panel = n;
  document.querySelectorAll('main>section').forEach((el, i) => el.classList.toggle('active', i + 1 === n));
}
function focusPanel(n) {
  mark(n);
  if (n === 3 && !visibleFiles.some(row => row.index === (comparing() ? repo.patch : repo.file))) {
    revealFile();
    renderFiles();
  }
  if ((n === 2 || n === 3) && !comparing()) {
    repo.source = n === 2 ? 'log' : 'files';
    renderDiff();
  }
  const el = document.querySelector('section.active');
  const target =
    el.querySelector('.selected button.commit, .selected button.clip, button.selected, #diff') ||
    el.querySelector('input, button');
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'nearest' });
}

function promptTask(title, content, accept, callback) {
  const form = taskBox.querySelector('form');
  form.innerHTML = `<h3>${title}</h3>${content}<div id="error" role="alert" class="del"></div><div class="bottom">${button('cancel', t('term.close'))}${accept ? `<button class="primary">${accept}</button>` : ''}</div>`;

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy || !callback) return;
    try {
      busy = true;
      form.inert = true;
      await callback(new FormData(form));
      taskBox.close();
    } catch (error) {
      showErrorText($('#error'),error);
    } finally {
      busy = false;
      form.inert = false;
    }
  };
  if (!taskBox.open) taskBox.showModal();
  form.querySelector('input,textarea,select,button')?.focus();
}

function synchronize(list = []) {
  const previous = repos;
  let recent = [];
  try {
    const stored = JSON.parse(localStorage.recent || '[]');
    if (Array.isArray(stored)) recent = stored.reverse().filter(item => item && typeof item.path === 'string');
  } catch {
    message(t('term.recentRead'));
  }
  const indexed = new Map(list.map(r => [projectKey(r.path),r]));
  repos = [
    ...new Map(
      [
        ...list,
        ...(dirtyOnly ? [] : recent),
        ...(memory.has(repo.path) ? [repo] : []),
      ]
        .filter((r) => r.path && window.catalogExclusions?.allowed(root,r.path) !== false)
        .map((r) => [projectKey(r.path), memory.get(r.path) || r])
        .filter(([,r]) => !dirtyOnly || r.files?.length),
    ).values(),
  ];
  for (const r of repos) {
    const item=indexed.get(projectKey(r.path));
    r.activity=item?.activity || r.activity || 0;
    if(item) r.provider=item.provider;
  }
  renderTree();
  if (list !== previous && !dirtyOnly) refreshTreeStatuses(repos).catch(e => message(String(e)));
}
async function load(path, options = {}) {
  if (path!==repo.path) terminalSession.save();
  const token = ++request;
  const historyFile = options.historyFile ?? (options.view === 'history' && options.file ? options.file : memory.get(path)?.historyFile || '');
  const [status, page, remote, branchIndex] = await Promise.all([
    invoke('status', { path }),
    historyRequest(path,historyFile),
    invoke('action', { path, op: 'remotes', value: '' }).catch(() => null),
    readBranchIndex(path),
  ]);
  if (token !== request) return;
  repo = memory.get(path) || empty(path);
  const log=page.rows;
  const old = repo.log[repo.commit]?.hash;
  repo.pager=pageState(page);
  if (log.length<page.total && (options.selectedSha || old) && !log.some(c=>c.hash===(options.selectedSha || old))) {
    repo.pager.seek=options.selectedSha || old;
    repo.pager.restore=options.scroll;
  }
  const previous = repo.files[repo.file];
  const previousFile = options.file || previous?.path;
  const rows = workingRows(status.files);
  const sameMode = rows.findIndex((r) => r.path === previousFile && r.mode === (options.fileMode ?? previous?.mode));
  Object.assign(repo, {
    ...status, branchIndex,
    activity: repos.find(r => projectKey(r.path) === projectKey(path))?.activity || 0,
    provider: repos.find(r => projectKey(r.path) === projectKey(path))?.provider,
    cache: null,
    historyFile,
    files: rows,
    log,
    staged: new Set(rows.filter((r) => r.mode === 'staged')),
    remote: remote?.split(/\r?\n/).includes('origin') ? 'origin' : '',
    hasOrigin: remote?.split(/\r?\n/).includes('origin'),
    has_remote: remote == null ? null : Boolean(remote.trim()),
    indices: new Map(log.map((c, i) => [c.hash, i])),
    laneWidth: Math.min(19, 63 / Math.max(1, ...log.map((c) => c.lane))),
    file: sameMode >= 0 ? sameMode : Math.max(0, rows.findIndex((r) => r.path === previousFile)),
  });
  log.forEach((c) => (c.ref = c.refs));
  repo.commit = repo.indices.get(options.selectedSha || old) ?? 0;
  if (typeof options.draft === 'string') repo.draft = options.draft;
  if (typeof options.filter === 'string') repo.query = options.filter;
  if (options.a && options.b && options.view === 'compare') {
    const resolve = (hash) => log.find((c) => c.hash === hash) || { hash };
    repo.a = resolve(options.a);
    repo.b = resolve(options.b);
    repo.requested = options.file;
    repo.commit = repo.indices.get(options.selectedSha) ?? repo.indices.get(options.b) ?? 0;
  } else if (options.restorePanel) {
    repo.a = log.find(c => c.hash === options.a);
    repo.b = log.find(c => c.hash === options.b);
  }
  alignHistorySelection();
  if (options.view === 'history' || !rows.length) repo.source = 'log';
  if (options.view === 'changes' || options.working) repo.source = 'files';
  for (const key of ['a', 'b'])
    if (repo[key]) repo[key] = repo.log.find((c) => c.hash === repo[key].hash) || repo[key];
  memory.set(path, repo);
  rememberProject();
  synchronize(repos);
  message(displayPath(repo));
  paint();
  terminalSession.schedule();
}
function parse(raw) {
  return parseGitPatch(raw, true);
}
function patchText(patch, label, actionLabel) {
  let hunk = 0;
  let left = 0,
    right = 0,
    active = false;
  if (patch.lines.length > 12000) return '<pre>' + escapeText(patch.lines.join('\n')) + '</pre>';
  const content = patch.lines
    .map((line) => {
      const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (match) {
        active = true;
        left = Number(match[1]);
        right = Number(match[2]);
        if (actionLabel) return button('hunk-'+hunk++,escapeText(line)+'   '+label,'alt patchAction',actionLabel);
        return '<div class="alt">' + escapeText(line) + '   ' + label + '</div>';
      }
      if (!active) return '';
      const cls = line[0] === '+' ? 'ok' : line[0] === '-' ? 'del' : '';
      if (line.startsWith('\\')) return '<div>' + escapeText(line) + '</div>';
      return `<div class="${cls}"><small>${cls === 'ok' ? '' : left++}</small><small>${cls === 'del' ? '' : right++}</small>${escapeText(line)}</div>`;
    })
    .join('');
  return content || '<pre>' + escapeText(patch.lines.join('\n')) + '</pre>';
}
async function renderDiff() {
  const token = ++diffRequest;
  const pair = comparing(),
    single = !pair && repo.source === 'log';
  const c = currentCommit(),
    row = repo.files[repo.file];
  const diff = $('#diff'),
    hint = $('#hint');
  diff.scrollTop = diff.scrollLeft = 0;
  hint.innerHTML = '';
  $('#path').textContent = '';
  if (!pair && (single ? !c : !row)) {
      diff.textContent = single && repo.query ? t('term.noMatchCommits') : t('term.noChanges');
    hint.innerHTML = button(single ? 'focus-3' : 'focus-2', single ? t('term.workTree') : t('term.toHistory'));
    return;
  }
  const args = {
    path: repo.path,
    mode: pair ? 'pair' : single ? 'commit' : row.mode,
    a: pair ? repo.a.hash : single ? c.hash : '',
    b: pair ? repo.b.hash : '',
    file: pair || single ? repo.historyFile || '' : row.path,
  };
  const key = JSON.stringify(args);
  diff.textContent = t('term.reading');
  try {
    const patches = repo.cache?.key === key ? repo.cache.patches : parse(await invoke('diff', args));
    if (token !== diffRequest) return;
    repo.cache = { key, patches };
    if (pair) {
      repo.comparison = patches;
      if (repo.requested) {
        repo.patch = Math.max(
          0,
          patches.findIndex((p) => p.path === repo.requested),
        );
        repo.requested = '';
      }
      if (repo.patch >= patches.length) repo.patch = 0;
      if (panel === 4 || !visibleFiles.length) revealFile();
      renderPairFiles();
    }
    if (single && repo.patch >= patches.length) repo.patch = 0;
    const patch = patches[pair || single ? repo.patch : 0];
    if (!patch) {
      diff.textContent = t('term.noDiff');
      hint.innerHTML = button(pair ? 'clear' : 'focus-3', pair ? t('term.exitKey') : t('term.workTree'));
      return;
    }
    $('#path').textContent = pair || single ? patch.path : row.path;
    const endpoint = commit => {
      const name = (pair && repo.pairTags?.get(commit.hash)) || commitNames(commit)[0];
      return (name ? name+' ' : '') + commit.hash.slice(0,7);
    };
    const base = single && c.parents[0];
    const parent = base && (repo.log.find(row=>row.hash===base) || {hash:base});
    const caption = pair
      ? 'A '+endpoint(repo.a)+' / B '+endpoint(repo.b)
      : single
        ? (parent ? t('ui.parent')+' '+endpoint(parent) : t('ui.emptyTree'))+' / '+t('ui.commit')+' '+endpoint(c)
        : '';
    const staged = row?.mode === 'staged';
    const status = pair ? caption : single ? c.title : staged ? t('term.staged') :
      row.mode === 'untracked' ? t('term.newFile') : t('term.unstaged');
    diff.innerHTML =
      (caption ? '<div class="alt">' + escapeText(caption) + '</div>' : '') +
      patchText(patch, caption ? '' : escapeText(status),
        !caption && pro && !row.conflict && canStageHunk(patch) ? t(staged?'term.unstageHunk':'term.stageHunk') : '');
    hint.innerHTML =
      `<span><b class="ok">+${patch.added}</b> <b class="del">−${patch.removed}</b></span><span class="clip muted">${escapeText(status)}</span>` +
      (patches.length > 1
        ? button('nextPatch', t('term.fileIndex', { number: repo.patch + 1, total: patches.length }))
        : '') +
      (single && c.parents.length > 1 ? button('parent',t('term.parentKey')) : '') +
      (single && pro ? button('pick', 'Cherry-pick', '', commitPickTip(c)) + button('rewrite',t('ops.editCommit')) : '') +
      (!caption && pro && !row.conflict && canStageHunk(patch) ? button('hunk',t('term.hunkKey')) : '') +
      (!caption
        ? button(
            'stage-' + repo.file,
            row.conflict ? t('term.resolve') : staged ? t('term.unstage') : t('term.stageFile'),
            'ok',
          )
        : '') +
      button('zoom', document.body.classList.contains('zoom') ? t('term.back') : t('term.zoom'));
  } catch (e) {
    if (token === diffRequest) {
      showErrorText(diff,e);
      repo.comparison = [];
      if (pair) renderPairFiles();
    }
  }
}
function gui(reload = false) {
  const pair = comparing();
  sessionStorage.egitTransfer = JSON.stringify({
    root,
    ...(reload ? { restorePanel:panel, search:$('#search').value, fileMode:repo.files[repo.file]?.mode } : {}),
    path: repo.path,
    view: !memory.has(repo.path)
      ? 'projects'
      : pair
        ? 'compare'
        : repo.source === 'log'
          ? 'history'
          : 'changes',
    draft: repo.draft,
    filter: repo.query,
    historyFile: repo.historyFile || '',
    selectedSha: currentCommit()?.hash,
    a: repo.a?.hash,
    b: repo.b?.hash,
    file: pair
      ? repo.comparison[repo.patch]?.path
      : repo.source === 'files'
        ? repo.files[repo.file]?.path
        : repo.historyFile || '',
  });
  if (reload) window.location.reload();
  else window.location.href = 'index.html';
}
$('header a').onclick = (e) => {
  e.preventDefault();
  if (!busy && !pending) gui();
};
async function stage(rows, staged) {
  const path = repo.path;
  try {
    if (await approveIndexChange(rows,staged)) await stageFiles(path, rows, staged);
  } finally {
    if (repo.path === path) {
      repo.cache = null;
      await load(path, { working: true });
    }
  }
}
function save() {
  if (repo.files.some((row) => row.conflict)) return message(t('term.fixFirst'));
  if (!repo.staged.size) return message(t('term.chooseFiles'));
  promptTask(
    t('term.commit'),
    '<p>' +
      escapeText(repo.path) +
      '<br>' +
      escapeText(repo.branch) +
      '</p><pre>' +
      escapeText([...repo.staged].map((f) => f.path).join('\n')) +
      '</pre><label>' + t('term.commitMessage') + '<textarea name="title" rows="4" required>' +
      escapeText(repo.draft) +
      '</textarea></label>' + button('ai',t('term.suggest')),
    t('term.createCommit'),
    async (data) => {
      await invoke('commit', { path: repo.path, message: data.get('title') });
      repo.cache = null;
      repo.draft = '';
      repo.query = '';
      repo.commit = 0;
      await load(repo.path, { view: 'history' });
      message(t('term.committed'));
    },
  );
  taskBox.querySelector('textarea').oninput = (e) => (repo.draft = e.target.value);
}

function trigger(key) {
  if (busy || pending) return;
  run(key).catch(failure);
}
async function run(key) {
  const [op, index] = key.split('-');
  if (op === 'palette' && taskBox.open) taskBox.close();
  const i = Number(index);
  if (op === 'group' || op === 'scope' || op === 'allGroups') return selectProjectGroup(op,i);
  if (op === 'refresh') return withRefreshIndicator(() => memory.has(repo.path) ? load(repo.path) : scanProjects(root));
  if (['order','mode','collapse','expand','rootMark','starMark','starRepo','branches'].includes(op)) return explorerAction(op,index);
  if (op === 'folderMenu') return terminalFolderMenu(i);
  if (op === 'report') return openGroupReport(projectGroups[i]);
  if (op === 'scan') return routeTerminal('scan');
  if (op === 'stopScan') return cancelProjectScan();
  if (op === 'cancel') return taskBox.close();
  if (op === 'layout') {
    await setFileLayout(index);
    mark(3);
    revealFile();
    renderFiles();
    $('#files .selected')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (op === 'folder') {
    const row = visibleFiles[i];
    if (!row || row.file) return;
    mark(3);
    if (row.expanded) foldedFolders().add(row.path);
    else foldedFolders().delete(row.path);
    renderFiles();
    return focusEntry(row.action);
  }
  if (!memory.has(repo.path) && !['repo', 'find', 'help', 'init', 'server', 'focus', 'settings', 'palette'].includes(op))
    return message(t('term.selectProject'));
  if (comparing() && ['save', 'stage', 'all', 'file', 'pick', 'pull', 'fetch', 'push', 'publish', 'flow', 'review'].includes(op))
    return message(t('term.closePair'));
  switch (op) {
    case 'init':
      return createRepository();
    case 'publish':
      return publish();
    case 'server':
      return memory.has(repo.path) ? operations('server') : advanced('oauth');
    case 'flow':
      return flow();
    case 'review':
      return render('reviews');
    case 'rewrite': return advanced('rewrite', {hash: currentCommit().hash});
    case 'pick':
      return pick();
    case 'parent':
      return compareParent();
    case 'settings':
      return window.shellPreferences();
    case 'palette':
      return palette();
    case 'hunk':
      return selectHunk(index===undefined ? undefined : i);
    case 'ai':
      return suggest();
    case 'fetch':
    case 'pull':
    case 'push':
      if (!repo.remote && !repo.upstream) return publish();
      return perform(op);
    case 'save':
      return save();
    case 'all': {
      const add = repo.files.length !== repo.staged.size;
      const rows = repo.files.filter((r) => repo.staged.has(r) !== add);
      if (!rows.length) return;
      busy = true;
      try {
        await stage(rows, add);
      } finally {
        busy = false;
      }
      break;
    }
    case 'stage': {
      if (index !== undefined) repo.file = i;
      const row = repo.files[repo.file];
      if (!row) return message(t('term.noChanges'));
      if (row.conflict) {
        repo.source = 'files';
        return advanced('conflict', { file: row.path });
      }
      busy = true;
      try {
        await stage([row], !repo.staged.has(row));
      } finally {
        busy = false;
      }
      panel = 3;
      break;
    }
    case 'repo': {
      const path = repos[i].path;
      const hidden = !visibleProjectRows.some(row => row.repo?.path === path);
      const saved = terminalSession.restore(path);
      await load(path,saved ? {...saved,historyFile:''} : {});
      if (hidden && path === repo.path) revealProject(path);
      focusPanel(saved?.restorePanel || 1);
      if (saved && repo.indices.has(saved.selectedSha)) $('#commits').scrollTop = saved.scroll;
      return;
    }
    case 'swap':
      if (!comparing()) return;
      repo.requested = repo.comparison[repo.patch]?.path;
      [repo.a, repo.b] = [repo.b, repo.a];
      repo.patch = 0;
      break;
    case 'fullHistory':
      return load(repo.path, { historyFile: '', view: 'history' });
    case 'query':
      mark(2);
      $('#commitQuery').focus();
      return $('#commitQuery').select();
    case 'resetQuery':
      delete repo.outsideFilter;
      repo.query = '';
      panel = 2;
      break;
    case 'pin':
    case 'pinA':
    case 'pinB':
      selectPair(op, index === undefined ? repo.commit : i);
      break;
    case 'clear':
      document.body.classList.remove('zoom');
      clearPair();
      break;
    case 'zoom': {
      const zoomed = document.body.classList.toggle('zoom');
      const toggle = $('#hint [data-action="zoom"]');
      if (toggle) toggle.textContent = zoomed ? t('term.back') : t('term.zoom');
      return focusPanel(4);
    }
    case 'nextPatch': {
      const count = comparing() ? repo.comparison.length : repo.cache?.patches.length;
      if (!count) return;
      repo.patch = (repo.patch + 1) % count;
      panel = 4;
      break;
    }
    case 'focus':
      return focusPanel(i);
    case 'find':
      mark(1);
      $('#search').focus();
      return $('#search').select();
    case 'commit':
      repo.commit = i;
      if (!comparing()) repo.patch = 0;
      repo.source = 'log';
      panel = 2;
      break;
    case 'patch':
      repo.patch = i;
      panel = 3;
      break;
    case 'file':
      repo.file = i;
      repo.source = 'files';
      panel = 3;
      break;
    case 'help':
      return promptTask(
        t('term.keys'),
        button('palette', t('term.commandsTitle')) + shortcutHelp(),
      );
  }
  paint();
  focusPanel(panel);
}
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (target) {
    const key = target.dataset.action;
    if ((e.ctrlKey || e.metaKey) && key.startsWith('commit-')) return trigger(key.replace('commit-', 'pin-'));
    trigger(key);
  }
});
$('#search').oninput = renderTree;
$('#search').onfocus = () => mark(1);
$('#diff').onfocus = () => mark(4);
$('#theme').onchange = (e) =>
  (localStorage.terminalTheme = document.documentElement.dataset.theme = e.target.value);
$('#mode').onclick = () => {
  pro = !pro;
  localStorage.mode = pro ? 'pro' : 'easy';
  paint();
  message(
    pro ? t('term.proHelp') : t('term.easyHelp'),
  );
};
$('#commitQuery').onfocus = () => mark(2);
$('#commitQuery').oninput = (e) => {
  const previous = currentCommit();
  repo.query = e.target.value;
  $('#commits').scrollTop=0;
  if (repo.query.trim()) terminalPaths(repo);
  alignHistorySelection();
  if (!comparing() && (previous !== currentCommit() || repo.source !== 'log')) {
    repo.source = 'log';
    renderDiff();
  }
  renderHistory();
};
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.target.closest('[popover]')) return;
  if (e.key === 'F5') {
    e.preventDefault();
    if (!pending && !busy && memory.has(repo.path) && !document.getElementById('egit-setup') &&
        !document.querySelector('dialog[open]')) load(repo.path).catch((e) => message(String(e)));
    return;
  }
  if (
    document.getElementById('egit-setup') ||
    document.querySelector('dialog[open]') ||
    pending || busy || e.altKey ||
    e.target.matches('select,textarea')
  )
    return;
  if (panel === 2 && e.key === 'F10' && e.shiftKey && !e.target.matches('input')) {
    e.preventDefault();
    $('#pair .termActions').click();
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    if (e.code === 'KeyK') {
      e.preventDefault();
      trigger('palette');
    }
    return;
  }
  const zoom = document.body.classList.contains('zoom');
  if (e.key === 'Escape') {
    if (zoom) return trigger('zoom');
    if (e.target.id === 'commitQuery') {
      e.preventDefault();
      return trigger('resetQuery');
    }
    if (e.target.id === 'search') {
      $('#search').value = '';
      renderTree();
      return focusPanel(1);
    }
    if (panel === 1 && projectScope) return trigger('allGroups');
    if (comparing() || repo.a || repo.b) return trigger('clear');
    if (repo.query) return trigger('resetQuery');
    $('#search').value = '';
    renderTree();
    return focusPanel(1);
  }
  if (e.target.matches('input')) {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.target.id === 'commitQuery') {
        const first = selectedCommits()[0];
        if (first) trigger('commit-' + repo.log.indexOf(first));
      } else {
        const first = visibleProjectRows.find(r => r.repo);
        if (first) trigger(first.action);
        else if (visibleProjectRows.length) focusProjectRow(visibleProjectRows[0].action);
      }
    }
    return;
  }
  if (!zoom && e.target.matches('#tree [data-action]') && (e.key === 'Home' || e.key === 'End')) {
    e.preventDefault();
    const row = visibleProjectRows.at(e.key === 'Home' ? 0 : -1);
    if (row) focusProjectRow(row.action);
    return;
  }
  if (e.code === 'KeyU' && panel === 1 && projectGroups.length) {
    e.preventDefault();
    const key = e.target.dataset.action?.replace(/^(branches|starRepo)-/,'repo-');
    const row = visibleProjectRows.find(item => item.action === key);
    const group = key?.startsWith('repo-') ? row?.groupAction || row?.parent : key;
    return trigger('report-' + (group?.split('-')[1] || 0));
  }
  const commandKey = {KeyG:'operations',KeyD:'manual',KeyL:'fileHistory',KeyV:'blame',KeyS:'server',KeyU:'hunk',KeyM:'parent'}[e.code];
  if (commandKey && memory.has(repo.path)) {
    e.preventDefault();
    routeTerminal(commandKey).catch(failure);
    return;
  }
  if (e.code === 'KeyZ') {
    e.preventDefault();
    return trigger('zoom');
  }
  if (!zoom && e.target.matches('#tree [data-action]') && /^Arrow(Left|Right|Up|Down)$/.test(e.key)) {
    e.preventDefault();
    mark(1);
    return navigateProjects(e.key, e.target.dataset.action);
  }
  if (!zoom && e.target.matches('#files button')) {
    const action = e.target.dataset.action;
    if (e.key === ' ') {
      if (action.startsWith('folder-') || action.startsWith('stage-')) return;
      e.preventDefault();
      if (!comparing() && action.startsWith('file-')) trigger(action.replace('file-', 'stage-'));
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' ||
        (localStorage.fileLayout === 'tree' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
      e.preventDefault();
      mark(3);
      return navigateFiles(e.key, action.replace('stage-', 'file-'));
    }
  }
  if (e.key === 'ArrowRight' && (comparing() || repo.source === 'log')) {
    e.preventDefault();
    return trigger('nextPatch');
  }
  if (e.code === 'KeyX' && comparing()) {
    e.preventDefault();
    return trigger('swap');
  }
  if (zoom) return;
  if (e.code === 'KeyH') {
    e.preventDefault();
    return trigger('query');
  }
  if (['KeyA', 'KeyB'].includes(e.code)) {
    e.preventDefault();
    return trigger('pin' + e.code.at(-1));
  }
  if (/^[1-4]$/.test(e.key)) return focusPanel(Number(e.key));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (panel === 4) return;
    e.preventDefault();
    if (panel === 3) return navigateFiles(e.key, comparing() ? 'patch-' + repo.patch : 'file-' + repo.file);
    if (panel === 1) return focusProjectRow(visibleProjectRows[0]?.action || 'allGroups');
    const rows = selectedCommits();
    if (!rows.length) return;
    const current = rows.indexOf(currentCommit());
    const next = Math.max(0, Math.min(rows.length - 1, current + (e.key === 'ArrowDown' ? 1 : -1)));
    return trigger('commit-' + repo.log.indexOf(rows[next]));
  }
  if (e.key === ' ' && panel === 2 && e.target.matches('button.commit')) {
    e.preventDefault();
    return trigger('pin');
  }
  if (e.key === ' ' && e.target.matches('button') && !e.target.matches('#files button')) return;
  const key = e.key === '?' ? '?' : e.code === 'Slash' ? '/' : e.code.replace('Key', '');
  const command = shortcuts.find((c) => c[0] === key);
  if (command) {
    e.preventDefault();
    trigger(command[1]);
  }
});

const clock = () => ($('time').textContent = new Date().toLocaleTimeString(uiLanguage()));
clock();
setInterval(clock, 1000);
async function start() {
  for (const [action, glyph] of [['palette','commands'],['settings','settings']]) {
    $('header [data-action="'+action+'"]').innerHTML = icon(glyph,18);
  }
  const order=$('#logOrder');
  const fields={title:t('ui.commit'),author:t('ui.author'),hash:'SHA',date:t('ui.date')};
  order.innerHTML='<option value="graph">'+t('ui.graph')+'</option>'+Object.entries(fields).map(([field,label])=>
    ['asc','desc'].map(dir=>'<option value="'+field+'-'+dir+'">'+label+' ('+t(dir==='asc'?'sort.asc':'sort.desc')+')</option>').join('')).join('');
  order.onchange=()=>{
    const [key,dir]=order.value.split('-');
    repo.historySort=key==='graph'?null:{key,desc:dir==='desc'};
    $('#commits').scrollTop=0;
    renderHistory();
  };
  const picker = $('#theme');
  picker.innerHTML += window.egitPalettes.map(([id, name]) =>
    '<option value="' + id + '">' + name + '</option>').join('');
  const standard = ['cyber','matrix','mono','paper'];
  Array.from(picker.options).forEach((opt,i)=>{opt.dataset.palette = standard[i] || opt.value;});
  const saved = localStorage.terminalTheme;
  const valid = ['Кибер','Матрица','Чёрно-белая','Бело-чёрная',...window.egitPalettes.map(([id]) => id)];
  picker.value = document.documentElement.dataset.theme = valid.includes(saved) ? saved : 'Кибер';
  if (await syncLanguage(session)) return;
  await loadFileLayout();
  $('#fileMode').textContent = t('term.changes');
  message(t('term.opening'));
  taskBox.oncancel = (e) => {
    if (busy || pending) e.preventDefault();
  };
  await launchTerminal();
}
start().catch(failure);
