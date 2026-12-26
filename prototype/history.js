function entries() {
  const all = [...state.extra, ...state.base];
  return all.map((c, i) => ({
    ...c,
    ref: i === 0 ? state.branch : i === state.extra.length || c.ref === state.branch ? '' : c.ref,
  }));
}
function commitDiff(c) {
  const parent = entries().find((p) => p.hash === c.parents[0]);
  return RevisionStore.compare(parent?.tree ?? {}, c.tree);
}
function comparison() {
  const [a, b] = state.pair.map((hash) => entries().find((c) => c.hash === hash));
  return { a, b, files: a && b ? RevisionStore.compare(a.tree, b.tree) : [] };
}
function ancestors(rows, hash) {
  const visible = new Set([hash]);
  for (const row of rows) if (visible.has(row.hash)) row.parents.forEach((h) => visible.add(h));
  return visible;
}
// Split long links at row boundaries so every edge stays attached while scrolling.
function rails(rows) {
  const dense = compactHistory();
  const height = dense ? 22 : 50;
  const mid = height / 2;
  const bend = dense ? 6 : 13;
  const drawings = rows.map(() => '');
  const indices = new Map(rows.map((c, i) => [c.hash, i]));
  const maxLane = rows.reduce((max,c)=>Math.max(max,c.lane),1);
  const x = (lane) => 13 + lane * Math.min(22, 70 / maxLane);
  const path = (lane, to, y, end, color) =>
    `<path d="M${x(lane)} ${y} C${x(lane)} ${y + bend} ${x(to)} ${end - bend} ${x(to)} ${end}" stroke="var(--${colors[color % colors.length]})" fill="none" stroke-width="${dense ? 1.7 : 2.4}"/>`;
  rows.forEach((c, i) =>
    c.parents.forEach((hash, n) => {
      const j = indices.get(hash);
      if (j === undefined || j <= i) return;
      const lane = c.lane,
        parent = rows[j].lane,
        via = n ? parent : lane;
      drawings[i] += path(lane, via, mid, height, via);
      for (let k = i + 1; k < j; k++) drawings[k] += path(via, via, 0, height, via);
      drawings[j] += path(via, parent, 0, mid, via);
    }),
  );
  return rows.map((commit, i) => {
    const merge = commit.parents.length > 1;
    const radius = merge ? (dense ? 5 : 7) : (dense ? 3.5 : 5);
    const center = `cx="${x(commit.lane)}" cy="${mid}"`;
    const color = `var(--${colors[commit.lane % colors.length]})`;
    const dot = merge ? `<circle ${center} r="${dense ? 2 : 3}" fill="${color}"/>` : '';
    return `<svg class="rail" width="92" height="${height}" aria-hidden="true">${drawings[i]}<circle ${center} r="${radius}" fill="var(--bg)" stroke="${color}" stroke-width="${dense ? 1.8 : 2.6}"/>${dot}</svg>`;
  });
}
function historyView() {
  const all = entries();
  $('#body').className = 'timeline';
  $('#historyBar').innerHTML = `
 <div class="historyTools">
 <h2>История</h2>
 <select aria-label="Ветка истории" id="scope"><option value="">Все ветки</option>${all
   .filter((c) => c.ref)
   .map((c) => '<option value="' + esc(c.hash) + '">' + esc(c.ref) + '</option>')
   .join('')}</select>
 <label class="findLog">${icon('search')}<input type="search" aria-label="Поиск по истории" id="needle" placeholder="Сообщение, автор, SHA, путь..." value="${esc(filter)}"></label>
 </div>`;
  $('#body').innerHTML = `<section class="log">
 <div class="scroll"><div class="logHead"><span>A/B</span><span>Граф</span><span>Коммит <small class="count" id="matches"></small></span><span>Автор</span><span>SHA</span><span>Когда</span></div><div id="rows"></div></div>
 <div class="historyHint">A и B - выбрать коммиты - Enter -> сравнить <span class="spacer"></span><kbd>Ctrl</kbd> + клик - выбрать пару</div>
 </section><aside id="details"></aside>`;
  const steps = $('#top .nextSteps');
  if (steps) {
    const hint = $('.historyHint');
    const manual = hint.querySelector('[data-do="manual"]');
    hint.replaceChildren(steps);
    if (manual) hint.append(manual);
  }
  const scope = $('#scope');
  scope.value = state.scope || '';
  scope.dataset.tip = scope.selectedOptions[0]?.textContent || '';
  $('#needle').dataset.tip = $('#needle').placeholder;
  scope.onchange = () => {
    scope.dataset.tip = scope.selectedOptions[0]?.textContent || '';
    state.scope = scope.value;
    drawRows();
  };
  $('#needle').oninput = (e) => {
    filter = e.target.value;
    drawRows();
  };
  drawRows();
}
function drawRows() {
  const all = entries(),
    visible = state.scope ? ancestors(all, state.scope) : null;
  const words = filter.trim().toLowerCase().split(/\s+/);
  const rows = all.filter((c) => {
    if (visible && !visible.has(c.hash)) return false;
    if (!filter) return true;
    const text = [c.ref, c.title, c.hash, c.by || people[c.author], ...commitDiff(c).map((p) => p.path)]
      .join(' ')
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
  $('#matches').textContent = rows.length;
  const graph = rails(rows);
  if (rows.length && !rows.includes(all[state.commit])) state.commit = all.indexOf(rows[0]);
  $('#rows').innerHTML =
    rows
      .map((c, index) => {
        const n = all.indexOf(c),
          slot = state.pair.indexOf(c.hash);
        const name = c.by || people[c.author];
        return `<div class="logRow ${state.commit === n ? 'current' : ''} ${slot === 0 ? 'from' : slot === 1 ? 'to' : ''}">
 <button class="choose" data-do="pin:${n}" aria-pressed="${slot >= 0}" aria-label="Выбрать ${esc(c.hash)} для сравнения" data-tip="Выбрать для сравнения"><span>${slot < 0 ? '' : slot ? 'B' : 'A'}</span></button>
 <button class="entry ${state.commit === n ? 'on' : ''}" data-do="commit:${n}">
 ${graph[index]}<span class="subject"><span class="ell" data-tip="${esc(c.title)}">${esc(c.title)}</span>${c.ref ? tag(c.ref, c.lane) : ''}</span>
 <span class="who">${avatar(c.author, c.by)}<span class="ell">${esc(name)}</span></span><code>${esc(c.hash)}</code><small>${c.age}</small></button></div>`;
      })
      .join('') ||
    '<div class="clean"><p>Нет совпадений</p>' +
      btn('reset', 'Сбросить фильтры', 'sync', 'outline') +
      '</div>';
  detail();
}
function pairBar() {
  const { a, b, files } = comparison();
  const slot = (c, label) =>
    c
      ? btn('locate:' + c.hash, '<b>' + label + '</b><code>' + esc(c.hash) + '</code>', '', 'anchor ' + label)
      : '<span class="anchor emptySlot">' + label + ' - выбрать</span>';
  return `<div class="pair"><div class="row"><h3>Сравнение</h3><div class="spacer"></div>${a ? btn('clearPair', 'Сбросить', '', 'dim') : ''}</div>
 <div class="pairSlots">${slot(a, 'A')}${b ? symbol('reverse', 'Поменять A и B', 'swap') : '→'}${slot(b, 'B')}</div>
 ${b ? btn('compare', 'Сравнить A -> B - ' + files.length, 'split', 'primary') : '<small>' + (a ? 'Выберите B в графе или через поиск.' : 'Отметьте A и B слева от графа.') + '</small>'}
 </div>`;
}
function detail() {
  const c = entries()[state.commit];
  if (!$('#rows .on')) {
    $('#details').innerHTML = pairBar();
    return;
  }
  patches = commitDiff(c);
  const ids = patches.map((_, n) => n);
  if (!ids.includes(state.file)) state.file = ids[0];
  $('#details').innerHTML =
    '<div class="commitSummary">' + pairBar() +
    `<div class="block">
 <div class="row"><code class="sha">${esc(c.hash)}</code>${c.ref ? tag(c.ref, c.lane) : ''}<small class="spacer">${c.age}</small></div>
 <h2>${esc(c.title)}</h2><div class="row">${avatar(c.author, c.by)}${esc(c.by || people[c.author])}</div>
 <div class="row parents"><small>${c.parents.length ? 'Родители' : 'Первый коммит'}</small>${c.parents.map((hash) => btn('locate:' + hash, '<code>' + esc(hash) + '</code>')).join('')}</div>
 <div class="bar">${btn('pin:' + state.commit, state.pair.includes(c.hash) ? 'Снять метку' : !state.pair.length ? 'Выбрать A' : state.pair.length === 1 ? 'Выбрать B' : 'Заменить B', 'split', 'outline')}${btn('pick', pro ? 'Cherry-pick' : 'Перенести', 'branch', 'outline')}</div></div></div>
 <div class="block" id="changed"><div class="row"><h3>Файлы: ${ids.length}</h3><span class="spacer"></span>${totals(ids)}</div>
 <div class="commitFiles">${fileList(ids)}</div>
 <div class="commitActions">${ids.length ? btn('file:' + state.file, 'Изменения', 'file', 'primary') : ''}
 ${btn('reviewNew', 'Создать PR', 'pr', 'outline')}</div></div>`;
}
function pin(n) {
  const hash = entries()[n].hash;
  if (state.pair.includes(hash)) state.pair = state.pair.filter((h) => h !== hash);
  else state.pair = [...state.pair.slice(0, 1), hash];
  state.commit = n;
  const top = $('.scroll').scrollTop;
  drawRows();
  $('.scroll').scrollTop = top;
  $('#rows [data-do="pin:' + n + '"]')?.focus({ preventScroll: true });
}
function openPair(keepFile = false) {
  const { a, b, files } = comparison();
  if (!a || !b) return;
  if (view === 'history') {
    state.graphScroll = $('.scroll').scrollTop;
    state.beforePair = state.file;
  }
  const path = keepFile ? patches[state.file]?.path : null;
  state.file = Math.max(
    0,
    files.findIndex((p) => p.path === path),
  );
  view = 'pair';
  render();
}
function pairInfo(a, b) {
  return `<div class="pairInfo"><p><b>A - ${esc(a.hash)}</b>${esc(a.title)}</p><p><b>B - ${esc(b.hash)}</b>${esc(b.title)}</p>${btn('reverse', 'Поменять A и B', 'swap', 'outline')}</div>`;
}
