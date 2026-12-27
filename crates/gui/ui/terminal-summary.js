'use strict';

let groupReport;

function openGroupReport(group,retry = false) {
  if (!group?.items.length) return;
  ++treeStatusRevision;
  const rows = group.items.map(({path,branch},index) => {
    const snapshot = projectSnapshots.get(projectKey(path));
    return {path,branch,index,selected:false,status:snapshot?.changed != null ? snapshotStatus(snapshot,true) : null};
  });
  const version = frame('groupReport');
  groupReport = {rows, version, busy:false, stop:false};
  $('#context').textContent = t('term.groupReport') + ': ' + (group.path || group.name);
  main.innerHTML = '<div id="groupReport"><div class="bar">' +
    btn('groupCheck',t('term.check')) + btn('groupFetch',t('ui.fetch'),'fetch') +
    btn('groupPull',t('ui.pull'),'pull') + btn('groupPush',t('ui.push'),'up') +
    btn('groupStop',t('term.groupStop')) + '</div>' +
    '<div class="bar"><label><input id="groupAll" type="checkbox"> ' + esc(t('ui.selectAll')) +
    '</label><span id="groupSelection"></span><span role="status" id="groupProgress"></span>' +
    '<button type="button" class="problemCount" aria-expanded="false" hidden></button>' +
    '<div id="groupTotals"></div></div><p id="groupAdvice" role="status">' + esc(t('term.scanWarning')) + '</p>' +
    '<div class="groupTable" tabindex="0"><table><thead><tr>' +
    ['catalog.repos','ui.branchName','ui.server','ui.filesLabel','ui.conflicts','ui.incoming','ui.outgoing']
      .map((key,i) => '<th scope="col" title="' + esc(t(key)) + '" aria-label="' + esc(t(key)) + '"><span>' + esc(t(key)) + '</span>' +
        (i === 4 ? '<b aria-hidden="true">!</b>' : i > 4 ? icon(i === 5 ? 'incoming' : 'outgoing',16) : '') + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map((row,i) => '<tr id="groupRow' + i + '">' + reportCells(row) + '</tr>').join('') +
    '</tbody></table></div></div>';
  $('#groupReport').onchange = e => {
    if (e.target.id === 'groupAll') selectGroupRows(null,e.target.checked);
    else if (e.target.dataset.groupItem !== undefined) selectGroupRows(Number(e.target.dataset.groupItem),e.target.checked);
  };
  updateGroupControls(groupReport);
  const refresh = runGroupReport(null,true,retry ? rows : null);
  $('#groupReport [data-do=groupStop]').focus();
  return refresh;
}

function selectGroupRows(index,checked) {
  if (!groupReport || (groupReport.busy && !groupReport.checking)) return;
  for (const row of groupReport.rows) {
    if (index === null || row.index === index) row.selected = checked;
  }
  if (index === null) {
    for (const input of document.querySelectorAll('#groupReport [data-group-item]')) input.checked = checked;
  }
  updateGroupControls(groupReport);
}

function groupTicket(status,action) {
  if (!status?.remote || status.cached_at != null) return;
  if (action === 'fetch') return status.fetch_id;
  if (status.upstream && !status.upstream_gone) return status[action + '_id'];
}

function updateReportRow(row) {
  const tr = $('#groupRow' + row.index);
  const focused = document.activeElement?.dataset?.groupItem === String(row.index);
  tr.innerHTML = reportCells(row);
  if (focused) tr.querySelector('input')?.focus({preventScroll:true});
}

function reportCells(row) {
  const {path,status:s,error} = row;
  const tip = error ? window.projectErrorTip({...s,error,failedAction:row.failedAction}) : '';
  const muted = '<td class="muted"></td>';
  const wrap = text => esc(text).replace(/[\\/]/g, '$&<wbr>');
  const branch = '<td dir="auto">' + wrap(s?.branch || row.branch || '') +
    (s?.other_branches || []).map(b=>'<div>' + wrap(b.name) + ' (' + esc(b.author) + ') ' +
      branchDelta(b) + '</div>').join('') + '</td>';
  const name = '<th scope="row" dir="ltr"><label><input type="checkbox" data-group-item="' + row.index +
    '" aria-label="' + esc(path) + '"' + (row.selected ? ' checked' : '') + '><span>' + wrap(path) + '</span></label>' +
    (s?.cached_at != null ? '<div class="warn">' + esc(cachedCaption(s)) + '</div>' : '') +
    (row.outcome ? '<div class="outcome">' + esc(row.outcome) + '</div>' : '') +
    (s?.filters_disabled ? '<div class="warn">' + esc(t('term.filtersOff')) + '</div>' : '') +
    (error ? '<div class="warn" ' + tip + '>' + errorHtml(error) + '</div>' : '') + '</th>';
  if (!s) return name + branch + muted.repeat(5);
  const destination = s.upstream || s.remote;
  const remote = '<td dir="auto">' + (destination ? wrap(destination) : '') + '</td>';
  const files = '<td>' + s.changed + '</td><td class="' + (s.conflicts ? 'warn' : '') + '">' + s.conflicts + '</td>';
  const tracking = row.error ? 'error' : window.trackingState(s);
  const sync = !row.error && s.upstream && !s.upstream_gone
    ? '<td title="' + esc(tracking ? t(`batch.${tracking}`) : '') + '">' + (syncCount(s,true) || '0') + '</td><td>' + (syncCount(s,false) || '0') + '</td>'
    : '<td colspan="2" class="muted" ' + tip + '>' + esc(t(`batch.${tracking}`)) + '</td>';
  return name + branch + remote + files + sync;
}

function updateGroupControls(report) {
  const {busy,rows,stop} = report;
  const statuses = rows.map(r => r.status).filter(s => s && s.cached_at == null);
  const selected = rows.filter(row => row.selected);
  const all = $('#groupAll');
  all.checked = selected.length === rows.length;
  all.indeterminate = !!selected.length && !all.checked;
  all.disabled = busy && !report.checking;
  $('#groupReport .groupTable').inert = all.disabled;
  $('#groupSelection').textContent = t('batch.selected') + ': ' + selected.length + ' / ' + rows.length;
  const total = {changed:0, conflicts:0, ahead:0, behind:0, upstream:true};
  for (const s of statuses) {
    total.changed += s.changed;
    total.conflicts += s.conflicts;
    if (s.upstream && !s.upstream_gone) {
      total.ahead += s.ahead;
      total.behind += s.behind;
    }
  }
  $('#groupTotals').innerHTML = statuses.length ?
    esc(t('term.files',{count:total.changed})) +
    (total.conflicts ? ' <span class="warn">' + esc(t('ui.conflicts')) + ' ' + total.conflicts + '</span>' : '') +
    syncCount(total,true) + syncCount(total,false) : '';
  $('#groupReport [data-do=groupCheck]').disabled = busy;
  for (const action of ['Fetch','Pull','Push']) {
    const targets = action === 'Fetch' && !selected.length ? rows : selected;
    const available = targets.filter(row => groupTicket(row.status,action.toLowerCase())).length;
    const command = $('#groupReport [data-do=group' + action + ']');
    command.disabled = busy || !available;
    command.setAttribute?.('aria-busy',String(busy && report.action === action.toLowerCase()));
    command.title = t('term.groupEligible') + ': ' + available;
  }
  const cancel = $('#groupReport [data-do=groupStop]');
  cancel.hidden = !busy;
  cancel.disabled = stop;
  const summary = report.total ? report.label + ': ' + report.done + ' / ' + report.total : '';
  const skipped = report.skipped || 0;
  $('#groupProgress').textContent = (stop && !busy ? t('batch.stopped') + '. ' : '') + summary +
    (skipped ? ', ' + t('catalog.skipped') + ': ' + skipped : '');
  window.projectProblems($('#groupReport .problemCount'),rows,row => projectSnapshots.get(projectKey(row.path)),busy,
    targets => runGroupReport(null,false,targets));
}

function stopGroupReport() {
  if (!groupReport?.busy) return;
  groupReport.stop = true;
  $('#groupAdvice').textContent = t('term.groupStop');
  updateGroupControls(groupReport);
}

// Freeze both the project list and the remote names before confirmation.
// Stop between repositories. An operation already dispatched to Git runs to completion.
async function runGroupReport(action, hydrate = false, retry = null) {
  const report = groupReport;
  const current = () => report?.version === revision && workspace.open && state.view === 'groupReport';
  if (!current() || report.busy) return;
  const fetchAll = action === 'fetch' && !report.rows.some(row => row.selected);
  const selected = retry || report.rows.filter(row => !action || fetchAll || row.selected);
  const work = selected.map(row => {
    const snapshot = projectSnapshots.get(projectKey(row.path));
    const failure = snapshot?.failedAction === 'fetch' ? snapshot : null;
    return {row,failure,remote:row.status?.remote,id:groupTicket(row.status,action)};
  }).filter(item => !action || item.id);
  const skipped = selected.length - work.length;
  const label = action ? t({fetch:'ui.fetch',pull:'ui.pull',push:'ui.push'}[action]) : t('term.check');
  if (!work.length) return;
  Object.assign(report,{busy:true,action,checking:!action,stop:false,total:work.length,done:0,skipped,label:action ? label : t('batch.pending')});
  for (const row of retry || report.rows) {
    row.outcome = action && (fetchAll || row.selected) && !groupTicket(row.status,action) ? t('catalog.skipped') : '';
    if (!action) {row.status = row.status && snapshotStatus(row.status,true);row.error = '';}
    updateReportRow(row);
  }
  updateGroupControls(report);
  const advice = $('#groupAdvice');
  try {
    if (hydrate) {
      const paths = report.rows.map(row => row.path);
      const snapshots = await invoke('cached_statuses',{paths}).catch(() => []);
      if (!current() || report.stop) return;
      if (Array.isArray(snapshots)) snapshots.forEach((s,i) => {
        const row = report.rows[i];
        if (!row || !s) return;
        row.status = snapshotStatus(s,true);
        if (!projectSnapshots.has(projectKey(row.path))) projectSnapshots.set(projectKey(row.path),row.status);
        updateReportRow(row);
      });
    }
    for (const {row,failure,remote,id} of work) {
      if (!current() || report.stop) break;
      advice.textContent = label + ': ' + row.path;
      const path = row.path;
      let operation = action;
      try {
        let status = await (!action ? invoke('project_status',{path}) :
          action === 'fetch' ? invoke('project_fetch',{path,remote,fetchId:id}) :
          invoke('project_sync',{path,action,syncId:id}));
        if (!current()) return;
        if (!action && retry && failure?.remote === status.remote && status.fetch_id && status.remote && !report.stop) {
          operation = 'fetch';
          row.status = status;
          advice.textContent = t('ui.fetch') + ': ' + path;
          status = await invoke('project_fetch',{path,remote:status.remote,fetchId:status.fetch_id});
          if (!current()) return;
        }
        row.status = status;
        const keepFailure = !operation && failure && failure.remote === status.remote;
        projectSnapshots.set(projectKey(path),keepFailure ? {...snapshotStatus(status,true),error:failure.error,failedAction:'fetch'} : snapshotStatus(status));
        const project = repos.find(r => projectKey(r.path) === projectKey(path));
        if (project) {
          project.activity = status.activity || project.activity || 0;
          if (!memory.has(project.path)) project.branch = status.branch;
        }
        row.outcome = action ? t('term.done',{action:label}) : '';
        row.failedAction = keepFailure ? failure.failedAction : null;
        row.error = keepFailure ? failure.error : '';
        if (memory.has(repo.path) && projectKey(path) === projectKey(repo.path) && status.branch === repo.branch) {
          const {ahead,behind,upstream,upstream_gone} = status;
          Object.assign(repo,{ahead,behind,upstream,upstream_gone});
          $('#termSync').innerHTML = syncBar(repo,true);
          renderHistory();
          if (action === 'pull') await load(path).catch(error => {row.error = String(error);});
        }
      } catch (error) {
        if (!current()) return;
        row.failedAction = operation;
        row.error = String(error);
        if (row.status) row.status = snapshotStatus(row.status,true);
        projectSnapshots.set(projectKey(path),{...row.status,error:row.error,failedAction:operation});
      }
      if (!current()) return;
      updateReportRow(row);
      report.done++;
      updateGroupControls(report);
    }
  } finally {
    report.busy = false;
    if (current()) {
      advice.textContent = report.rows.some(r => groupTicket(r.status,'fetch'))
        ? t('term.groupHint') : t('term.noDestinations');
      updateGroupControls(report);
      renderTree();
    }
  }
}
