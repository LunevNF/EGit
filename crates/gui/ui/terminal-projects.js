'use strict';

let projectScope = '', projectGroups = [], visibleProjectRows = [];
const closedProjects = new Set();
const closedMatches = new Set();
let projectQuery = '';
const projectGroupKey = group => group.path === null ? '@outside' : '/' + projectKey(group.path);
const projectArrow = icon('right',14);
const projectFolder = icon('folder',15);

function restoreProjectScope() {
  const saved = prefs.projectFolder;
  projectScope = '';
  if (!saved) return;
  const base = projectKey(root);
  const current = projectKey(repo.path);
  if (saved === '@outside') {
    if (projectKey(prefs.root || '') === base && !current.startsWith(base + '/')) projectScope = saved;
    return;
  }
  const key = projectKey(saved);
  if (key.startsWith(base + '/') &&
      (current === base || current === key || current.startsWith(key + '/'))) projectScope = '/' + key;
}

// Global command-palette results may point outside the current folder.
function revealProject(path) {
  const key = projectKey(path);
  if (!inExplorer(path)) termExplorer.mode = 'folders';
  const base = projectKey(root);
  const selected = projectScope.slice(1);
  if (projectScope && (projectScope === '@outside'
    ? key === base || key.startsWith(base + '/')
    : key !== selected && !key.startsWith(selected + '/'))) {
    projectScope = '';
    prefs.projectFolder = root;
  }
  for (const value of closedProjects) {
    if (value === '@outside' ? !key.startsWith(base + '/') :
        value === '/' + key || ('/' + key).startsWith(value + '/')) closedProjects.delete(value);
  }
  termExplorer.closed = termExplorer.closed.filter(path => closedProjects.has('/' + projectKey(path)));
  saveTerminalExplorer();
  $('#search').value = '';
  renderTree();
}

function renderTree() {
  const query = $('#search').value.toLowerCase().replaceAll('\\', '/').trim();
  if (query !== projectQuery) closedMatches.clear();
  projectQuery = query;
  const tokens = query.split(/\s+/);
  const matches = r => tokens.every(token => (displayPath(r) + ' ' + r.branch).toLowerCase().includes(token));
  explorerTools();
  for (const kind of ['roots','stars']) projectMarks.set(kind,new Set(termExplorer[kind].map(projectKey)));
  const included = repos.filter(r => inExplorer(r.path));
  const tree = projectTree(root || '', included);
  const feed = termExplorer.order === 'feed';
  const names = new Intl.Collator(undefined,{numeric:true});
  const byTime = termExplorer.order !== 'name';
  const compare = (a,b) => (byTime && (b.activity || 0) - (a.activity || 0)) || names.compare(a.name,b.name);
  explorerFolders = [];
  function prepare(group) {
    explorerFolders.push(group.path);
    group.activity = group.items.reduce((max,r) => Math.max(max,r.activity || 0),0);
    group.children.forEach(prepare);
    group.children.sort(compare);
  }
  prepare(tree);
  if (tree.outside.length) explorerFolders.push(null);
  const recent = {name:t('term.recent'), path:null, items:tree.outside, children:[]};
  function find(group) {
    if (projectGroupKey(group) === projectScope) return group;
    for (const child of group.children) {
      const match = find(child);
      if (match) return match;
    }
  }
  const scope = projectScope === '@outside' && recent.items.length ? recent : projectScope && find(tree);
  const indices = new Map(repos.map((r, i) => [r,i]));
  projectGroups = [];
  visibleProjectRows = [];
  const html = [];
  function groupRows(group, lines, parent) {
    const own = r => !feed && group.path !== null && projectKey(r.path) === projectKey(group.path);
    const items = group.items.filter(matches);
    const ordered = [...items].sort((a,b) => Number(own(b)) - Number(own(a)) || compare(a,b));
    if (!items.length && !scope) return;
    const index = projectGroups.push({...group, items}) - 1;
    const key = projectGroupKey(group);
    const expanded = !(query ? closedMatches : closedProjects).has(key);
    const action = 'group-' + index;
    const title = escapeText(group.path ?? group.name);
    const label = escapeText(group.name);
    visibleProjectRows.push({action, parent, expanded});
    html.push(`<div class="group" style="--level:0">${projectLines(lines)}
      <button type="button" class="groupToggle" data-action="${action}" aria-expanded="${expanded}" aria-label="${title}">${projectArrow}</button>
      <button type="button" class="groupName" data-action="scope-${index}" aria-pressed="${scope === group}" title="${title}&#10;${escapeText(t(scope === group ? 'term.allGroups' : 'term.onlyGroup'))}">
        ${projectFolder}<span dir="auto">${label}</span><small>${items.length}</small>
      </button>
      ${termProjectMarks(group.path,index,true)}
      <button type="button" class="groupReport" data-action="report-${index}" title="${escapeText(t('term.groupReport'))} (U)" aria-label="${escapeText(t('term.groupReport'))}: ${title}"${items.length ? '' : ' disabled'}>
        ${icon('graph',15)}
      </button></div>`);
    if (!expanded) return;
    const children = feed ? [] : group.children.filter(child => child.items.some(matches));
    const nested = new Set(children.flatMap(child => child.items));
    const direct = ordered.filter(r => !nested.has(r));
    direct.forEach((r,j) => {
      const i = indices.get(r);
      const actionId = 'repo-' + i;
      visibleProjectRows.push({action:actionId, parent:action, repo:r});
      const name = group === recent || feed ? displayPath(r) : r.name;
      const current = projectKey(r.path) === projectKey(repo.path);
      const title = esc(displayPath(r));
      html.push('<div class="projectRow">' + projectLines([...lines,!children.length && j === direct.length - 1]) +
        '<button type="button" data-action="' + actionId + '" class="row' + (current ? ' selected' : '') +
        '" title="' + title + '&#10;' + esc(r.branch || '') + '"><span dir="ltr">' + esc(name) + '</span>' +
        (r.files ? '<small class="' + (r.files.length ? 'warn' : 'ok') + '">' + (r.files.length ? '± ' + r.files.length : '✓') + '</small>' : '') +
        '<small>' + syncCount(r,true) + syncCount(r,false) + '</small></button>' + projectDate(r) +
        '<button class="repoBranch" data-action="branches-' + i + '" title="' + esc(t('ops.localBranches')) + ': ' +
        esc(r.branch || '') + '">' + icon('branch',14) + '<span dir="ltr">' + esc(r.branch || '') + '</span></button>' +
        termProjectMarks(r.path,i,false) + '</div>');
    });
    children.forEach((child,j) => groupRows(child,[...lines,j === children.length - 1],action));
  }
  if (scope) {
    html.push(button('allGroups',icon('back',15) + escapeText(t('term.allGroups')), 'allGroups'));
    groupRows(scope, []);
  } else {
    groupRows(tree, []);
    groupRows(recent, []);
  }
  const total = scope ? scope.items : included;
  const count = total.filter(matches).length;
  $('#count').textContent = count + ' / ' + total.length;
  if (!count) html.push('<p class="empty">' + t(!included.length && termExplorer.mode !== 'folders' ? 'term.noMarks' : 'term.noProjects') + '</p>');
  $('#tree').innerHTML = html.join('');
}

function focusProjectRow(action) {
  const row = $('#tree [data-action="' + action + '"]');
  row?.focus({preventScroll:true});
  row?.scrollIntoView({block:'nearest'});
}

function selectProjectGroup(op, index) {
  const group = projectGroups[index];
  if (!group && op !== 'allGroups') return;
  const key = group ? projectGroupKey(group) : '';
  const closed = projectQuery ? closedMatches : closedProjects;
  if (op === 'group') {
    if (closed.has(key)) closed.delete(key);
    else closed.add(key);
  } else {
    projectScope = key === projectScope ? '' : key;
    prefs.projectFolder = projectScope ? group.path ?? '@outside' : root;
    closed.delete(key);
    $('#tree').scrollTop = 0;
  }
  if (group && group.path !== null && !projectQuery) {
    termMark('closed',group.path,closed.has(key));
    saveTerminalExplorer();
  }
  mark(1);
  renderTree();
  focusProjectRow(op === 'group' ? 'group-' + index : 'group-0');
}

function navigateProjects(key, action) {
  const i = visibleProjectRows.findIndex(row => row.action === action.replace(/^(scope|report|rootMark|starMark)-/, 'group-').replace(/^(branches|starRepo)-/,'repo-'));
  const row = visibleProjectRows[i];
  if (!row) return;
  if (key === 'ArrowLeft') {
    if (row.expanded) return trigger(row.action);
    if (row.parent) return focusProjectRow(row.parent);
    if (projectScope) return trigger('allGroups');
    return;
  }
  if (key === 'ArrowRight') {
    if (row.repo) return trigger(row.action);
    if (!row.expanded) return trigger(row.action);
  }
  const next = visibleProjectRows[i + (key === 'ArrowUp' ? -1 : 1)];
  if (!next) return;
  if (next.repo) return trigger(next.action);
  focusProjectRow(next.action);
}

let activeScan;
async function cancelProjectScan() {
  const scan = activeScan;
  if (!scan) return;
  activeScan = undefined;
  $('#scanStatus').hidden = true;
  message(t('term.scanStopped'));
  await scan.cancel();
}

async function scanProjects(directory, dirty = false, background = false) {
  if (dirty && !(await dialog(t('term.scanConfirm'),
    t('term.scanWarning') + '\n' + directory, t('term.check')))) return;
  if (activeScan) await cancelProjectScan();
  const status = $('#scanStatus span');
  const token = request;
  let latest = directory;
  const scan = EGitDiscovery.start(directory, ({projects, visited, skipped, found}) => {
    if (scan !== activeScan) return;
    latest = projects.at(-1)?.path || latest;
    status.title = latest;
    status.textContent = t('term.scanProgress', {visited,found,skipped});
  });
  activeScan = scan;
  status.textContent = t('term.searching');
  status.title = directory;
  $('#scanStatus').hidden = false;
  try {
    const {projects, cancelled, skipped} = await scan.result;
    if (scan !== activeScan) return;
    if (cancelled) return message(t('term.scanStopped'));
    let failures = skipped;
    const changed = [];
    if (dirty) {
      for (const [i,r] of projects.entries()) {
        if (scan !== activeScan) return;
        status.title = r.path;
        status.textContent = t('term.checking', {index:i+1,total:projects.length,name:r.name});
        try {
          const item = await invoke('status', {path:r.path});
          if (item.files.length) changed.push({...r, ...item});
        } catch { failures++; }
      }
    }
    if (scan !== activeScan) return;
    // Keep the earlier catalog intact on cancel, including search and folded groups.
    if (!background) {
      const retain = !dirty && projectKey(root || '') === projectKey(directory);
      root = prefs.root = directory;
      if (!retain) {
        prefs.projectFolder = root;
        projectScope = '';
        closedProjects.delete('@outside');
        termExplorer.mode = 'folders';
        $('#search').value = '';
      }
    }
    dirtyOnly = dirty;
    if (dirty) {
      repos = changed;
      renderTree();
    } else synchronize(projects);
    if (!background && token === request) {
      focusPanel(1);
      const count = dirty ? changed.length : projects.length;
      message(failures ? t('term.unavailable',{count,failed:failures}) : t('term.found',{count}));
    }
  } finally {
    if (scan === activeScan) {
      activeScan = undefined;
      $('#scanStatus').hidden = true;
    }
  }
}
