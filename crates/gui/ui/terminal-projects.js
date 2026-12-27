'use strict';

let termDisk;
let projectScope = '', projectGroups = [], visibleProjectRows = [];
const closedProjects = new Set();
const closedMatches = new Set();
let projectQuery = '';
const projectGroupKey = group => group.path === null ? '@outside' : '/' + projectKey(group.path);
const projectArrow = icon('right',14);

// A tree snapshot is display-only. The summary acquires its own tickets
// after checking every repository in the chosen group.
const projectSnapshots = new Map();
let problemScope = [];
function updateProjectProblems() {
  const status = p => projectSnapshots.get(projectKey(p.path));
  window.projectProblems($('#repos .problemCount'),problemScope,status,false,
    items => openGroupReport({name:t('batch.problems'),items},true));
}
let treeStatusRevision = 0;
function snapshotStatus(s, cached = false) {
  const {branch,changed,conflicts,ahead,behind,upstream,upstream_gone,remote,has_remote,filters_disabled,other_branches,activity} = s;
  const checked_at = s.checked_at ?? s.cached_at ?? Math.floor(Date.now()/1000);
  return {branch,changed,conflicts,ahead,behind,upstream,upstream_gone,remote,has_remote,filters_disabled,other_branches,activity,
    checked_at,cached_at:cached ? checked_at : null};
}
function cachedCaption(s) {
  const date = new Date(s.cached_at * 1000);
  return t('term.cachedStatus') + ' ' + date.toLocaleString(document.documentElement.lang || 'en');
}
function projectCounters(r) {
  const snapshot = projectSnapshots.get(projectKey(r.path));
  const status = r.files ? r : snapshot;
  if (!status) return '';
  const failure = snapshot?.error ? '<small class="warn" ' + window.projectErrorTip(snapshot) + '>!</small>' : '';
  if (!r.files && status.changed == null) return failure;
  const count = r.files?.length ?? status.changed;
  const others = snapshot?.other_branches || [];
  const hint = others.length ? '<small title="' + esc(others.map(b=>b.name + ' (' + b.author + ')').join('\n')) + '">' + icon('branch',12) + others.length + '</small>' : '';
  const state = window.trackingState(status);
  const tracking = state && !failure ? '<small class="' + (state === 'synced' ? 'ok' : 'muted') + '" title="' +
    esc(t(`batch.${state}`)) + '" aria-label="' + esc(t(`batch.${state}`)) + '">' +
    icon(state === 'localOnly' ? 'folder' : state === 'synced' ? 'server' : 'branch',13) +
    (state === 'gone' ? '!' : state === 'noBinding' ? '?' : '') + '</small>' : '';
  if (status.cached_at != null) {
    return '<small class="warn" title="' + esc(cachedCaption(status)) + '">' +
      esc(t('term.cachedStatus')) + ' ' + count + '</small><small class="snapshotSync">' +
      syncCount(status,true) + syncCount(status,false) + '</small>' + failure + tracking + hint;
  }
  return '<small class="' + (count ? 'warn' : 'ok') + '">' + (count ? icon('file',14) + count : icon('check',15)) +
    '</small><small>' + syncCount(status,true) + syncCount(status,false) + '</small>' + failure + tracking + hint;
}
// Row order can change as the reader discovers recent edits. A folder action
// uses a numeric index, so recover it by path before restoring keyboard focus.
function refreshProjectRows() {
  const panel = $('#tree');
  const current = document.activeElement;
  const action = current?.closest?.('#tree') === panel && current.dataset.action;
  const folder = action && /^(group|scope|report|folderMenu|rootMark|starMark)-/.test(action)
    ? projectGroups[Number(action.split('-')[1])] : null;
  const top = action && current.getBoundingClientRect?.().top;
  renderTree();
  if (!action) return;
  const id = folder ? projectGroups.findIndex(g => projectGroupKey(g) === projectGroupKey(folder)) : -1;
  const next = folder ? action.split('-')[0] + '-' + id : action;
  const target = $('#tree [data-action="' + next + '"]') || $('#search');
  target.focus({preventScroll:true});
  if (typeof top === 'number' && target.id !== 'search') panel.scrollTop += target.getBoundingClientRect().top - top;
}

async function refreshTreeStatuses(list) {
  const version = ++treeStatusRevision;
  if (!list.length) return;
  const missing = await EGitDiscovery.removed(list);
  if (version !== treeStatusRevision || list !== repos) return;
  if (missing.size) {
    EGitDiscovery.forget(missing);
    for (const id of missing) projectSnapshots.delete(id);
    repos = list = list.filter(r => !missing.has(projectKey(r.path)));
    renderTree();
    if (!list.length) return;
  }
  const paths = list.map(r => r.path);
  const cached = await invoke('cached_statuses',{paths}).catch(() => []);
  if (version !== treeStatusRevision || !Array.isArray(cached)) return;
  const known = [];
  let repaint = false;
  function paintChanges() {
    if (repaint && version === treeStatusRevision) refreshProjectRows();
    repaint = false;
  }
  function display(i,status) {
    const path = paths[i];
    const prior = projectSnapshots.get(projectKey(path));
    if (!status.error && prior?.failedAction === 'fetch' && (status.cached_at || status.remote === prior.remote)) {
      status = status.cached_at ? prior : {...snapshotStatus(status,true),error:prior.error,failedAction:'fetch'};
    }
    projectSnapshots.set(projectKey(path),status);
    const counter = $('#tree [data-counters="' + i + '"]');
    const item = repos[i];
    if (item?.path !== path || item.files) return;
    if (counter) counter.innerHTML = projectCounters(item);
    if (status.cached_at != null) return;
    const activity = status.activity || item.activity || 0;
    if (item.branch === status.branch && item.activity === activity) return;
    item.branch = status.branch;
    item.activity = activity;
    // Keep the focused DOM node mounted unless sorting or filtering can change.
    if (!projectQuery && termExplorer.order === 'name') {
      const button = $('#tree [data-action="branches-' + i + '"]');
      if (button) {
        button.title = t('ops.localBranches') + ': ' + (status.branch || '');
        button.querySelector('span').textContent = status.branch || '';
      }
      const target = $('#tree [data-action="repo-' + i + '"]');
      if (target) target.title = displayPath(item) + '\n' + (status.branch || '');
    } else if (!repaint) {
      repaint = true;
      window.setTimeout?.(paintChanges,180);
    }
  }
  cached.forEach((s,i) => {
    if (!s || !paths[i] || list[i].files) return;
    display(i,snapshotStatus(s,true));
    known.push(i);
  });
  // Discovery alone must not run Git on a previously unchecked worktree.
  for (const i of known) {
    if (version !== treeStatusRevision) return;
    try {
      const fresh = await invoke('project_status',{path:paths[i]});
      if (version !== treeStatusRevision) return;
      display(i,snapshotStatus(fresh));
    } catch (error) {
      if (version !== treeStatusRevision) return;
      display(i,{...projectSnapshots.get(projectKey(paths[i])),error:String(error)});
    }
  }
  paintChanges();
  updateProjectProblems();
}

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
  const matches = r => tokens.every(token => (displayPath(r) + ' ' + r.branch + ' ' + (r.provider || '')).toLowerCase().includes(token));
  for (const kind of ['roots','stars']) projectMarks.set(kind,new Set(termExplorer[kind].map(projectKey)));
  const included = repos.filter(r => inExplorer(r.path));
  if (root && window.__TAURI__ && window.folderBrowser && termDisk?.root!==root) {
    const browser = window.folderBrowser(root,path=>{
      if(termDisk!==browser)return;
      if(path) {
        termExplorer.mode='folders';
        projectScope='/'+projectKey(path);
        prefs.projectFolder=path;
        $('#search').value='';
      }
      refreshProjectRows();
    },found=>termDisk===browser && !dirtyOnly && window.mergeDiscovered(repos,found));
    termDisk=browser;
    browser.read(root,true);
    if(projectScope)browser.read(prefs.projectFolder,true);
  }
  const browse = termDisk?.root===root && termDisk && !dirtyOnly && termExplorer.mode==='folders' && !query;
  const tree = projectTree(root || '', included,browse ? termDisk.paths() : [],[...termExplorer.roots,...(projectScope && prefs.projectFolder ? [prefs.projectFolder] : [])]);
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
  explorerTools();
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
  function repoRow(r,lines,parent,full,toggle='',groupAction,expanded) {
    const i = indices.get(r);
    const actionId = 'repo-' + i;
    visibleProjectRows.push({action:actionId, parent, repo:r, groupAction, expanded});
    const name = full ? displayPath(r) : r.name;
    const current = projectKey(r.path) === projectKey(repo.path);
    const title = esc(displayPath(r));
    const excluded=window.catalogExclusions?.hidden(r.path);
    html.push('<div class="projectRow" data-repo="' + i + '">' + projectLines(lines) + toggle +
      (excluded ? icon('minus',14) : '') +
      '<button type="button" data-action="' + actionId + '" class="row' + (current ? ' selected' : '') +
      '" title="' + title + '&#10;' + esc(r.branch || '') + '">' + icon(window.repoGlyph(r.provider),14) + '<span dir="ltr">' + esc(name) + '</span>' +
      '<small class="projectCounters" data-counters="' + i + '">' + projectCounters(r) + '</small></button>' + projectDate(r) +
      '<button class="repoBranch" data-action="branches-' + i + '" title="' + esc(t('ops.localBranches')) + ': ' +
      esc(r.branch || '') + '">' + icon('branch',14) + '<span dir="ltr">' + esc(r.branch || '') + '</span></button>' +
      termProjectMarks(r.path,i,false) + '</div>');
  }
  function groupRows(group, lines, parent) {
    const own = r => !feed && group.path !== null && projectKey(r.path) === projectKey(group.path);
    const items = group.items.filter(matches);
    if (!items.length && !scope && !(browse && group.path)) return;
    const index = projectGroups.push({...group, items}) - 1;
    const key = projectGroupKey(group);
    const lazy=browse && group.path && !group.children.length && !items.length && !termDisk.loaded(group.path);
    const expanded = !lazy && !(query ? closedMatches : closedProjects).has(key);
    const action = 'group-' + index;
    const title = escapeText(group.path ?? group.name);
    const label = escapeText(group.name);
    const toggle=`<button type="button" class="groupToggle" data-action="${action}" aria-expanded="${expanded}" aria-label="${title}">${projectArrow}</button>`;
    const checkout=items.find(own);
    if(checkout) {
      const nested=items.length>1;
      repoRow(checkout,lines,parent,false,nested?toggle:'',action,nested?expanded:undefined);
      if(!nested)return;
    } else {
      visibleProjectRows.push({action, parent, expanded});
      html.push(`<div class="group" style="--level:0">${projectLines(lines)}
      ${toggle}
      ${termFolderMark(group.path,index)}
      <button type="button" class="groupName" data-action="scope-${index}" aria-pressed="${scope === group}" title="${title}&#10;${escapeText(t(scope === group ? 'term.allGroups' : 'term.onlyGroup'))}">
        <span dir="auto">${label}</span><small>${items.length}</small>
      </button>
      ${termProjectMarks(group.path,index,true)}
      ${termDisk && group.path ? explorerButton('folderMenu-'+index,'more','explorer.actions') : ''}
      <button type="button" class="groupReport" data-action="report-${index}" title="${escapeText(t('term.groupReport'))} (U)" aria-label="${escapeText(t('term.groupReport'))}: ${title}"${items.length ? '' : ' disabled'}>
        ${icon('graph',15)}
      </button></div>`);
    }
    if (!expanded) return;
    const children = feed ? [] : group.children.filter(child => browse || child.items.some(matches));
    const nested = new Set(children.flatMap(child => child.items));
    const direct = items.filter(r => r!==checkout && !nested.has(r)).sort(compare);
    direct.forEach((r,j) => repoRow(r,[...lines,!children.length && j === direct.length - 1],action,group === recent || feed));
    children.forEach((child,j) => groupRows(child,[...lines,j === children.length - 1],action));
  }
  if (scope) {
    html.push(button('allGroups',icon('back',15) + escapeText(t('term.allGroups')), 'allGroups'));
    groupRows(scope, []);
  } else {
    groupRows(tree, []);
    groupRows(recent, []);
  }
  const total = scope ? scope.items : [...tree.items,...tree.outside];
  problemScope = total.filter(matches);
  const count = problemScope.length;
  $('#count').textContent = count + ' / ' + total.length;
  updateProjectProblems();
  if (!count) html.push('<p class="empty">' + t(!total.length && termExplorer.mode !== 'folders' ? 'term.noMarks' : 'term.noProjects') + '</p>');
  $('#tree').innerHTML = html.join('');
  $('#tree').oncontextmenu=event=>{
    const row=event.target.closest('[data-repo]');
    if(row){
      event.preventDefault();
      return terminalRepoMenu(row,event);
    }
    const button=event.target.closest('.group')?.querySelector('[data-action^="folderMenu-"]');
    if(!button)return;
    event.preventDefault();
    button.click();
  };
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
    if (closed.has(key) || (termDisk && group.path && !group.items.length && !termDisk.loaded(group.path))) closed.delete(key);
    else closed.add(key);
  } else {
    projectScope = key === projectScope ? '' : key;
    prefs.projectFolder = projectScope ? group.path ?? '@outside' : root;
    closed.delete(key);
    $('#tree').scrollTop = 0;
  }
  if (group && group.path !== null && !projectQuery) {
    if(!closed.has(key))termDisk?.read(group.path);
    termMark('closed',group.path,closed.has(key));
    saveTerminalExplorer();
  }
  mark(1);
  renderTree();
  focusProjectRow(op === 'group' ? 'group-' + index : 'group-0');
}

function navigateProjects(key, action) {
  const target = action.replace(/^(scope|report|folderMenu|rootMark|starMark)-/, 'group-').replace(/^(branches|starRepo)-/,'repo-');
  const i = visibleProjectRows.findIndex(row => row.action===target || row.groupAction===target);
  const row = visibleProjectRows[i];
  if (!row) return;
  if (key === 'ArrowLeft') {
    if (row.expanded) return trigger(row.groupAction || row.action);
    if (row.parent) return focusProjectRow(row.parent);
    if (projectScope) return trigger('allGroups');
    return;
  }
  if (key === 'ArrowRight') {
    if (row.expanded===false) return trigger(row.groupAction || row.action);
    if (row.expanded==null) return trigger(row.action);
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
      termDisk=undefined;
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
      ++treeStatusRevision;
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
