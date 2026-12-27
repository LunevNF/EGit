'use strict';

const workspace = {
  generation: 0, selected: prefs.projectFolder || '', task: null,
  report: null, view: null, indexState: 'ready',
};

// Keep the project switcher local to the selected workspace. Ctrl+K stays global.
function currentProject() {
  const key = window.projectKey;
  const id = key(state.path);
  let roots;
  try { roots = JSON.parse(prefs.projectExplorer)?.roots; } catch { /* No markers yet. */ }
  const marked = Array.isArray(roots) && roots.filter(path => {
    if (typeof path !== 'string' || !path) return false;
    const root = key(path);
    return id === root || id.startsWith(root + '/');
  }).sort((a,b) => key(b).length - key(a).length)[0];
  if (marked && key(marked) === key(state.root)) {
    const tree = window.projectTree(state.root,projects);
    if (tree.items.some(p => key(p.path) === id)) return tree;
  }
  return window.currentProjectGroup(state.root, projects, state.path, marked || workspace.selected);
}

function showScanProgress() {
  const box = $('#scanProgress');
  if (state.view !== 'catalog' || !box) return;
  const report = workspace.report;
  const busy = Boolean(workspace.task);
  const parts = [];
  if (busy) parts.push(t('ui.findingProjects'));
  if (report?.cancelled) parts.push(t('catalog.stopped'));
  if (report) parts.push(t('catalog.visited') + ': ' + report.visited.toLocaleString(uiLanguage()));
  if (report?.skipped) parts.push(t('catalog.skipped') + ': ' + report.skipped);
  if (report?.checking) parts.push(report.checking);
  box.querySelector('[role=status]').textContent = parts.join(', ');
  box.hidden = !busy && !report?.cancelled && !report?.skipped;
  $('#scanButton').title = [t('ui.findNested'),...parts].join('\n');
  box.querySelector('button').hidden = !busy;
  $('#scanButton').disabled = busy && $('#root').value.trim() === state.root;
}

function drawCatalog(restored = false) {
  if (state.view !== 'catalog' || !$('#catalogMount')) return;
  const items = projects;
  workspace.view.update({items, restored, indexState:workspace.indexState, cancelled: workspace.report?.cancelled, busy: Boolean(workspace.task), scanned: Boolean(workspace.report)});
  showScanProgress();
}

function catalog() {
  $('#top').replaceChildren();
  main.classList.add('catalogPage');
  const root = `
    <input id="root" dir="auto" aria-label="${t('ui.projectsFolder')}" value="${esc(state.root)}">
    ${btn('choose', t('ui.browse'), 'folder')}${btn('open', t('ui.open'), '', 'outline')}
    <button id="scanButton" class="outline" data-do="scan">${icon('search')}${t('ui.findNested')}</button>${window.catalogExclusions?.button() || ''}`;
  const actions =
    (state.path ? btn('history', t('ui.backToGraph'), 'clock') : '') +
    btn('clone', t('ui.clone'), 'pull') +
    btn('init', t('ui.initGit'), 'plus', 'primary');
  main.innerHTML = window.catalogToolbar(root,actions) +
    `<div class="catalogProgress" id="scanProgress" hidden><span role="status"></span>
    <button class="outline">${t('ui.cancel')}</button></div><div id="catalogMount"></div>`;
  $('#root').onkeydown = e => { if (e.key === 'Enter') dispatch('scan'); };
  $('#root').oninput = showScanProgress;
  $('#scanProgress button').onclick = () => workspace.task?.cancel().catch(failure);
  workspace.view = window.mountCatalog($('#catalogMount'), {
    root:state.root, items:projects, selected:workspace.selected, query:lastQuery,
    dirtyOnly:workspace.dirtyOnly, busy:Boolean(workspace.task), scanned:Boolean(workspace.report), indexState:workspace.indexState,
    readCached: paths => invoke('cached_statuses', {paths}),
    removed: window.EGitDiscovery.removed,
    onRemoved(keys) {
      window.EGitDiscovery.forget(keys);
      projects = projects.filter(p => !keys.has(window.projectKey(p.path)));
      drawCatalog();
    },
    readStatus: p => invoke('project_status', {path:p.path}),
    syncProject: (p,action,syncId) => invoke('project_sync', {path:p.path,action,syncId}),
    fetchProject: (p,s) => invoke('project_fetch', {path:p.path,remote:s.remote,fetchId:s.fetch_id}),
    leftScroll:workspace.leftScroll, active:state.path,
    onSynced(project,updated) {
      project.branch = updated.branch;
      if (updated.activity) project.activity = updated.activity;
      if (!state.path || window.projectKey(project.path) !== window.projectKey(state.path)) return;
      const {ahead,behind,upstream,upstream_gone} = updated;
      Object.assign(state.status,{ahead,behind,upstream,upstream_gone});
      state.commits = state.paths = null;
      state.reloadAfterSync = true;
    },
    onSelect(path) { workspace.selected = prefs.projectFolder = path; workspace.scroll = 0; },
    onQuery(text) { lastQuery = text; },
    onScroll(top) {
      if (this.root === state.root) workspace.leftScroll = top;
      else workspace.scroll = 0;
    },
    onOpen(project,view,resume) { if (!pending) openRepo(project.path,false,{view,resume}).catch(failure); },
  });
  showScanProgress();
  $('.catalogRows').scrollTop = workspace.scroll || 0;
}

// Keep the previous index visible until the live scan finishes. Results remain
// navigable while the scanner walks the rest of the selected directory.
async function scan(input, dirty = false, force = false) {
  const root = input.trim();
  if (!root) return;
  if (!force && workspace.task && state.root === root) return;
  workspace.dirtyOnly=dirty;
  const previous = workspace.task;
  const generation = ++workspace.generation;
  workspace.indexState = 'unavailable';
  if (previous) previous.cancel().catch(() => {});
  const changedRoot = window.projectKey(root) !== window.projectKey(state.root);
  if (changedRoot || dirty) {
    projects = [];
    workspace.selected = prefs.projectFolder = root;
    workspace.leftScroll = null;
    workspace.scroll = 0;
    lastQuery = '';
  }
  state.root = prefs.root = root;
  workspace.report = null;
  let cancelled = false;
  const live = [];
  const task = window.EGitDiscovery.start(root, report => {
    if (generation !== workspace.generation || cancelled) return;
    workspace.report = report;
    if (!dirty && report.projects.length) {
      live.push(...report.projects);
      projects = uniqueProjects([...projects, ...report.projects]);
      drawCatalog();
    } else showScanProgress();
  });
  workspace.task = {cancel() { cancelled = true; return task.cancel(); }};
  const current = () => generation === workspace.generation;
  render('catalog').catch(failure);
  let searching = true;
  if (!dirty) invoke('cached',{root}).then(cached => {
    if (!current() || !searching || cancelled || !cached.length) return;
    projects = uniqueProjects([...cached, ...live]);
    drawCatalog();
  }).catch(() => {});
  try {
    const report = await task.result;
    if (!current()) return;
    searching = false;
    workspace.report = report;
    if (report.cancelled || cancelled) return;
    workspace.indexState = 'ready';
    if (!dirty) {
      const found = new Set(report.projects.map(p => window.projectKey(p.path)));
      const missing = await window.EGitDiscovery.removed(recentProjects().filter(p => !found.has(window.projectKey(p.path))));
      if (!current() || cancelled) return;
      window.EGitDiscovery.forget(missing);
      projects = uniqueProjects(report.projects).filter(p => !missing.has(window.projectKey(p.path)));
      if (state.path && state.status) {
        const active = projects.find(p => window.projectKey(p.path) === window.projectKey(state.path));
        if (active && state.view !== 'catalog') active.branch = state.branch;
      }
      return;
    }
    let failed = 0;
    for (const [i, project] of report.projects.entries()) {
      if (!current() || cancelled) return;
      report.checking = t('term.checking',{index:i+1,total:report.projects.length,name:project.name});
      showScanProgress();
      try {
        const status = await invoke('status', {path:project.path});
        if (!current() || cancelled) return;
        if (status.files.length) {
          projects.push({...project,branch:status.branch});
          drawCatalog();
        }
      } catch { failed++; }
    }
    if (failed) message(t('ui.unavailableProjects') + ' ' + failed);
  } catch (error) {
    if (current() && !cancelled) {
      if (state.view === 'catalog' && !box.open) failure(error);
      else message(String(error));
    }
  } finally {
    searching = false;
    if (current()) {
      if (workspace.report) {
        workspace.report.checking = '';
        workspace.report.cancelled ||= cancelled;
      }
      workspace.task = null;
      drawCatalog();
    }
  }
}
