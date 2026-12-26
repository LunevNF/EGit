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
  const cached = s => Number.isSafeInteger(s?.cached_at) && s.cached_at > 0 && s.cached_at <= 8640000000000;
  const dates = new Intl.DateTimeFormat(typeof uiLanguage === 'function' ? uiLanguage() : undefined,
    {dateStyle:'short',timeStyle:'short'});
  let scope, job, filter = '', lastScope, timer;
  const tracked = s => s?.upstream && !s.upstream_gone;
  const counter = (s, field) => field === 'other' ? s?.other_branches?.length || 0 : field === 'changed' ? s?.changed : tracked(s) ? s[field] : 0;
  const symbol = field => icon(field === 'other' ? 'branch' : field === 'changed' ? 'file' : field,14);
  const label = field => t(`batch.${field}`);
  const fields = ['changed','behind','ahead','other'];
  function row(p) {
    const s = get(p);
    if (!s || (s.error && !cached(s))) {
      const scheduled = job && (!job.targets || job.targets.has(key(p.path)));
      return `<span class="repoFacts placeholder" title="${esc(s?.error || '')}">${label(s ? 'error' : scheduled ? 'pending' : 'unknown')}</span>`;
    }
    const saved = cached(s);
    const hint = saved ? label('cached') + ': ' + dates.format(s.cached_at*1000) : '';
    const files = s.conflicts ? label('conflicts') + ': ' + s.conflicts :
      s.changed ? label('files') + ': ' + s.changed : label('clean');
    const remote = tracked(s) ? ['behind','ahead'].map(field =>
      `<span class="${field}" title="${esc(label(field)+' ('+s.upstream+')')}" aria-label="${label(field)}: ${s[field]}" data-zero="${!s[field]}">${symbol(field)}${s[field]}</span>`).join('')
      : `<span class="noTracking" title="${label(s.upstream_gone ? 'gone' : 'untracked')}">${label(s.upstream_gone ? 'gone' : 'untracked')}</span>`;
    const info = [hint,s.error && (label('error') + ': ' + s.error),files,s.filters_disabled && label('filters')].filter(Boolean).join(', ');
    return `<span class="repoFacts${saved ? ' cached' : ''}">
      <span class="${s.conflicts ? 'conflict' : s.changed ? 'changed' : 'repoClean'}" title="${esc(info)}" aria-label="${esc(info)}">
        ${icon(saved ? 'clock' : s.changed ? 'file' : 'check',14)}${s.changed || label('clean')}${s.conflicts || s.filters_disabled || s.error ? ' !' : ''}
      </span>${remote}</span>`;
  }

  const actionName = action => t({fetch:'ui.fetch',pull:'ui.pull',push:'ui.push'}[action]);
  const actions = ['fetch','pull','push'];
  let visibleRows = [], searchRows = [];
  const selected = new Set();
  const checked = p => selected.has(key(p.path));
  toolbar.innerHTML = `<div class="scopeStats"></div><small role="status"></small>
    <div class="scopeCommands">
      <button data-command="refresh" title="${label('local')}" class="outline">${icon('sync',15)}${label('refresh')}</button>
      <button data-command="stop" class="outline" hidden>${label('stop')}</button>
    </div>
    <div class="scopeSelection">
      <label><input type="checkbox" title="${label('visible')}" aria-label="${label('visible')}"><span></span></label>
      <div class="scopeCommands">${actions.map(action =>
        `<button data-command="${action}" class="outline">${icon(action === 'fetch' ? 'fetch' : action === 'push' ? 'up' : 'pull',15)}${actionName(action)}</button>`).join('')}</div>
    </div>`;
  const button = name => toolbar.querySelector('[data-command="' + name + '"]');
  const all = toolbar.querySelector('.scopeSelection input');
  function selection() {
    all.disabled = !visibleRows.length || !!job?.action || !!model.busy;
    all.checked = selected.size > 0 && selected.size === visibleRows.length;
    all.indeterminate = selected.size > 0 && !all.checked;
    toolbar.querySelector('.scopeSelection span').textContent = label('selected') + ': ' + selected.size + '/' + visibleRows.length;
    for (const action of actions) button(action).disabled = all.disabled || (action !== 'fetch' && !selected.size);
    button('fetch').setAttribute?.('data-target-count',String(selected.size || visibleRows.length));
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
    const ready = statuses.filter(s => s && (!s.error || cached(s)));
    const failures = statuses.filter(s => s?.error).length;
    const unknown = statuses.filter(s => !s).length;
    const counts = fields.map(field => {
      const count = ready.filter(s => counter(s,field) > 0).length;
      return `<button data-filter="${field}" aria-pressed="${field === filter}" class="${field}" title="${label(field)}">
        ${symbol(field)}<span>${label(field)}</span><b>${ready.length ? count : '?'}</b></button>`;
    });
    toolbar.querySelector('.scopeStats').innerHTML = `<button data-filter="" aria-pressed="${!filter}">${label('all')} <b>${statuses.length}</b></button>` + counts.join('');
    const loading = !!job;
    button('stop').hidden = !loading;
    for (const name of ['refresh',...actions])
      button(name).setAttribute?.('aria-busy',String(loading && (job.action || 'refresh') === name));
    button('refresh').disabled = loading || !statuses.length || model.busy;
    selection();
    const info = loading ? [label('pending') + ': ' + job.finished + '/' + job.total] :
      unknown ? [label('unknown') + ': ' + unknown] : [];
    const saved = ready.filter(cached).length;
    if (saved) info.push(label('cached') + ': ' + saved);
    if (failures) info.push(label('error') + ': ' + failures);
    if (ready.some(s => s.filters_disabled)) info.push(label('filters'));
    const notice = toolbar.querySelector('small');
    notice.hidden = !info.length;
    notice.textContent = info.join('  ');
    notice.setAttribute?.('data-tip', [...info, ...(!loading && unknown ? [label('unknownHint')] : [])].join('\n'));
    toolbar.hidden = !current.items.length;
  }
  // Cached values are display-only. Never restore operation tickets, or let a
  // slow cache response replace a live result (including a failed live check).
  async function restore(items, token) {
    if (!model.readCached) return;
    for (let i=0; i<items.length; i+=128) {
      if (token !== job || !container.isConnected) return;
      const paths = items.slice(i,i+128).map(p=>p.path);
      let values;
      try { values = await model.readCached(paths); }
      catch { continue; }
      if (token !== job || !container.isConnected) return;
      if (!Array.isArray(values) || values.length !== paths.length) continue;
      values.forEach((value,index) => {
        if (!cached(value) || value.error) return;
        const path = key(paths[index]);
        const previous = data.get(path);
        if (previous && (!cached(previous) || previous.cached_at >= value.cached_at)) return;
        data.set(path,{...value,fetch_id:null,pull_id:null,push_id:null});
      });
    }
  }
  async function refresh(action, automatic = false) {
    if (job?.action || !scope.items.length || model.busy) return;
    const rootScope = key(scope.path) === key(model.root || '');
    if (automatic && rootScope && model.indexState === 'loading') return;
    const batch = {path:scope.path === '@outside' ? scope.name : scope.path, scopePath:scope.path, items:!action ? scope.items.slice() :
      action === 'fetch' && !selected.size ? visibleRows.slice() : visibleRows.filter(checked)};
    if (!batch.items.length) return;
    // User actions take precedence over a background pass. In-flight reads
    // from the previous generation are ignored even for the same repository.
    if (job) stop();
    const token = job = {action,finished:0,total:batch.items.length};
    paint(scope,searchRows);
    if (automatic) {
      await restore(batch.items,token);
      if (token !== job || !container.isConnected) return;
      // Discovery alone is not consent to run Git across a large directory.
      // Only revisit repositories with a previous local check at a large root.
      if (rootScope && (batch.items.length > 20 || model.indexState === 'unavailable') && !model.autoStatus) {
        batch.items = batch.items.filter(p=>cached(get(p)) || (get(p) && !get(p).error));
        token.targets = new Set(batch.items.map(p=>key(p.path)));
      }
      token.total = batch.items.length;
      if (token.total) redraw();
    }
    await window.runProjectQueue(batch.items, action === 'fetch' ? 2 : action ? 1 : 4, token, async p => {
      if (!container.isConnected) { token.stopped = true; return; }
      let status;
      try { status = await model.readStatus(p); }
      catch (error) { status = {error:String(error)}; }
      if (token !== job || !container.isConnected) return;
      if (!status || status.cached_at != null) status = {error:label('unknown')};
      if (action && !token.stopped && !status.error && status.remote && status[action + '_id'] &&
          (action === 'fetch' || (scope.path === batch.scopePath && checked(p)))) {
        try {
          status = action === 'fetch' ? await model.fetchProject(p,status) :
            await model.syncProject(p,action,status[action + '_id']);
          model.onSynced?.(p,status);
        } catch (error) {
          status = {...status,error:String(error)};
        }
        if (token !== job || !container.isConnected) return;
      }
      // An unavailable disk must not erase the last successful observation.
      const prior = get(p);
      if (status.error && cached(prior)) status = {...prior,error:status.error};
      data.set(key(p.path), status);
      token.finished++;
      timer ??= setTimeout(() => { timer = undefined; if (container.isConnected) redraw(); }, 100);
    });
    if (token !== job || !container.isConnected) return;
    clearTimeout(timer);
    timer = undefined;
    job = null;
    redraw();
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
    if (scope?.path !== '@outside' && !model.busy) return refresh(undefined,true);
    else paint(scope,searchRows);
  }
  toolbar.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.filter !== undefined) {
      filter = b.dataset.filter === filter ? '' : b.dataset.filter;
      redraw();
      if(!e.detail) toolbar.querySelector('[data-filter="' + filter + '"]')?.focus({preventScroll:true});
    } else if (b.dataset.command === 'stop') { stop(); redraw(); }
    else refresh(actions.includes(b.dataset.command) ? b.dataset.command : undefined);
  };
  return {
    paint, row, select, stop, refresh, visible, checked, toggle,
    auto() {
      if (!scope?.items.length || scope.path === '@outside' || model.busy) return;
      return refresh(undefined,true);
    },
    metric: (p,field) => {
      const status=get(p);
      return status && !status.error && (field==='changed' || tracked(status)) ? status[field] : null;
    },
    activity: p => get(p)?.activity || p.activity || 0,
    branches: p => get(p)?.other_branches || [],
    branch: p => get(p)?.branch || p.branch,
    filtered: () => Boolean(filter),
    match: p => !filter || counter(get(p),filter) > 0,
  };
};
