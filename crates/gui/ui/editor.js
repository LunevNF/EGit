let patches = [];
function parsePatch(text) {
  return parseGitPatch(text, false);
}

// Keep exact hunk indexes for git apply, independently of the visual layout.
function renderPatch(patch, split) {
  if (!patch.raw) return '<div class="empty">' + t('ui.noChangesFound') + '</div>';
  if (!patch.blocks) return '<pre class="plain">' + esc(patch.raw) + '</pre>';
  const lines = patch.raw.split('\n');
  const simple = lines.length > 12000 || patch.raw.length > 512000;
  let l = 0,
    r = 0,
    block = 0;
  let old = [],
    next = [];
  const html = [];
  const row = (n, content) => '<div class="line" data-block="' + n + '">' + content + '</div>';
  function flush() {
    if (!split) {
      // Unified view preserves Git's deletion run followed by the addition run.
      for (const was of old) html.push(row(block, cell(was.number, was.value, 'minus', null)));
      for (const now of next) html.push(row(block, cell(null, now.value, 'plus', now.number)));
      old = [];
      next = [];
      return;
    }
    for (let i = 0; i < Math.max(old.length, next.length); i++) {
      const was = old[i],
        now = next[i];
      html.push(
        row(
          block,
          cell(was?.number, was?.value ?? null, 'minus') + cell(now?.number, now?.value ?? null, 'plus'),
        ),
      );
    }
    old = [];
    next = [];
  }
  for (const line of lines) {
    const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (match) {
      flush();
      l = Number(match[1]);
      r = Number(match[2]);
      block++;
      if (simple || block > 1 || l > 1 || r > 1)
        html.push('<div class="hunk" data-block="' + block + '">' + esc(line) + '</div>');
      continue;
    }
    if (!block) continue;
    if (simple) {
      const last = html[html.length - 1];
      if (!Array.isArray(last)) html.push([]);
      html[html.length - 1].push(line);
      continue;
    }
    if (line.startsWith('-')) old.push({ number: l++, value: line.slice(1) });
    else if (line.startsWith('+')) next.push({ number: r++, value: line.slice(1) });
    else if (line.startsWith(' ')) {
      flush();
      const value = line.slice(1);
      html.push(row(0, split ? cell(l++, value) + cell(r++, value) : cell(l++, value, '', r++)));
    } else if (line.startsWith('\\')) {
      flush();
      html.push('<div class="hunk">' + esc(line) + '</div>');
    }
  }
  flush();
  return html
    .map((s, i) =>
      Array.isArray(s)
        ? '<pre class="line plain" data-block="' + Math.ceil(i / 2) + '">' + esc(s.join('\n')) + '</pre>'
        : s,
    )
    .join('');
}
function revisionHeading(side, fallback) {
  const snapshot = state.snapshot;
  const before = side === 0;
  const old = before ? ' old' : '';
  const dot = '<span class="dot'+old+'"></span>';
  if (!['revision','pair'].includes(state.view))
    return '<div>'+dot+'<span class="ell" data-tip="'+esc(fallback)+'">'+esc(fallback)+'</span></div>';

  const pair = state.view === 'pair';
  const hash = pair ? (before ? snapshot.a : snapshot.b) : (before ? snapshot.parent : snapshot.hash);
  if (!hash) return '<div>'+dot+esc(t('ui.emptyTree'))+'</div>';
  const c = pair ? snapshot.endpoints?.[side] : before ? snapshot.baseCommit : snapshot;
  const parent = snapshot.parents?.length > 1 ? ' '+(snapshot.parents.indexOf(hash)+1) : '';
  const role = pair ? (before ? 'A' : 'B') : before ? t('ui.parent')+parent : t('ui.commit');
  const names = commitNames(c);
  const preferred = pair && state.versionPair?.get(hash);
  const name = preferred || names[0];
  const tip = [role, ...new Set([name,...names].filter(Boolean)), hash].join(' / ');
  const info = [c?.title, c?.author, c?.date && shortCommitDate(c.date)].filter(Boolean).join(' — ');
  return '<div class="revisionHeading" data-tip="'+esc(tip)+'" data-tip-detail="'+esc(info)+'">'+dot+
    '<strong>'+esc(role)+'</strong>'+(name ? '<bdi class="ell">'+esc(name)+'</bdi>' : '')+
    '<code>'+esc(short(hash))+'</code>'+(c?.title ? '<span class="ell">'+esc(c.title)+'</span>' : '')+'</div>';
}
function editorContext() {
  const snapshot = state.snapshot;
  if (state.view === 'changes') {
    patches = state.working;
    const staged = patches[state.file]?.mode === 'staged';
    return {
      title: t('ui.changes'),
      ids: patches.map((_, i) => i),
      left: staged ? 'HEAD' : patches[state.file]?.partial ? t('ui.index') : 'HEAD',
      right: staged ? t('ui.index') : t('ui.workingCopy'),
    };
  }
  patches = snapshot.files;
  const ids = patches.map((_, n) => n);
  if (state.view === 'head') return {title:t('ui.comparison'),ids,left:'HEAD',right:t('ui.workingCopy'),info:t('ui.includingStagedChanges'),back:'changes',label:t('ui.backToChanges')};
  if (state.view === 'pair')
    return {
      title: t('ui.comparison'),
      ids,
      left: pairLabel(snapshot.a,'A'),
      right: pairLabel(snapshot.b,'B'),
      info: pairInfo(snapshot.a, snapshot.b),
      back: 'history',
      label: t('ui.backToGraph'),
    };
  if (state.view === 'reviewDiff')
    return {
      title: snapshot.type,
      ids,
      left: snapshot.to,
      right: snapshot.from,
      info: esc(snapshot.title),
      back: 'reviews',
      label: t('ui.backToRequests'),
    };
  return {
    title: t('ui.commit'),
    ids,
    left: snapshot.parent ? short(snapshot.parent) : t('ui.emptyTree'),
    right: short(snapshot.hash),
    info: esc(snapshot.title) + parentChoice(snapshot),
    back: 'history',
    label: t('ui.backToGraph'),
  };
}
function workingDiff() {
  openEditor();
  // Give the selected file priority. A cached file can be shown immediately.
  if (state.working[state.file]?.raw !== undefined) loadWorkingStats();
}

// Each status refresh creates a new array. Never replace the tree or reset
// focus/scroll when counts for the remaining files arrive.
const counted = new WeakSet();
async function loadWorkingStats() {
  const { path, working } = state;
  if (counted.has(working)) return;
  counted.add(working);
  for (const mode of ['worktree', 'staged']) {
    if (!working.some(row => row.mode === mode && row.raw === undefined && !row.conflict)) continue;
    try {
      const stats = await invoke('working_stats', { path, staged: mode === 'staged' });
      if (state.working !== working) return;
      const byPath = new Map(stats.map(([file, added, removed]) => [file, { added, removed }]));
      for (const row of working) {
        if (row.mode === mode && row.raw === undefined && !row.conflict)
          Object.assign(row, byPath.get(row.path));
      }
    } catch (e) {
      // Optional counters must not prevent reading a patch or staging it.
      if (state.working !== working) return;
      state.log.unshift(t('ui.couldNotReadChangeStatistics') + ' ' + String(e));
    }
  }
  if (state.view !== 'changes' || state.working !== working) return;
  for (const node of document.querySelectorAll('.files [data-count]')) {
    const key = node.dataset.count;
    const ids = key === 'all' ? working.map((_, i) => i) : [Number(key)];
    node.outerHTML = totals(ids, working);
  }
}
async function readFile(row) {
  if (row.loading) return;
  row.loading = true;
  try {
    const raw = await invoke('diff', { path: state.path, mode: row.mode, file: row.path, a: '', b: '' });
    const part = parsePatch(raw)[0] || { added: 0, removed: 0, blocks: 0 };
    Object.assign(row, part, { path: row.path, raw, error: '' });
  } catch (e) {
    row.error = String(e);
    row.raw = '';
  } finally {
    delete row.loading;
  }
  // Re-entering the same file while the request is pending must finish painting.
  // Refreshes and project switches replace the row, so stale replies stay hidden.
  if (state.view !== 'changes' || state.working?.[state.file] !== row) return;
  const scroll = $('.fileTree')?.scrollTop;
  const active = document.activeElement;
  const controls = 'button[data-do], input[data-pick], input[data-pick-all], button[data-batch], summary.folder, .canvas';
  const restore = active?.matches(controls) && $('#body').contains(active);
  workingDiff();
  if (scroll !== undefined) $('.fileTree').scrollTop = scroll;
  if (restore) {
    const same = [...$('#body').querySelectorAll(controls)].find(el =>
      el.tagName === active.tagName && el.dataset.do === active.dataset.do &&
      el.dataset.pick === active.dataset.pick && el.parentElement.dataset.folder === active.parentElement?.dataset.folder);
    same?.focus({ preventScroll: true });
  }
}

function readEditorOptions() {
  const {diffLayout, diffWrap, diffFocus} = localStorage;
  return {
    layout: ['inline','split'].includes(diffLayout) ? diffLayout : innerWidth < 1000 ? 'inline' : 'split',
    wrap: diffWrap !== 'false',
    focus: diffFocus === 'true',
  };
}
const editorOptions = readEditorOptions();
function setEditorOption(action) {
  if (action === 'split' || action === 'inline') {
    editorOptions.layout = action;
    localStorage.diffLayout = action;
  } else if (action === 'wrap' || action === 'focus') {
    editorOptions[action] = !editorOptions[action];
    localStorage[action === 'wrap' ? 'diffWrap' : 'diffFocus'] = String(editorOptions[action]);
  }
}
const positions = new Map();
const codeSizes = [40, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200];
function codeSize() {
  const size = Number(localStorage.diffZoom);
  return codeSizes.includes(size) ? size : 80;
}
function applyCodeSize(canvas, size) {
  canvas.querySelector('.source').style.fontSize = size + '%';
  for (const [action, limit] of [['zoomOutCode', codeSizes[0]], ['zoomInCode', codeSizes.at(-1)]]) {
    const button = $('.jumps [data-do="' + action + '"]');
    button.disabled = size === limit;
    button.dataset.tipDetail = size + '%';
  }
}
function zoomCode(canvas, step) {
  const current = codeSize();
  const next = codeSizes[codeSizes.indexOf(current) + step];
  if (!next) return;
  const box = canvas.getBoundingClientRect();
  const line = document.elementFromPoint(box.left + 8, box.top + 10)?.closest('.line');
  const top = line?.getBoundingClientRect().top;
  const x = canvas.scrollLeft, y = canvas.scrollTop;
  localStorage.diffZoom = next;
  applyCodeSize(canvas, next);
  canvas.scrollLeft = x * next / current;
  if (line) canvas.scrollTop += line.getBoundingClientRect().top - top;
  else canvas.scrollTop = y * next / current;
}
function indexActions() {
  return `<label class="pickAll"><input type="checkbox" data-pick-all><span aria-live="polite"></span></label>
    <button class="outline" data-do="stageAll">${icon('list-plus',15)}<span class="ell"></span></button>
    <button class="outline" data-do="unstageAll">${icon('list-minus',15)}<span class="ell"></span></button>
    <button class="outline" data-batch aria-haspopup="menu" aria-label="${t('files.actions')}" title="${t('files.actions')}">${icon('more',16)}</button>`;
}
function indexFile(staged) {
  const label = t(staged ? 'ui.unstageFile' : 'ui.stageFile');
  return `<button data-do="toggle" class="outline indexFile" aria-label="${label}">
    ${icon(staged ? 'minus' : 'plus',15)}<span>${t(staged ? 'ui.unstage' : 'ui.stage')}</span></button>`;
}
function totals(ids, source = patches) {
  const conflicts = ids.filter(id => source[id].conflict).length;
  if (conflicts) return '<small class="modified">' + (ids.length === 1 ? t('ui.conflict') : t('ui.conflicts') + ' ' + conflicts) + '</small>';
  if (ids.some((id) => source[id].added === undefined))
    return '<small data-count="' + (ids.length === 1 ? ids[0] : 'all') + '">…</small>';
  const sum = (k) => ids.reduce((n, id) => n + source[id][k], 0);
  return '<span class="stats"><b>+' + sum('added') + '</b><b>−' + sum('removed') + '</b></span>';
}
function symbol(id, label, name, active = false) {
  return `<button title="${label}" aria-label="${label}" class="symbol ${active ? 'on' : ''}" data-do="${id}">${icon(name)}</button>`;
}
function fileMark(f) {
  const ext = patches[f].path.split('.').pop().toUpperCase();
  return (
    '<span class="' +
    (ext === 'TS' ? 'ts' : 'md') +
    '">' +
    esc(ext === 'GITIGNORE' ? 'Git' : ext.slice(0, 5)) +
    '</span>'
  );
}
function fileList(ids, stage = false) {
  return fileRows(ids, (f, depth, flat) => {
    const patch = patches[f], path = patch.path, split = path.lastIndexOf('/');
    const name = esc(path.slice(split + 1));
    const folder = flat && split >= 0 ? '<small class="ell" dir="auto">' + esc(path.slice(0, split)) + '</small>' : '';
    const side = patch.partial ? ' ' + t(patch.mode === 'staged' ? 'ui.indexLabel' : 'ui.copy') : '';
    const partial = side ? '<small>' + esc(side) + '</small>' : '';
    return `<div data-depth="${depth}" class="item ${state.file === f ? 'selected' : ''}">
      ${stage ? '<input type="checkbox" aria-label="' + esc(path + side) + '" data-pick="' + f + '">' : ''}
      <button data-do="file:${f}" title="${esc(path)}">${fileMark(f)}
      <span class="fileLabel"><span class="ell" dir="auto">${name}${partial}</span>${folder}</span>
      ${stage && patch.mode === 'staged' ? '<span class="indexed" role="img" aria-label="' + t('ui.inIndex') + '" title="' + t('ui.inIndex') + '">' + icon('check',12) + '</span>' : ''}
      <span class="spacer"></span>${totals([f])}<b class="${patch.created ? 'good' : 'modified'}">${patch.conflict ? 'U' : patch.created ? 'A' : patch.deleted ? 'D' : 'M'}</b></button></div>`;
  }, i => patches[i]?.path, state.file, state.collapsed);
}

function trackFolders(container) {
  container?.querySelectorAll('details[data-folder]').forEach(node => {
    node.ontoggle = () => {
      if (node.isConnected) state.collapsed[node.open ? 'delete' : 'add'](node.dataset.folder);
    };
  });
}

function highlight(line) {
  const tokens =
    /('[^']*'|\b(?:import|from|type|export|async|function|const|await|if|return|null|number|string|Session|Promise|\d+)\b|\b\w+(?=\())/g;
  return line
    .split(tokens)
    .map((token, i) => {
      if (!(i % 2)) return esc(token);
      const color = token.startsWith("'")
        ? 'a'
        : /^(Session|Promise|string|number|\d+)/.test(token)
          ? 'gold'
          : /^(getSession|deleteSession|debug|get|set|findUnique|delete|del|test|expect|toEqual)$/.test(token)
            ? 'blue'
            : 'purple';
      return '<span style="color:var(--' + color + ')">' + esc(token) + '</span>';
    })
    .join('');
}
function cell(number, line, style = '', second) {
  const sign = line === null ? '' : style === 'plus' ? '+' : style === 'minus' ? '−' : '';
  return `<div class="cell ${line === null ? 'blank' : style}"><i>${number ?? ''}</i>${second === undefined ? '' : '<i>' + (second ?? '') + '</i>'}<em>${sign}</em><code>${highlight(line ?? '')}</code></div>`;
}
function workingPanel() {
  return `<section class="compose">
 <div class="row"><h3>${t('ui.commit')}</h3><small id="picked">${t('ui.stagedCount',{count:state.staged.size})}</small><div class="spacer"></div>${symbol('stash',t('ops.stashes'),'clock')+symbol('sequence',t('ops.conflicts'),'edit')+symbol('ai', t('ui.suggestMessage'), 'spark')}</div>
 <textarea rows="4" id="draft" aria-label="${t('ui.commitMessage')}" placeholder="${t('ui.commitMessageLabel')}">${esc(state.draft)}</textarea>
 ${btn('save', t('ui.createCommit') + ' <kbd>Ctrl ↵</kbd>', 'check', 'primary')}
 </section>`;
}
function openEditor() {
  const view = state.view,
    pro = state.pro;
  const { title, ids, left, right, info, back, label } = editorContext();
  const working = state.view === 'changes';
  document.body.classList.toggle('focus', editorOptions.focus && ids.length > 0);
  if (!ids.length) {
    $('#body').className = 'full';
    $('#body').innerHTML =
      '<div class="clean">' +
      icon('check', 42) +
      (working
        ? '<h2>' + t('ui.workingTreeClean') + '</h2>' + btn('stash',t('ops.stashes'),'clock','outline') + btn('sequence',t('ops.conflicts'),'edit','outline')
        : '<h2>' + t('ui.noDifferencesBetweenRevisions') + '</h2><p>' + esc(left) + ' <span class="refDirection">'+icon('back',14)+'</span> ' + esc(right) + '</p>') +
      btn(back || 'history', label || t('ui.viewCommits'), 'clock', 'outline') +
      '</div>';
    return;
  }
  if (!ids.includes(state.file)) state.file = ids[0];
  const { html, order } = fileList(ids, working);
  const f = state.file,
    patch = patches[f],
    index = order.indexOf(f);
  const key = JSON.stringify([state.path, view, left, right, patch.path, patch.mode]);
  state.currentFiles.set(view, f);
  if (!positions.has(key)) positions.set(key, { scroll: 0, offset: 0, block: 0 });
  const pos = positions.get(key);
  const split =
    editorOptions.layout === 'split' &&
    !patch.created &&
    !patch.deleted &&
    patch.blocks > 0 &&
    patch.raw.length <= 512000 &&
    patch.raw.split('\n').length <= 12000;
  const canStageBlock = pro && working && patch.editable && patch.code === 'M' && patch.blocks > 0;
  if (pos.block > patch.blocks) pos.block = 0;
  if (working && patch.raw === undefined) readFile(patch).catch(failure);
  const oldDraft = $('#draft');
  const caret =
    oldDraft && document.activeElement === oldDraft ? [oldDraft.selectionStart, oldDraft.selectionEnd] : null;

  $('#body').className = 'editor';
  $('#body').innerHTML = `
 <aside class="files">
 ${back ? btn(back, label, 'back', 'return') : ''}
 <div class="fileTitle"><h2>${esc(title)}</h2><span class="count">${working ? state.status.files.length : ids.length}</span><div class="spacer"></div>${totals(ids)}${working ? fileLayoutSwitch() : ''}</div>
 ${info ? '<div class="intro">' + info + '</div>' : ''}
 <div class="fileTools">${working ? indexActions() : '<span class="cap">' + t('ui.filesLabel') + '</span>' + fileLayoutSwitch()}</div>
 <div class="fileTree">${html}</div>
 ${working ? workingPanel() : view === 'revision' ? btn('pick', pro ? 'Cherry-pick' : t('ui.cherryPick'), 'branch', 'outline') : ''}
 </aside>
 <section class="reader">
 <div class="editorTop">
 ${symbol('previousFile', t('ui.previousFileAltUp'), 'prev')}${symbol('nextFile', t('ui.nextFileAltDown'), 'next')}
 ${fileMark(f)}<h2 class="ell" title="${esc(patch.path)}">${esc(patch.path)
   .split('/')
   .map((part, i, arr) => (i < arr.length - 1 ? '<span>' + part + ' / </span>' : part))
   .join('')}</h2>${totals([f])}
 <div class="spacer"></div>
 ${patch.deleted ? '<small>' + t('ui.deletedFile') + '</small>' : patch.created ? '<small>' + t('ui.newFile') + '</small>' : '<div class="switch">' + btn('split', t('ui.sideBySide'), 'split', split ? 'on' : '') + btn('inline', t('ui.inline'), 'inline', !split ? 'on' : '') + '</div>'}
 ${symbol('wrap', t('ui.wrapLines'), 'wrap', editorOptions.wrap)}
 ${symbol('fileHistory', t('ui.fileHistory'), 'clock')}
 ${symbol('focus', editorOptions.focus ? t('ui.exitFocusEsc') : t('ui.focusF'), 'expand', editorOptions.focus)}
 </div>
 <div class="compare ${split ? 'two' : ''}">
 ${patch.created && !['revision','pair'].includes(view) ? '' : revisionHeading(0,left)}
 ${patch.deleted && !['revision','pair'].includes(view) ? '' : revisionHeading(1,right)}
 <div class="jumps">
 ${working && !patch.conflict ? indexFile(state.staged.has(f)) : ''}
 <span class="codeZoom">${symbol('zoomOutCode', t('ui.zoomOutCode'), 'zoom-out')}${symbol('zoomInCode', t('ui.zoomInCode'), 'zoom-in')}</span>
 ${symbol('prevBlock', t('ui.previousChangeShiftF7'), 'prev')}<small id="blockNumber">${pos.block || '–'} / ${patch.blocks}</small>${symbol('nextBlock', t('ui.nextChangeF7'), 'next')}</div>
 </div>
 <div class="canvas ${split ? 'two' : 'unified'} ${editorOptions.wrap ? 'wrap' : ''}" tabindex="0" aria-label="${t('ui.changes')} ${esc(patch.path)}"><div class="source">${patch.raw === undefined ? '<div class="empty" role="status">' + t('ui.loading') + '</div>' : patch.error ? '<div class="empty">' + errorHtml(patch.error) + '</div>' : renderPatch(patch, split)}</div></div>
 <div class="editorFoot"><span>${t('ui.position',{n:index+1,total:ids.length})}</span><span>${{ ts: 'TypeScript', tsx:'TypeScript', js:'JavaScript', rs:'Rust', py:'Python', cs:'C#', go:'Go', cpp:'C++', sh:'Shell', toml:'TOML', css:'CSS', html:'HTML', yml:'YAML', yaml:'YAML', md: 'Markdown', sql: 'SQL', json: 'JSON', gitignore: 'Git' }[patch.path.split('.').pop()] || t('ui.text')}</span><div class="spacer"></div><span>${t('ui.f7NextChange')}</span>${working && state.conflicts.has(patch.path) ? btn('conflict', t('ui.resolveConflict'), 'edit') : ''}${canStageBlock ? btn('hunk', patch.mode === 'staged' ? t('ui.unstageHunk') : t('ui.stageHunk'), 'check') : ''}${working ? '' : btn(back, label, 'back')}</div>
 </section>`;
  trackFolders($('.fileTree'));
  if ($('#parent')) $('#parent').onchange = (e) => showCommit(Number(e.target.value)).catch(failure);
  const tree = $('.fileTree');
  const chosen = tree.querySelector('.selected');
  if (chosen && chosen.offsetTop + chosen.offsetHeight > tree.clientHeight)
    tree.scrollTop = chosen.offsetTop - tree.clientHeight + chosen.offsetHeight;
  if (working) {
    bindFileSelection(tree);
    $('#draft').oninput = (e) => (state.draft = e.target.value);
    if (state.conflicts.size) {
      const save = $('[data-do="save"]');
      save.disabled = true;
      save.title = t('ui.resolveConflictsBeforeCommitting');
    }
  }
  if (working && caret) {
    $('#draft').focus();
    $('#draft').setSelectionRange(...caret);
  }
  const canvas = $('.canvas');
  applyCodeSize(canvas, codeSize());
  canvas.scrollTop = pos.scroll;
  canvas.scrollLeft = pos.offset;
  canvas.onscroll = () => {
    pos.scroll = canvas.scrollTop;
    pos.offset = canvas.scrollLeft;
  };
  function mark() {
    canvas
      .querySelectorAll('.line')
      .forEach((row) =>
        row.classList.toggle('marked', pos.block > 0 && Number(row.dataset.block) === pos.block),
      );
  }
  mark();
  editorAction = (action) => {
    if (action === 'zoomInCode' || action === 'zoomOutCode') return zoomCode(canvas, action === 'zoomInCode' ? 1 : -1);
    setEditorOption(action);
    if (!patch.blocks && action.endsWith('Block')) return;
    if (action === 'prevBlock' || action === 'nextBlock') {
      pos.block =
        action === 'prevBlock'
          ? pos.block <= 1
            ? patch.blocks
            : pos.block - 1
          : (pos.block % patch.blocks) + 1;
      mark();
      $('#blockNumber').textContent = pos.block + ' / ' + patch.blocks;
      const row = canvas.querySelector('.marked');
      if (!row) return;
      canvas.scrollTop += row.getBoundingClientRect().top - canvas.getBoundingClientRect().top - 54;
      return;
    }
    if (action === 'previousFile' || action === 'nextFile')
      state.file = order[(index + (action === 'nextFile' ? 1 : -1) + ids.length) % ids.length];
    if (action === 'toggle') return stageRow(f);
    if (action === 'hunk') return stageBlock(f, Math.max(0, pos.block - 1));
    openEditor();
    const trigger = document.querySelector('[data-do="' + action + '"]');
    trigger?.focus({ preventScroll: true });
  };
}
let editorAction;
function editorKeys(e) {
  if (e.composedPath().some((node) => node.shadowRoot) || $('dialog').open || pending || !$('.canvas'))
    return;
  if (e.key === 'Escape' && editorOptions.focus) {
    editorAction('focus');
    e.stopImmediatePropagation();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && state.view === 'changes') {
    e.preventDefault();
    dispatch('save');
    return;
  }
  if (e.target.matches('input:not([type=checkbox]),textarea,select')) return;
  let action;
  if (e.key === 'F7') action = e.shiftKey ? 'prevBlock' : 'nextBlock';
  if (!e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyF') action = 'focus';
  if (e.altKey && e.key === 'ArrowDown') action = 'nextFile';
  if (e.altKey && e.key === 'ArrowUp') action = 'previousFile';
  if (action) {
    e.preventDefault();
    editorAction(action);
  }
}
document.addEventListener('keydown', editorKeys);
