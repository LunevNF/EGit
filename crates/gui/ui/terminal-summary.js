'use strict';

let groupReport;

function openGroupReport(group) {
  if (!group?.items.length) return;
  const rows = group.items.map(({path,branch},index) => ({path,branch,index,selected:false}));
  const version = frame('groupReport');
  groupReport = {rows, version, busy:false, stop:false};
  $('#context').textContent = t('term.groupReport') + ': ' + (group.path || group.name);
  main.innerHTML = '<div id="groupReport"><div class="bar">' +
    btn('groupCheck',t('term.check')) + btn('groupFetch',t('ui.fetch'),'sync') +
    btn('groupPull',t('ui.pull'),'pull') + btn('groupPush',t('ui.push'),'up') +
    btn('groupStop',t('term.groupStop')) + '</div>' +
    '<div class="bar"><label><input id="groupAll" type="checkbox"> ' + esc(t('ui.selectAll')) +
    '</label><span id="groupSelection"></span><span role="status" id="groupProgress"></span>' +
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
  $('#groupReport [data-do=groupCheck]').focus();
}

function selectGroupRows(index,checked) {
  if (!groupReport || groupReport.busy) return;
  for (const row of groupReport.rows) {
    if (index === null || row.index === index) row.selected = checked;
  }
  if (index === null) {
    for (const input of document.querySelectorAll('#groupReport [data-group-item]')) input.checked = checked;
  }
  updateGroupControls(groupReport);
}

function groupTicket(status,action) {
  if (!status?.remote) return;
  if (action === 'fetch') return status.fetch_id;
  if (status.upstream && !status.upstream_gone) return status[action + '_id'];
}

function reportCells(row) {
  const {path,status:s,error} = row;
  const muted = '<td class="muted"></td>';
  const wrap = text => esc(text).replace(/[\\/]/g, '$&<wbr>');
  const branch = '<td dir="auto">' + wrap(s?.branch || row.branch || '') + '</td>';
  const name = '<th scope="row" dir="ltr"><label><input type="checkbox" data-group-item="' + row.index +
    '" aria-label="' + esc(path) + '"' + (row.selected ? ' checked' : '') + '><span>' + wrap(path) + '</span></label>' +
    (row.outcome ? '<div class="outcome">' + esc(row.outcome) + '</div>' : '') +
    (s?.filters_disabled ? '<div class="warn">' + esc(t('term.filtersOff')) + '</div>' : '') +
    (error ? '<div class="warn">' + esc(error) + '</div>' : '') + '</th>';
  if (!s) return name + branch + muted.repeat(5);
  const remote = '<td dir="auto">' + (s.remote ? wrap(s.upstream || s.remote) : '<span class="localOnly">' + esc(t('term.local')) + '</span>') + '</td>';
  const files = '<td>' + s.changed + '</td><td class="' + (s.conflicts ? 'warn' : '') + '">' + s.conflicts + '</td>';
  const sync = s.upstream && !s.upstream_gone
    ? '<td>' + (syncCount(s,true) || '0') + '</td><td>' + (syncCount(s,false) || '0') + '</td>'
    : '<td colspan="2" class="muted">' + esc(t(s.upstream_gone ? 'term.gone' : 'term.untracked')) + '</td>';
  return name + branch + remote + files + sync;
}

function updateGroupControls(report) {
  const {busy,rows,stop} = report;
  const statuses = rows.map(r => r.status).filter(Boolean);
  const selected = rows.filter(row => row.selected);
  const all = $('#groupAll');
  all.checked = selected.length === rows.length;
  all.indeterminate = !!selected.length && !all.checked;
  all.disabled = busy;
  $('#groupReport .groupTable').inert = busy;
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
    const available = selected.filter(row => groupTicket(row.status,action.toLowerCase())).length;
    const command = $('#groupReport [data-do=group' + action + ']');
    command.disabled = busy || !available;
    command.title = t('term.groupEligible') + ': ' + available;
  }
  const cancel = $('#groupReport [data-do=groupStop]');
  cancel.hidden = !busy;
  cancel.disabled = stop;
  const summary = report.total ? report.label + ': ' + report.done + ' / ' + report.total : '';
  const skipped = report.skipped || 0;
  $('#groupProgress').textContent = (stop && !busy ? t('batch.stopped') + '. ' : '') + summary +
    (skipped ? ', ' + t('catalog.skipped') + ': ' + skipped : '') +
    (report.errors ? ', ' + t('term.groupErrors') + ': ' + report.errors : '');
}

function stopGroupReport() {
  if (!groupReport?.busy) return;
  groupReport.stop = true;
  $('#groupAdvice').textContent = t('term.groupStop');
  updateGroupControls(groupReport);
}

// Freeze both the project list and the remote names before confirmation.
// Stop between repositories. An operation already dispatched to Git runs to completion.
async function runGroupReport(action) {
  const report = groupReport;
  const current = () => report?.version === revision && workspace.open && state.view === 'groupReport';
  if (!current() || report.busy) return;
  const selected = report.rows.filter(row => !action || row.selected);
  const work = selected.map(row => ({row,index:row.index,remote:row.status?.remote,id:groupTicket(row.status,action)}))
    .filter(item => !action || item.id);
  const skipped = selected.length - work.length;
  const label = action ? t({fetch:'ui.fetch',pull:'ui.pull',push:'ui.push'}[action]) : t('term.check');
  if (!work.length) return;
  if (action) {
    const paths = work.map(({row,remote}) => {
      const status = row.status;
      const count = action === 'fetch' ? '' : action === 'pull'
        ? '  ' + t('batch.behind') + ': ' + status.behind : '  ' + t('batch.ahead') + ': ' + status.ahead;
      return row.path + '\n  ' + status.branch + '  (' + (status.upstream || remote) + ')' + count;
    }).join('\n');
    const hint = t({fetch:'batch.confirm',pull:'batch.pullConfirm',push:'batch.pushConfirm'}[action]);
    if (!await dialog(label + ': ' + work.length, hint + '\n' + t('catalog.skipped') + ': ' + skipped + '\n\n' + paths, label)) {
      if (current()) $('#groupAdvice').textContent = t('term.groupCancelled');
      return;
    }
    if (!current() || report.busy) return;
  }
  Object.assign(report,{busy:true,stop:false,total:work.length,done:0,errors:0,skipped,label:action ? label : t('batch.pending')});
  for (const row of report.rows) {
    row.outcome = action && row.selected && !groupTicket(row.status,action) ? t('catalog.skipped') : '';
    if (!action) {row.status = undefined;row.error = '';}
    $('#groupRow' + row.index).innerHTML = reportCells(row);
  }
  updateGroupControls(report);
  const advice = $('#groupAdvice');
  try {
    for (const {row,index,remote,id} of work) {
      if (!current() || report.stop) break;
      advice.textContent = label + ': ' + row.path;
      const path = row.path;
      try {
        const status = await (!action ? invoke('project_status',{path}) :
          action === 'fetch' ? invoke('project_fetch',{path,remote,fetchId:id}) :
          invoke('project_sync',{path,action,syncId:id}));
        row.status = status;
        const project = repos.find(r => projectKey(r.path) === projectKey(path));
        if (project) {
          project.activity = Math.max(project.activity || 0,status.activity || 0);
          if (!memory.has(project.path)) project.branch = status.branch;
        }
        row.outcome = action ? t('term.done',{action:label}) : '';
        row.error = '';
        if (memory.has(repo.path) && projectKey(path) === projectKey(repo.path) && status.branch === repo.branch) {
          const {ahead,behind,upstream,upstream_gone} = status;
          Object.assign(repo,{ahead,behind,upstream,upstream_gone});
          $('#termSync').innerHTML = syncBar(repo,true);
          renderHistory();
          if (action === 'pull') await load(path).catch(error => {row.error = String(error);});
        }
      } catch (error) {
        row.error = String(error);
        row.status = undefined;
        report.errors++;
      }
      if (!current()) return;
      $('#groupRow' + index).innerHTML = reportCells(row);
      report.done++;
      updateGroupControls(report);
    }
  } finally {
    report.busy = false;
    if (current()) {
      advice.textContent = report.rows.some(r => r.status?.remote && r.status.fetch_id)
        ? t('term.groupHint') : t('term.noDestinations');
      updateGroupControls(report);
      renderTree();
    }
  }
}
