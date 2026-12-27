'use strict';

// GUI and console share a read-only job. Only the core's sanitized text is copied.
window.openProjectAudit = function openProjectAudit(path) {
  if (!path || document.querySelector('dialog.projectAudit[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'projectAudit';
  dialog.setAttribute('aria-labelledby','projectAuditTitle');
  dialog.innerHTML = `
    <div class="auditTop">
      ${icon('scan',21)}
      <div><h2 id="projectAuditTitle">${t('projectAudit.title')}</h2><bdi></bdi></div>
      <button type="button" data-dismiss autofocus></button>
    </div>
    <div class="auditSummary" role="status"></div>
    <div class="auditReport" tabindex="0" role="region" aria-labelledby="projectAuditTitle"></div>
    <div class="auditBottom">
      <div class="auditTools" hidden>
        <button data-collapse type="button"></button>
        <button data-expand type="button"></button>
      </div>
      <small>${t('projectAudit.local')}</small>
      <span role="alert"></span>
      <button type="button" data-retry hidden>${icon('sync',15)}${t('ui.retry')}</button>
      <button type="button" data-copy hidden></button>
    </div>`;
  const find = selector => dialog.querySelector(selector);
  const close = find('[data-dismiss]'), copy = find('[data-copy]'), retry = find('[data-retry]');
  const summary = find('.auditSummary'), report = find('.auditReport'), error = find('[role=alert]');
  find('bdi').textContent = path;
  find('bdi').title = path;
  let job = null;
  let resetCopy;
  function cancel() {
    if (job === null) return;
    const id = job;
    job = null;
    invoke('audit_cancel',{id}).catch(()=>{});
  }
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onclose = () => {
    clearTimeout(resetCopy);
    cancel();
    dialog.remove();
  };
  close.onclick = () => dialog.close();
  retry.onclick = start;
  document.body.append(dialog);
  dialog.showModal();
  start();

  function progress(count) {
    summary.textContent = t('projectAudit.scan',{count:count.toLocaleString(uiLanguage())});
  }
  async function start() {
    close.innerHTML = icon('close',15)+t('ui.cancel');
    close.focus();
    retry.hidden = true;
    error.textContent = '';
    progress(0);
    report.replaceChildren(document.createElement('progress'));
    report.firstChild.setAttribute('aria-labelledby','projectAuditTitle');
    try {
      job = await invoke('audit_start',{path,russian:uiLanguage()==='ru'});
      while (dialog.open) {
        const status = await invoke('audit_poll',{id:job});
        if (!dialog.open) return;
        if (status.error) throw Error(status.error);
        if (status.report != null) {
          job = null;
          display(status.report);
          return;
        }
        progress(status.scanned);
        await new Promise(resolve=>setTimeout(resolve,250));
      }
      // A user can close the dialog before audit_start returns an ID.
      cancel();
    } catch (e) {
      cancel();
      if (!dialog.open) return;
      summary.textContent = '';
      report.replaceChildren();
      const message = e.message || String(e);
      error.textContent = /^audit_/.test(message) ? t('projectAudit.interrupted') : message;
      retry.hidden = false;
    } finally {
      close.innerHTML = icon('close',15)+t('ui.close');
    }
  }

  const number = new Intl.NumberFormat(uiLanguage());

  function node(tag, name, text) {
    const el = document.createElement(tag);
    if (name) el.className = name;
    if (text != null) el.textContent = text;
    return el;
  }

  // Paths and descriptions come from the working tree. Only static icons use HTML.
  function disclosure(title, isSection, expanded) {
    const block = node('details',isSection?'auditSection':'auditGroup');
    const toggle = node('summary');
    toggle.innerHTML = icon('down',14);
    block.open = expanded;
    const label = node('span','auditLabel',title);
    if (/^\[(Error|Risk|Ошибка|Риск)\]/.test(title)) label.className = 'auditLabel auditRisk';
    if (/^\[(Warning|Внимание)\]/.test(title)) label.className = 'auditLabel auditWarning';
    if (title) toggle.append(label);
    block.append(toggle);
    return block;
  }

  function showTotals(totals) {
    const items = totals.trim().split(/\n| {4}/);
    const metrics = items.map(item=>item.match(/^(.+) (\d+)$/));
    if (metrics.some(m=>!m)) { summary.textContent = totals.trim(); return; }
    summary.replaceChildren(...metrics.map(([,label,count])=>{
      const part = node('span','auditStat',label+' ');
      part.append(node('b','',number.format(Number(count))));
      return part;
    }));
  }

  function metricRow(host, [label,count,size], max) {
    const row = node('span','auditMetrics');
    row.append(node('bdi','',label));
    if (max != null) {
      const meter = node('span','auditMeter');
      meter.setAttribute('aria-hidden','true');
      const fill = node('span');
      fill.style.width = (100*Number(count)/Math.max(1,max))+'%';
      meter.append(fill);
      row.append(meter);
    }
    const files = node('strong','',number.format(Number(count)));
    files.setAttribute('aria-label',t('ui.fileCount',{count:files.textContent}));
    files.title = t('ui.filesLabel');
    row.append(files,node('span','auditSize',size));
    host.append(row);
  }

  function metric(line) {
    return line.match(/^(.+) {4}(\d+) {4}(.+)$/)?.slice(1);
  }

  function section(content) {
    const [main,...groups] = content.trimEnd().split(/^### /m);
    const [title,...lines] = main.trimEnd().split('\n');
    const expanded = !/^(Structure|Структура|Skipped|Пропущено)(?: |$)/.test(title);
    const panel = disclosure(title,true,expanded);
    const rows = lines.map(metric);
    const note = rows.length > 1 && !rows.at(-1) && rows.slice(0,-1).every(Boolean) ? lines.at(-1) : null;
    if (note) rows.pop();
    const ranked = rows.length && rows.every(Boolean);
    if (ranked || groups.some(g=>metric(g.split('\n',1)[0]))) {
      const header = node('span','auditMetricHeader');
      header.append(node('span','',t('ui.filesLabel')),node('span','',t('projectAudit.size')));
      panel.firstChild.append(header);
    }
    if (ranked) {
      const max = rows.reduce((m,r)=>Math.max(m,Number(r[1])),0);
      for (const row of rows) metricRow(panel,row,max);
      if (note) panel.append(node('small','auditBody',note));
    } else if (lines.length) {
      panel.append(node('div','auditBody',lines.join('\n')));
    }
    for (const item of groups) {
      const [heading,...body] = item.trimEnd().split('\n');
      const data = metric(heading);
      const group = disclosure(data?'':heading,false,expanded && body.length<=6);
      if (data) {
        metricRow(group.firstChild,data);
      }
      // A repository can have thousands of entries. Keep its body as one text node.
      group.append(node('div','auditBody',body.join('\n')));
      panel.append(group);
    }
    return panel;
  }

  function display(text) {
    const [totals,...sections] = text.split(/^## /m);
    showTotals(totals);
    report.replaceChildren(...sections.map(section));
    find('.auditTools').hidden = !sections.length;
    for (const expanded of [false,true]) {
      const button = find(expanded?'[data-expand]':'[data-collapse]');
      const label = t(expanded?'term.unfoldAll':'term.foldAll');
      button.innerHTML = icon(expanded?'unfold':'fold',16);
      button.title = label;
      button.setAttribute('aria-label',label);
      button.onclick = () => {
        for (const block of report.querySelectorAll('details')) block.open = expanded;
        report.scrollTop = 0;
      };
    }
    copy.hidden = false;
    const reset = () => { copy.innerHTML = icon('copy',15)+t('projectAudit.copy'); };
    reset();
    copy.onclick = async () => {
      error.textContent = '';
      try {
        await navigator.clipboard.writeText(text);
        if (!dialog.open) return;
        copy.innerHTML = icon('check',15)+t('projectAudit.copied');
        clearTimeout(resetCopy);
        resetCopy = setTimeout(reset,1800);
      } catch {
        error.textContent = t('projectAudit.failed');
      }
    };
  }
};
