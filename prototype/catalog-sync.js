'use strict';

// Only report agreement with the known upstream. A local status read cannot
// establish server availability or clear a failed fetch.
window.trackingState = s => {
  if (s?.failedAction === 'fetch') return 'fetchFailed';
  if (s?.error) return 'error';
  if (s?.upstream_gone) return 'gone';
  if (s?.upstream) return s.ahead || s.behind || s.cached_at ? '' : 'synced';
  if (s?.has_remote === false) return 'localOnly';
  return s?.has_remote || s?.remote ? 'noBinding' : 'untracked';
};

window.projectErrorTip = s => {
  if (!s?.error) return '';
  const action = s.failedAction ? t(`ui.${s.failedAction}`) : t('batch.refresh');
  const cause = String(s.error).replace(/^Error:\s+/, '').trim() || t('batch.unknown');
  const saved = s.cached_at > 0 && s.cached_at <= 8640000000000
    ? t('batch.cached') + ': ' + new Date(s.cached_at*1000).toLocaleString(globalThis.document?.documentElement?.lang || 'en') : '';
  const error = splitGitError(cause);
  const heading = error.detail ? action + ': ' + error.summary : action;
  const detail = [error.detail || cause,saved].filter(Boolean).join('\n');
  return `data-tip="${esc(heading)}" data-tip-detail="${esc(detail)}" aria-label="${esc(heading + ': ' + detail)}"`;
};

// Same disclosure in both clients. Display only the failed subset, never
// replay a push/pull. Explicit fetch retries always acquire a fresh ticket.
window.projectProblems = (anchor, items, status, busy, retry, snapshots = false) => {
  const issues = items.filter(p => snapshots ? status(p)?.cached_at : status(p)?.error);
  const count = issues.length;
  if (!count || anchor.disabled !== !!busy) anchor.dismissProblems?.();
  const title = t(snapshots ? 'batch.cached' : 'batch.problems') + ': ' + count;
  anchor.hidden = !count;
  anchor.disabled = !!busy;
  anchor.title = title;
  anchor.setAttribute?.('aria-label',title);
  anchor.innerHTML = count ? (snapshots ? esc(title) : '<b>!</b>' + count) + icon('down',12) : '';
  anchor.onclick = e => {
    e.stopPropagation();
    if (anchor.dismissProblems) return anchor.dismissProblems(true);
    const panel = document.createElement('div');
    panel.className = 'projectProblems';
    panel.popover = 'manual';
    panel.tabIndex = -1;
    panel.setAttribute('role','region');
    panel.setAttribute('aria-label',title);
    panel.innerHTML = '<div class="problemHeader"><strong>' + esc(title) + '</strong>' +
      (snapshots ? '' : '<button type="button" data-retry="all">' + icon('sync',14) + esc(t('batch.recheck')) + '</button>') + '</div>' +
      issues.map((p,i) => {
        const s = status(p);
        const action = s.failedAction;
        const source = action ? t(`ui.${action}`) : t('batch.refresh');
        const cached = s.cached_at ? t('batch.cached') + ': ' + new Date(s.cached_at*1000).toLocaleString(document.documentElement.lang || 'en') : '';
        if (snapshots) return '<div class="problemRow"><bdi>' + esc(p.path) + '</bdi><time>' + esc(cached) + '</time></div>';
        const command = action === 'fetch' ? t('ui.fetch') : t('batch.refresh');
        return '<div class="problemRow"><bdi>' + esc(p.path) + '</bdi><button type="button" data-retry="' + i +
          '" title="' + esc(command) + '" aria-label="' + esc(command + ': ' + p.path) + '">' +
          icon(action === 'fetch' ? 'fetch' : 'sync',15) + '</button><div>' + errorHtml(source + ': ' + String(s.error).replace(/^Error:\s+/,'')) +
          '</div>' + (cached ? '<time>' + esc(cached) + '</time>' : '') + '</div>';
      }).join('');
    const listeners = new AbortController();
    function close(focus = false) {
      listeners.abort();
      panel.remove();
      delete anchor.dismissProblems;
      anchor.setAttribute('aria-expanded','false');
      if (focus) anchor.focus({preventScroll:true});
    }
    panel.onclick = event => {
      const b = event.target.closest('[data-retry]');
      if (snapshots || !b || b.disabled) return;
      close(true);
      return retry(b.dataset.retry === 'all' ? issues : [issues[Number(b.dataset.retry)]]);
    };
    const listen = (target,type,fn) => target.addEventListener(type,fn,{capture:true,signal:listeners.signal});
    listen(document,'keydown',event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close(true);
    });
    listen(document,'pointerdown',event => {
      if (!panel.contains(event.target) && !anchor.contains(event.target)) close();
    });
    listen(window,'resize',()=>close());
    listen(document,'focusin',event => {
      if (!panel.contains(event.target) && event.target !== anchor) close();
    });
    anchor.dismissProblems = close;
    (anchor.closest?.('dialog') || document.body).append(panel);
    panel.showPopover?.();
    const rect = anchor.getBoundingClientRect();
    panel.style.left = Math.max(8,Math.min(innerWidth - panel.offsetWidth - 8,rect.right - panel.offsetWidth)) + 'px';
    panel.style.top = Math.max(8,Math.min(innerHeight - panel.offsetHeight - 8,rect.bottom + 4)) + 'px';
    anchor.setAttribute('aria-expanded','true');
    panel.focus({preventScroll:true});
  };
};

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
      return `<span class="repoFacts placeholder" ${window.projectErrorTip(s)}>${label(s ? 'error' : scheduled ? 'pending' : 'unknown')}</span>`;
    }
    const saved = cached(s);
    const hint = saved ? label('cached') + ': ' + dates.format(s.cached_at*1000) : '';
    const files = s.conflicts ? label('conflicts') + ': ' + s.conflicts :
      s.changed ? label('files') + ': ' + s.changed : label('clean');
    const state = window.trackingState(s);
    const prefix = state === 'synced' ? label(state) + ': ' : hint ? hint + ', ' : '';
    const remote = tracked(s) && !s.error ? ['behind','ahead'].map(field =>
      `<span class="${field}" title="${esc(prefix+label(field)+' ('+s.upstream+')')}" aria-label="${label(field)}: ${s[field]}" data-zero="${!s[field]}">${symbol(field)}${s[field]}</span>`).join('')
      : `<span class="noTracking${s.error ? ' conflict' : ''}" ${s.error ? window.projectErrorTip(s) : `title="${esc(label(state))}"`}>${label(state)}</span>`;
    const info = [hint,s.error && (label('error') + ': ' + s.error),files,s.filters_disabled && label('filters')].filter(Boolean).join(', ');
    return `<span class="repoFacts${saved ? ' cached' : ''}">
      <span class="${s.conflicts ? 'conflict' : s.changed ? 'changed' : 'repoClean'}" ${s.error ? window.projectErrorTip(s) : `title="${esc(info)}" aria-label="${esc(info)}"`}>
        ${icon(saved ? 'clock' : s.changed ? 'file' : 'check',14)}${s.changed || label('clean')}${s.conflicts || s.filters_disabled || s.error ? ' !' : ''}
      </span>${remote}</span>`;
  }

  const actionName = action => t({fetch:'ui.fetch',pull:'ui.pull',push:'ui.push'}[action]);
  const actions = ['fetch','pull','push'];
  let visibleRows = [], searchRows = [];
  const selected = new Set();
  const checked = p => selected.has(key(p.path));
  toolbar.innerHTML = `<div class="scopeStats"></div><small role="status"></small>
    <button class="cacheCount" aria-expanded="false" type="button" hidden></button>
    <button class="problemCount" aria-expanded="false" type="button" hidden></button>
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
    window.projectProblems(toolbar.querySelector('.cacheCount'),searchRows,get,false,null,true);
    window.projectProblems(toolbar.querySelector('.problemCount'),searchRows,get,loading || model.busy,
      targets => refresh(undefined,false,targets));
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
  async function refresh(action, automatic = false, retry = null) {
    if (job?.action || !scope.items.length || model.busy) return;
    const rootScope = key(scope.path) === key(model.root || '');
    if (automatic && rootScope && model.indexState === 'loading') return;
    const batch = {path:scope.path === '@outside' ? scope.name : scope.path, scopePath:scope.path, items:retry ? retry.filter(p=>scope.items.includes(p)) :
      !action ? scope.items.slice() : action === 'fetch' && !selected.size ? visibleRows.slice() : visibleRows.filter(checked)};
    if (!batch.items.length) return;
    // User actions take precedence over a background pass. In-flight reads
    // from the previous generation are ignored even for the same repository.
    if (job) stop();
    const token = job = {action:retry ? 'retry' : action,finished:0,total:batch.items.length};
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
    const failed = [];
    await window.runProjectQueue(batch.items, retry || action === 'fetch' ? 2 : action ? 1 : 4, token, async p => {
      if (!container.isConnected) { token.stopped = true; return; }
      let status;
      try { status = await model.readStatus(p); }
      catch (error) { failed.push(p); status = {error:String(error)}; }
      if (token !== job || !container.isConnected) return;
      if (!status || status.cached_at != null) status = {error:label('unknown')};
      const prior = get(p);
      const operation = retry && prior?.failedAction === 'fetch' && prior.remote === status.remote ? 'fetch' : action;
      if (operation && !token.stopped && !status.error && status.remote && status[operation + '_id'] &&
          (operation === 'fetch' || (scope.path === batch.scopePath && checked(p)))) {
        try {
          status = operation === 'fetch' ? await model.fetchProject(p,status) :
            await model.syncProject(p,operation,status[operation + '_id']);
          model.onSynced?.(p,status);
        } catch (error) {
          status = {...status,error:String(error),failedAction:operation,cached_at:Math.floor(Date.now()/1000)};
        }
        if (token !== job || !container.isConnected) return;
      } else if (!status.error && prior?.failedAction === 'fetch' && status.remote === prior.remote) {
        status = {...status,error:prior.error,failedAction:'fetch',cached_at:prior.cached_at};
      }
      // An unavailable disk must not erase the last successful observation.
      if (status.error && !cached(status) && prior && (!prior.error || cached(prior))) {
        status = {...prior,error:status.error,failedAction:null,cached_at:prior.cached_at || prior.checked_at};
      }
      if (!status.error) status = {...status,checked_at:Math.floor(Date.now()/1000)};
      data.set(key(p.path), status);
      token.finished++;
      timer ??= setTimeout(() => { timer = undefined; if (container.isConnected) redraw(); }, 100);
    });
    if (token !== job || !container.isConnected) return;
    const missing = failed.length && model.removed ? await model.removed(failed) : new Set();
    if (token !== job || !container.isConnected) return;
    clearTimeout(timer);
    timer = undefined;
    job = null;
    if (missing.size) {
      for (const id of missing) { data.delete(id); selected.delete(id); }
      model.onRemoved(missing);
    } else redraw();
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
