let patches = [];
function parsePatch(text) {
  return parseGitPatch(text, false);
}

// Keep exact hunk indexes for git apply, independently of the visual layout.
function renderPatch(patch, split) {
  if (!patch.raw) return '<div class="empty">Изменения не найдены.</div>';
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
function editorContext() {
  const snapshot = state.snapshot;
  if (state.view === 'changes') {
    patches = state.working;
    const staged = patches[state.file]?.mode === 'staged';
    return {
      title: 'Изменения',
      ids: patches.map((_, i) => i),
      left: staged ? 'HEAD' : patches[state.file]?.partial ? 'Индекс' : 'HEAD',
      right: staged ? 'Индекс' : 'Рабочая копия',
    };
  }
  patches = snapshot.files;
  const ids = patches.map((_, n) => n);
  if (state.view === 'head') return {title:'Сравнение',ids,left:'HEAD',right:'Рабочая копия',info:'Включая индекс',back:'changes',label:'К изменениям'};
  if (state.view === 'pair')
    return {
      title: 'Сравнение',
      ids,
      left: 'A - ' + short(snapshot.a),
      right: 'B - ' + short(snapshot.b),
      info: pairInfo(snapshot.a, snapshot.b),
      back: 'history',
      label: 'К графу',
    };
  if (state.view === 'reviewDiff')
    return {
      title: snapshot.type,
      ids,
      left: snapshot.to,
      right: snapshot.from,
      info: esc(snapshot.title),
      back: 'reviews',
      label: 'К запросам',
    };
  return {
    title: 'Коммит',
    ids,
    left: snapshot.parent ? short(snapshot.parent) : 'Пустое дерево',
    right: short(snapshot.hash),
    info: esc(snapshot.title) + parentChoice(snapshot),
    back: 'history',
    label: 'К графу',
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
      state.log.unshift('Не удалось получить статистику изменений. ' + String(e));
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
  const controls = 'button[data-do], input[data-stage], summary.folder, .canvas';
  const restore = active?.matches(controls) && $('#body').contains(active);
  workingDiff();
  if (scroll !== undefined) $('.fileTree').scrollTop = scroll;
  if (restore) {
    const same = [...$('#body').querySelectorAll(controls)].find(el =>
      el.tagName === active.tagName && el.dataset.do === active.dataset.do &&
      el.dataset.stage === active.dataset.stage && el.parentElement.dataset.folder === active.parentElement?.dataset.folder);
    same?.focus({ preventScroll: true });
  }
}

const editorOptions = { layout: innerWidth < 1000 ? 'inline' : 'split', wrap: true, focus: false };
const positions = new Map();
function totals(ids, source = patches) {
  const conflicts = ids.filter(id => source[id].conflict).length;
  if (conflicts) return '<small class="modified">' + (ids.length === 1 ? 'Конфликт' : 'Конфликтов - ' + conflicts) + '</small>';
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
  return ids
    .map((f) => {
      const patch = patches[f],
        name = patch.path.split('/').pop();
      return `<div class="item ${state.file === f ? 'selected' : ''}">
 ${stage ? '<input type="checkbox" aria-label="Включить ' + esc(patch.path) + '" data-stage="' + f + '" ' + (state.staged.has(f) ? 'checked' : '') + '>' : ''}
 <button data-do="file:${f}" title="${esc(patch.path)}">${fileMark(f)}<span class="ell">${esc(name)}${patch.partial ? '<small>' + (patch.mode === 'staged' ? ' - индекс' : ' - копия') + '</small>' : ''}</span>
 <span class="spacer"></span>${totals([f])}<b class="${patch.created ? 'good' : 'modified'}">${patch.conflict ? 'U' : patch.created ? 'A' : patch.deleted ? 'D' : 'M'}</b></button></div>`;
    })
    .join('');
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
 <div class="row"><h3>Коммит</h3><small id="picked">${state.pro ? 'В индексе' : 'Выбрано'} - ${state.staged.size}</small><div class="spacer"></div>${symbol('ai', 'Предложить текст', 'spark')}</div>
 <textarea rows="4" id="draft" aria-label="Сообщение коммита" placeholder="Сообщение коммита...">${esc(state.draft)}</textarea>
 ${btn('save', 'Создать коммит <kbd>Ctrl ↵</kbd>', 'check', 'primary')}
 </section>`;
}
function fileGroups(groups, working) {
  return [...groups]
    .map(([folder, ids]) => {
      const list = fileList(ids, working);
      if (!folder) return list;
      const expanded = ids.includes(state.file) || !state.collapsed.has(folder);
      return (
        '<details data-folder="' +
        esc(folder) +
        '" ' +
        (expanded ? 'open' : '') +
        '><summary class="folder">' +
        icon('down', 13) +
        icon('folder', 16) +
        esc(folder) +
        '</summary>' +
        list +
        '</details>'
      );
    })
    .join('');
}
function openEditor() {
  const view = state.view,
    pro = state.pro;
  const { title, ids, left, right, info, back, label } = editorContext();
  const working = state.view === 'changes';
  if (!ids.length) {
    $('#body').className = 'full';
    $('#body').innerHTML =
      '<div class="clean">' +
      icon('check', 42) +
      (working
        ? '<h2>Рабочее дерево чистое</h2>'
        : '<h2>Нет различий между снимками</h2><p>' + esc(left) + ' -> ' + esc(right) + '</p>') +
      btn(back || 'history', label || 'Посмотреть коммиты', 'clock', 'outline') +
      '</div>';
    return;
  }
  if (!ids.includes(state.file)) state.file = ids[0];
  const groups = new Map();
  for (const id of ids) {
    const folder = patches[id].path.split('/').slice(0, -1).join('/');
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(id);
  }
  const order = [...groups.values()].flat();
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
 <div class="fileTitle"><h2>${esc(title)}</h2><span class="count">${ids.length}</span><div class="spacer"></div>${totals(ids)}</div>
 ${info ? '<div class="intro">' + info + '</div>' : ''}
 <div class="fileTools"><span class="cap">Файлы</span><div class="spacer"></div>${working ? btn('all', state.staged.size === ids.length ? 'Снять все' : 'Выбрать все') : ''}</div>
 <div class="fileTree">${fileGroups(groups, working)}</div>
 ${working ? workingPanel() : view === 'revision' ? btn('pick', pro ? 'Cherry-pick' : 'Перенести', 'branch', 'outline') : ''}
 </aside>
 <section class="reader">
 <div class="editorTop">
 ${symbol('previousFile', 'Предыдущий файл - Alt ↑', 'prev')}${symbol('nextFile', 'Следующий файл - Alt ↓', 'next')}
 ${fileMark(f)}<h2 class="ell" title="${esc(patch.path)}">${esc(patch.path)
   .split('/')
   .map((part, i, arr) => (i < arr.length - 1 ? '<span>' + part + ' / </span>' : part))
   .join('')}</h2>${totals([f])}
 <div class="spacer"></div>
 ${patch.deleted ? '<small>Удалённый файл</small>' : patch.created ? '<small>Новый файл</small>' : '<div class="switch">' + btn('split', 'Рядом', 'split', split ? 'on' : '') + btn('inline', 'В строку', 'inline', !split ? 'on' : '') + '</div>'}
 ${symbol('wrap', 'Перенос строк', 'wrap', editorOptions.wrap)}
 ${symbol('fileHistory', 'История файла', 'clock')}
 ${symbol('focus', editorOptions.focus ? 'Выйти из просмотра - Esc' : 'На всё окно - F', 'expand', editorOptions.focus)}
 </div>
 <div class="compare ${split ? 'two' : ''}">
 ${patch.created ? '' : '<div><span class="dot old"></span>' + esc(left) + '</div>'}
 ${patch.deleted ? '' : '<div><span class="dot"></span>' + esc(right) + '</div>'}
 <div class="jumps">${symbol('prevBlock', 'Предыдущая правка - Shift F7', 'prev')}<small id="blockNumber">${pos.block || '–'} / ${patch.blocks}</small>${symbol('nextBlock', 'Следующая правка - F7', 'next')}</div>
 </div>
 <div class="canvas ${split ? 'two' : 'unified'} ${editorOptions.wrap ? 'wrap' : ''}" tabindex="0" aria-label="Изменения ${esc(patch.path)}"><div class="source">${patch.raw === undefined ? '<div class="empty" role="status">Чтение...</div>' : patch.error ? '<div class="empty">' + esc(patch.error) + '</div>' : renderPatch(patch, split)}</div></div>
 <div class="editorFoot"><span>Файл ${index + 1} из ${ids.length}</span><span>${{ ts: 'TypeScript', tsx:'TypeScript', js:'JavaScript', rs:'Rust', py:'Python', cs:'C#', go:'Go', cpp:'C++', sh:'Shell', toml:'TOML', css:'CSS', html:'HTML', yml:'YAML', yaml:'YAML', md: 'Markdown', sql: 'SQL', json: 'JSON', gitignore: 'Git' }[patch.path.split('.').pop()] || 'Текст'}</span><div class="spacer"></div><span>F7 - Следующая правка</span>${working && state.conflicts.has(patch.path) ? btn('conflict', 'Разрешить конфликт', 'edit') : ''}${canStageBlock ? btn('hunk', patch.mode === 'staged' ? 'Снять блок' : 'В индекс блок', 'check') : ''}${working ? patch.conflict ? '' : btn('toggle', state.staged.has(f) ? 'Из индекса' : 'В индекс', state.staged.has(f) ? 'check' : 'plus') : btn(back, label, 'back')}</div>
 </section>`;
  document.querySelectorAll('details[data-folder]').forEach(
    (node) =>
      (node.ontoggle = () => {
        if (node.isConnected) state.collapsed[node.open ? 'delete' : 'add'](node.dataset.folder);
      }),
  );
  if ($('#parent')) $('#parent').onchange = (e) => showCommit(Number(e.target.value)).catch(failure);
  const tree = $('.fileTree');
  const chosen = tree.querySelector('.selected');
  if (chosen && chosen.offsetTop + chosen.offsetHeight > tree.clientHeight)
    tree.scrollTop = chosen.offsetTop - tree.clientHeight + chosen.offsetHeight;
  if (working) {
    $('#draft').oninput = (e) => (state.draft = e.target.value);
    if (state.conflicts.size) {
      const save = $('[data-do="save"]');
      save.disabled = true;
      save.title = 'Перед коммитом разрешите конфликты';
    }
  }
  if (working && caret) {
    $('#draft').focus();
    $('#draft').setSelectionRange(...caret);
  }
  const canvas = $('.canvas');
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
    if (action === 'focus') {
      editorOptions.focus = !editorOptions.focus;
      document.body.classList.toggle('focus', editorOptions.focus);
      return;
    }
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
    if (action === 'split' || action === 'inline') editorOptions.layout = action;
    if (action === 'wrap') editorOptions.wrap = !editorOptions.wrap;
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
