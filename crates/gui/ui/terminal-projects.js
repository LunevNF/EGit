'use strict';

let projectScope = '', projectGroups = [], visibleProjectRows = [];
const closedProjects = new Set();
const closedMatches = new Set();
let projectQuery = '';
const projectGroupKey = group => group.path === null ? '@outside' : '/' + projectKey(group.path);
const projectIcon = path => '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="' + path + '"/></svg>';
const projectArrow = projectIcon('M6 3l5 5-5 5');
const projectFolder = projectIcon('M1 4h5l2 2h7v7H1z');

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
  $('#search').value = '';
  renderTree();
}

function renderTree() {
  const query = $('#search').value.toLowerCase().replaceAll('\\', '/').trim();
  if (query !== projectQuery) closedMatches.clear();
  projectQuery = query;
  const tokens = query.split(/\s+/);
  const matches = r => tokens.every(token => (displayPath(r) + ' ' + r.branch).toLowerCase().includes(token));
  const tree = projectTree(root || '', repos);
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
  function groupRows(group, depth, parent) {
    const items = group.items.filter(matches);
    if (!items.length && !scope) return;
    const index = projectGroups.push({...group, items}) - 1;
    const key = projectGroupKey(group);
    const expanded = !(query ? closedMatches : closedProjects).has(key);
    const action = 'group-' + index;
    const title = escapeText(group.path ?? group.name);
    const label = escapeText(group.name);
    visibleProjectRows.push({action, parent, expanded});
    html.push(`<div class="group" style="--level:${depth}">
      <button type="button" class="groupToggle" data-action="${action}" aria-expanded="${expanded}" aria-label="${title}">${projectArrow}</button>
      <button type="button" class="groupName" data-action="scope-${index}" aria-pressed="${scope === group}" title="${title}&#10;${escapeText(t(scope === group ? 'term.allGroups' : 'term.onlyGroup'))}">
        ${projectFolder}<span dir="auto">${label}</span><small>${items.length}</small>
      </button>
      <button type="button" class="groupReport" data-action="report-${index}" title="${escapeText(t('term.groupReport'))} (U)" aria-label="${escapeText(t('term.groupReport'))}: ${title}"${items.length ? '' : ' disabled'}>
        ${projectIcon('M2 14h12M4 11V8M8 11V3M12 11V6')}
      </button></div>`);
    if (!expanded) return;
    const nested = new Set(group.children.flatMap(child => child.items));
    for (const r of items) {
      if (nested.has(r)) continue;
      const actionId = 'repo-' + indices.get(r);
      visibleProjectRows.push({action:actionId, parent:action, repo:r});
      const name = group === recent ? displayPath(r) : r.name;
      const current = projectKey(r.path) === projectKey(repo.path);
      html.push(`<button type="button" data-action="${actionId}" class="row${current ? ' selected' : ''}" style="--level:${depth + 1}" title="${escapeText(displayPath(r))}&#10;${escapeText(r.branch || '')}">
        <b aria-hidden="true">${current ? '▶' : '└'}</b><span dir="ltr">${escapeText(name)}</span><small class="${r.files?.length ? 'warn' : 'ok'}">${r.files?.length ? '± ' + r.files.length : r.files ? '✓' : ''}</small><small>${syncCount(r,true)}${syncCount(r,false)}</small></button>`);
    }
    for (const child of group.children) if (child.items.some(matches)) groupRows(child, depth + 1, action);
  }
  if (scope) {
    html.push(button('allGroups',projectIcon('M8 3L3 8l5 5M3 8h11') + escapeText(t('term.allGroups')), 'allGroups'));
    groupRows(scope, 0);
  } else {
    groupRows(tree, 0);
    groupRows(recent, 0);
  }
  const total = scope ? scope.items : repos;
  const count = total.filter(matches).length;
  $('#count').textContent = count + ' / ' + total.length;
  if (!count) html.push('<p class="empty">' + t('term.noProjects') + '</p>');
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
  mark(1);
  renderTree();
  focusProjectRow(op === 'group' ? 'group-' + index : 'group-0');
}

function navigateProjects(key, action) {
  const i = visibleProjectRows.findIndex(row => row.action === action.replace(/^(scope|report)-/, 'group-'));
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
        closedProjects.clear();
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
