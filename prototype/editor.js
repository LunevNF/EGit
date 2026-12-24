const editorOptions = { layout: innerWidth < 1000 ? 'inline' : 'split', wrap: true, focus: false };
const positions = new Map();
function totals(ids, source = patches) {
  const sum = (k) => ids.reduce((n, id) => n + source[id][k], 0);
  return '<span class="stats"><b>+' + sum('added') + '</b><b>−' + sum('removed') + '</b></span>';
}
function symbol(id, label, name, active = false) {
  return `<button data-tip="${label}" aria-label="${label}" class="symbol ${active ? 'on' : ''}" data-do="${id}">${icon(name)}</button>`;
}
function fileMark(f) {
  const ext = patches[f].path.split('.').pop().toUpperCase();
  return (
    '<span class="' + (ext === 'TS' ? 'ts' : 'md') + '">' + esc(ext === 'GITIGNORE' ? 'Git' : ext) + '</span>'
  );
}
function fileList(ids, stage = false) {
  return ids
    .map((f) => {
      const patch = patches[f],
        name = patch.path.split('/').pop();
      return `<div class="item ${state.file === f ? 'selected' : ''}">
 ${stage ? '<input type="checkbox" aria-label="Включить ' + patch.path + '" data-stage="' + f + '" ' + (state.staged.has(f) ? 'checked' : '') + '>' : ''}
 <button data-do="file:${f}" data-tip="${esc(patch.path)}">${fileMark(f)}<span class="ell">${esc(name)}</span>
 <span class="spacer"></span>${totals([f])}<b class="${patch.created ? 'good' : 'modified'}">${patch.created ? 'A' : patch.deleted ? 'D' : 'M'}</b></button></div>`;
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
function codeRows(patch, split) {
  return patch.rows
    .map(({ a, b, l, r, block }) => {
      let html = '';
      if (split) html = cell(l, a, block ? 'minus' : '') + cell(r, b, block ? 'plus' : '');
      else if (!block) html = cell(l, a, '', r);
      else
        html = (a === null ? '' : cell(l, a, 'minus', null)) + (b === null ? '' : cell(null, b, 'plus', r));
      return '<div class="line" data-block="' + block + '">' + html + '</div>';
    })
    .join('');
}
function workingPanel() {
  return `<section class="compose">
 <div class="row"><h3>Коммит</h3><small id="picked">${pro ? 'В индексе' : 'Выбрано'} - ${state.staged.size}</small><div class="spacer"></div>${symbol('ai', 'Предложить текст', 'spark')}</div>
 <textarea rows="4" id="draft" aria-label="Сообщение коммита" placeholder="Сообщение коммита...">${esc(state.draft)}</textarea>
 ${btn('save', 'Создать коммит <kbd>Ctrl ↵</kbd>', 'check', 'primary')}
 </section>`;
}
function editorContext() {
  patches = workingPatches;
  if (view === 'changes')
    return { title: 'Изменения', ids: state.dirty, left: 'HEAD', right: 'Рабочая копия' };
  if (view === 'pair') {
    const { a, b, files } = comparison();
    patches = files;
    return {
      title: 'Сравнение',
      ids: files.map((_, n) => n),
      left: 'A - ' + a.hash,
      right: 'B - ' + b.hash,
      info: pairInfo(a, b),
      back: 'history',
      label: 'К графу',
    };
  }
  if (view === 'revision') {
    const c = entries()[state.commit];
    patches = commitDiff(c);
    return {
      title: 'Коммит',
      ids: patches.map((_, n) => n),
      left: c.parents[0] || 'Пустое дерево',
      right: c.hash,
      info: esc(c.title),
      back: 'history',
      label: 'К графу',
    };
  }
  const review = state.review;
  return {
    title: review.type,
    ids: review.to === 'main' ? [1, 0] : [0, 1, 2],
    left: review.to,
    right: review.from,
    info: esc(review.title) + '<p class="dim">' + review.status + '</p>',
    back: 'reviews',
    label: 'К запросам',
  };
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
  const { title, ids, left, right, info, back, label } = editorContext();
  const working = view === 'changes';
  if (view === 'pair' && !ids.length)
    $('header a').href = RevisionStore.link('terminal', sampleProjects[repo][0], state.pair, '');
  if (!ids.length) {
    $('#body').className = 'full';
    $('#body').innerHTML =
      '<div class="clean">' +
      icon('check', 42) +
      (working
        ? '<h2>Рабочее дерево чистое</h2>'
        : '<h2>Нет различий между снимками</h2><p>' + esc(left) + ' -> ' + esc(right) + '</p>') +
      btn('history', 'Посмотреть коммиты', 'clock', 'outline') +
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
  if (view === 'pair')
    $('header a').href = RevisionStore.link(
      'terminal',
      sampleProjects[repo][0],
      state.pair,
      patches[state.file].path,
    );
  const f = state.file,
    patch = patches[f],
    index = order.indexOf(f);
  const key = JSON.stringify([repo, view, left, right, f]);
  state.currentFiles.set(view, f);
  if (!positions.has(key)) positions.set(key, { scroll: 0, offset: 0, block: 0 });
  const pos = positions.get(key);
  const split = editorOptions.layout === 'split' && !patch.created && !patch.deleted;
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
 ${fileMark(f)}<h2 class="ell" data-tip="${esc(patch.path)}">${esc(patch.path)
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
 <div class="canvas ${split ? 'two' : 'unified'} ${editorOptions.wrap ? 'wrap' : ''}" tabindex="0" aria-label="Изменения ${patch.path}"><div class="source">${codeRows(patch, split)}</div></div>
 <div class="editorFoot"><span>Файл ${index + 1} из ${ids.length}</span><span>${{ ts: 'TypeScript', md: 'Markdown', sql: 'SQL', json: 'JSON', gitignore: 'Git' }[patch.path.split('.').pop()] || 'Текст'}</span><div class="spacer"></div><span>F7 - Следующая правка</span>${working ? btn('toggle', state.staged.has(f) ? 'Из индекса' : 'В индекс', state.staged.has(f) ? 'check' : 'plus') : btn(back, label, 'back')}</div>
 </section>`;
  document.querySelectorAll('details[data-folder]').forEach(
    (node) =>
      (node.ontoggle = () => {
        if (node.isConnected) state.collapsed[node.open ? 'delete' : 'add'](node.dataset.folder);
      }),
  );
  const tree = $('.fileTree');
  const chosen = tree.querySelector('.selected');
  if (chosen && chosen.offsetTop + chosen.offsetHeight > tree.clientHeight)
    tree.scrollTop = chosen.offsetTop - tree.clientHeight + chosen.offsetHeight;
  if (working) $('#draft').oninput = (e) => (state.draft = e.target.value);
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
      canvas.scrollTop += row.getBoundingClientRect().top - canvas.getBoundingClientRect().top - 54;
      return;
    }
    if (action === 'previousFile' || action === 'nextFile')
      state.file = order[(index + (action === 'nextFile' ? 1 : -1) + ids.length) % ids.length];
    if (action === 'split' || action === 'inline') editorOptions.layout = action;
    if (action === 'wrap') editorOptions.wrap = !editorOptions.wrap;
    if (action === 'toggle') state.staged[state.staged.has(f) ? 'delete' : 'add'](f);
    openEditor();
    const trigger = document.querySelector('[data-do="' + action + '"]');
    trigger?.focus({ preventScroll: true });
  };
}
let editorAction;
function editorKeys(e) {
  if (e.composedPath().some((node) => node.shadowRoot) || dialog.open || !$('.canvas')) return;
  if (e.key === 'Escape' && editorOptions.focus) {
    editorAction('focus');
    e.stopImmediatePropagation();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && view === 'changes') {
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
