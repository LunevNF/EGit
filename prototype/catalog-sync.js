'use strict';

// Bound disk and network work separately. Stopping a queue leaves in-flight
// Git processes to finish. Each operation gets an immutable scope snapshot.
window.runProjectQueue = async (rows, limit, job, work) => {
  let index = 0;
  async function worker() {
    while (!job.stopped && index < rows.length) {
      const row = rows[index++];
      await work(row);
    }
  }
  await Promise.all(Array.from({length:Math.min(rows.length,limit)}, worker));
};

window.catalogSync = (container, model, redraw) => {
  const toolbar = container.querySelector('.catalogSync');
  const data = new Map();
  const key = window.projectKey;
  const get = p => data.get(key(p.path));
  let scope, job, filter = '', lastScope, timer;
  const tracked = s => s?.upstream && !s.upstream_gone;
  const counter = (s, field) => field === 'changed' ? s?.changed : tracked(s) ? s[field] : 0;
  const arrows = {
    behind:'M8 2v12m-5-5 5 5 5-5',
    ahead:'M8 14V2M3 7l5-5 5 5',
  };
  const symbol = field => field === 'changed' ? icon('file',14) :
    `<svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${arrows[field]}"/></svg>`;
  const label = field => t(`batch.${field}`);
  const fields = ['changed','behind','ahead'];
  function row(p) {
    const s = get(p);
    if (!s || s.error) return `<span class="repoFacts placeholder" title="${esc(s?.error || '')}">${label(s ? 'error' : job ? 'pending' : 'unknown')}</span>`;
    const files = s.conflicts ? label('conflicts') + ': ' + s.conflicts :
      s.changed ? label('files') + ': ' + s.changed : label('clean');
    const remote = tracked(s) ? ['behind','ahead'].map(field =>
      `<span class="${field}" title="${esc(label(field)+' ('+s.upstream+')')}" aria-label="${label(field)}: ${s[field]}" data-zero="${!s[field]}">${symbol(field)}${s[field]}</span>`).join('')
      : `<span class="noTracking" title="${label(s.upstream_gone ? 'gone' : 'untracked')}">${label(s.upstream_gone ? 'gone' : 'untracked')}</span>`;
    return `<span class="repoFacts">
      <span class="${s.conflicts ? 'conflict' : s.changed ? 'changed' : 'repoClean'}" title="${esc(files + (s.filters_disabled ? ' ('+label('filters')+')' : ''))}">
        ${icon(s.changed ? 'file' : 'check',14)}${s.changed || label('clean')}${s.conflicts || s.filters_disabled ? ' !' : ''}
      </span>${remote}</span>`;
  }

  const actionName = action => t({fetch:'ui.fetch',pull:'ui.pull',push:'ui.push'}[action]);
  const actions = ['fetch','pull','push'];
  let visibleRows = [], searchRows = [];
  const selected = new Set();
  const checked = p => selected.has(key(p.path));
  toolbar.innerHTML = `<div class="scopeStats"></div>
    <div class="scopeCommands">
      <button data-command="refresh" title="${label('local')}" class="outline">${icon('sync',15)}${label('refresh')}</button>
      <button data-command="stop" class="outline" hidden>${label('stop')}</button>
    </div>
    <div class="scopeSelection">
      <label><input type="checkbox" title="${label('visible')}" aria-label="${label('visible')}"><span></span></label>
      <div class="scopeCommands">${actions.map(action =>
        `<button data-command="${action}" class="outline">${icon(action === 'fetch' ? 'sync' : action === 'push' ? 'up' : 'pull',15)}${actionName(action)}</button>`).join('')}</div>
    </div><small role="status"></small>`;
  const button = name => toolbar.querySelector('[data-command="' + name + '"]');
  const all = toolbar.querySelector('.scopeSelection input');
  function selection() {
    all.disabled = !visibleRows.length || !!job || !!model.busy;
    all.checked = selected.size > 0 && selected.size === visibleRows.length;
    all.indeterminate = selected.size > 0 && !all.checked;
    toolbar.querySelector('.scopeSelection span').textContent = label('selected') + ': ' + selected.size + '/' + visibleRows.length;
    for (const action of actions) button(action).disabled = all.disabled || !selected.size;
  }
  function toggle(p,value) {
    if (value) selected.add(key(p.path));
    else selected.delete(key(p.path));
    selection();
  }
  function visible(rows) {
    visibleRows = rows;
    const paths = new Set(rows.map(p=>key(p.path)));
    for (const path of selected) if (!paths.has(path)) selected.delete(path);
    selection();
  }
  all.onchange = () => {
    selected.clear();
    if (all.checked) for (const p of visibleRows) selected.add(key(p.path));
    redraw();
  };
  function paint(current, matches = current.items) {
    searchRows = matches;
    scope = current;
    if (lastScope !== current.path) {
      filter = '';
      selected.clear();
      lastScope = current.path;
    }
    const statuses = searchRows.map(get);
    const ready = statuses.filter(s => s && !s.error);
    const failures = statuses.length - ready.length - statuses.filter(s => !s).length;
    const unknown = statuses.length - ready.length - failures;
    const counts = fields.map(field => {
      const count = ready.filter(s => counter(s,field) > 0).length;
      return `<button data-filter="${field}" aria-pressed="${field === filter}" class="${field}" title="${label(field)}">
        ${symbol(field)}<span>${label(field)}</span><b>${ready.length ? count : '?'}</b></button>`;
    });
    toolbar.querySelector('.scopeStats').innerHTML = `<button data-filter="" aria-pressed="${!filter}">${label('all')} <b>${statuses.length}</b></button>` + counts.join('');
    const loading = !!job;
    button('stop').hidden = !loading;
    button('refresh').disabled = loading || !statuses.length || model.busy;
    selection();
    const info = loading ? [label('pending') + ': ' + job.finished + '/' + job.total] :
      unknown ? [label('unknown') + ': ' + unknown] : [];
    if (failures) info.push(label('error') + ': ' + failures);
    if (ready.some(s => s.filters_disabled)) info.push(label('filters'));
    toolbar.querySelector('small').hidden = !info.length;
    toolbar.querySelector('small').textContent = info.join('  ');
    toolbar.hidden = !current.items.length;
  }
  async function refresh(action) {
    if (job || !scope.items.length || model.busy) return;
    const batch = {path:scope.path === '@outside' ? scope.name : scope.path, scopePath:scope.path, items:action ? visibleRows.filter(checked) : scope.items.slice()};
    if (!batch.items.length) return;
    const token = job = {finished:0,total:batch.items.length};
    paint(scope,searchRows);
    await window.runProjectQueue(batch.items, 4, token, async p => {
      if (!container.isConnected) { token.stopped = true; return; }
      let status;
      try { status = await model.readStatus(p); }
      catch (error) { status = {error:String(error)}; }
      if (token !== job || !container.isConnected) return;
      data.set(key(p.path), status);
      token.finished++;
      timer ??= setTimeout(() => { timer = undefined; if (container.isConnected) redraw(); }, 100);
    });
    if (token !== job || !container.isConnected) return;
    clearTimeout(timer);
    timer = undefined;
    job = null;
    redraw();
    if (action && !token.stopped && scope.path === batch.scopePath) {
      batch.items = batch.items.filter(checked);
      if (batch.items.length) confirmAction(batch,action);
    }
  }
  function stop() {
    if (job) job.stopped = true;
    job = null;
    clearTimeout(timer);
    timer = undefined;
  }
  function select() {
    stop();
    filter = '';
    if (scope?.path !== '@outside' && !model.busy) refresh();
    else paint(scope,searchRows);
  }
  function confirmAction(batch,action) {
    const title = actionName(action);
    const id = action + '_id';
    const fetch = action === 'fetch';
    const eligible = s => s?.remote && s[id];
    function reason(s) {
      if (s?.error) return s.error;
      if (eligible(s)) return '';
      if (!s?.remote) return label('skip');
      if (!tracked(s)) return label(s.upstream_gone ? 'gone' : 'untracked');
      if (s.conflicts) return label('conflicts');
      if (action === 'pull' && s.changed) return label('changed');
      if (action === 'push' && s.behind) return label('behind');
      if (action === 'pull' && s.ahead) return label('ahead');
      if (action === 'pull' && !s.behind) return label('noPull');
      if (action === 'push' && !s.ahead) return label('noPush');
      return label('unavailable');
    }
    function details(s) {
      if (!s?.branch) return '';
      const dest = fetch ? s.remote : s.upstream;
      const count = action === 'push' ? s.ahead : s.behind;
      return `<small>${t('ui.branchName')}: <bdi>${esc(s.branch)}</bdi></small>` +
        (dest ? `<small>${t('ui.server')}: <bdi>${esc(dest)}</bdi></small>` : '') +
        (!fetch && eligible(s) ? `<small>${label(action === 'push' ? 'ahead' : 'behind')}: ${count}</small>` : '');
    }
    const dialog = document.createElement('dialog');
    dialog.className = 'batchDialog';
    dialog.setAttribute('aria-label', title);
    const entries = batch.items.map(project => ({project, status:get(project)}));
    const targets = entries.filter(e => eligible(e.status));
    dialog.innerHTML = `<div class="block">
      <h2>${title} (${targets.length}/${entries.length})</h2>
      <bdi>${esc(batch.path)}</bdi>
      <p>${label(fetch ? 'confirm' : action+'Confirm')}</p>
      <div class="batchList">${entries.map(({project:p,status:s}) => `<div>
        <span><bdi>${esc(p.name)}</bdi> ${details(s)}<small dir="auto">${esc(p.path)}</small></span>
        <output>${eligible(s) ? '' : esc(t('catalog.skipped') + ': ' + reason(s))}</output>
      </div>`).join('')}</div>
      <div class="row"><span role="status"></span><div class="spacer"></div>
        <button class="outline" autofocus>${label('cancel')}</button>
        <button class="primary" ${targets.length ? '' : 'disabled'}>${title}</button></div></div>`;
    const cancel = dialog.querySelector('button'), run = dialog.querySelector('.primary');
    const info = dialog.querySelector('[role=status]');
    const outputs = dialog.querySelectorAll('output');
    entries.forEach((entry,i) => { entry.output = outputs[i]; });
    let active = null;
    dialog.onkeydown = e => e.stopPropagation();
    dialog.oncancel = e => {
      if (active) { e.preventDefault(); cancel.click(); }
    };
    dialog.onclose = () => dialog.remove();
    cancel.onclick = () => {
      if (!active) return dialog.close();
      active.stopped = true;
      cancel.disabled = true;
    };
    run.onclick = async () => {
      run.hidden = true;
      cancel.textContent = label('stop');
      const queue = active = {};
      let done = 0, failed = 0;
      const progress = () => { info.textContent = done + '/' + targets.length + (failed ? ', ' + label('error') + ': ' + failed : ''); };
      progress();
      await window.runProjectQueue(targets, fetch ? 2 : 1, queue, async ({project, status, output}) => {
        output.textContent = title;
        try {
          const updated = fetch ? await model.fetchProject(project,status) :
            await model.syncProject(project,action,status[id]);
          data.set(key(project.path), updated);
          model.onSynced?.(project,updated);
          output.textContent = label(fetch ? 'ok' : 'done');
          output.className = 'success';
        } catch (error) {
          failed++;
          output.textContent = label('error') + ': ' + String(error);
          output.className = 'error';
        }
        done++;
        progress();
      });
      if (queue.stopped) for (const {output} of targets) if (!output.textContent) output.textContent = label('stopped');
      active = null;
      cancel.disabled = false;
      cancel.textContent = label('close');
      cancel.focus();
      if (container.isConnected) redraw();
    };
    document.body.append(dialog);
    dialog.showModal();
  }
  toolbar.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.filter !== undefined) {
      filter = b.dataset.filter === filter ? '' : b.dataset.filter;
      redraw();
      toolbar.querySelector('[data-filter="' + filter + '"]')?.focus({preventScroll:true});
    } else if (b.dataset.command === 'stop') { stop(); redraw(); }
    else refresh(actions.includes(b.dataset.command) ? b.dataset.command : undefined);
  };
  return {
    paint, row, select, stop, refresh, visible, checked, toggle,
    auto() {
      if (!scope?.items.length || scope.path === '@outside' || model.busy) return;
      // Do not launch hundreds of Git processes on an unfiltered discovery root.
      if (scope.path !== model.root || scope.items.length <= 20 || model.autoStatus) refresh();
    },
    branch: p => get(p)?.branch || p.branch,
    match: p => !filter || counter(get(p),filter) > 0,
  };
};
