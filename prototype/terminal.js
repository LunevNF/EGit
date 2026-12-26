'use strict';

const $ = (selector) => document.querySelector(selector);
const escapeText = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const button = (action, label, cls = '') =>
  `<button class="${cls}" data-action="${action}" type="button">${label}</button>`;
const files = [
  [
    'src/auth/session.ts',
    34,
    [
      ' export async function getSession(id: string) {',
      '-  return db.session.findUnique({ where: { id } });',
      '+  const cached = await cache.get(id);',
      '+  if (cached) return cached;',
      ' ',
      '+  const session = await db.session.findUnique({ where: { id } });',
      '+  if (session) await cache.set(id, session, { ttl: 300 });',
      '+  return session;',
      ' }',
    ],
  ],
  [
    'src/cache/store.ts',
    1,
    ['+import { createCache } from "./redis";', '+', '+export const cache = createCache("sessions");'],
  ],
  [
    'tests/session.spec.ts',
    18,
    [
      ' test("session", async () => {',
      '-  await getSession("1");',
      '+  const first = await getSession("1");',
      '+  expect(await getSession("1")).toEqual(first);',
      ' });',
    ],
  ],
  ['config/default.yml', 9, [' cache:', '-  ttl: 60', '+  ttl: 300', '   driver: redis']],
  ['README.md', 4, [' ## Тесты', '-npm test', '+npm run test:unit']],
];
// Independent demo states let users leave a repository and resume a draft.
const repos = sampleProjects.map(([path, branch, n], i) => ({
  path,
  branch,
  name: path.split('/').at(-1),
  ahead: i ? 0 : 2,
  files: i ? [4, 3, 2, 1].slice(0, n) : [0, 1, 2],
  staged: new Set(i ? [] : [1]),
  log: RevisionStore.history(branch),
  query: '',
  a: null,
  b: null,
  file: 0,
  commit: 0,
  patch: 0,
  source: 'files',
  draft: '',
  requests: [],
  branches: new Set([branch, 'main', 'develop']),
}));
let repo = repos[initialProject],
  pro = true,
  panel = 3,
  serial = 0;
const initialPair = RevisionStore.restore(repo.log);
if (initialPair) {
  repo.a = initialPair.a;
  repo.b = initialPair.b;
  repo.commit = repo.log.indexOf(repo.b);
  repo.patch = initialPair.index;
  repo.source = 'log';
  panel = 3;
}
const dialog = $('dialog');
const message = (text) => ($('#message').textContent = text);
const displayPath = (r) => (/^(?:[a-z]:|~?\/)/i.test(r.path) ? r.path : '~/' + r.path);
const visibleRepos = () => {
  const tokens = $('#search').value.toLowerCase().replaceAll('\\', '/').trim().split(/\s+/);
  return repos.filter((r) =>
    tokens.every((t) => (displayPath(r) + ' ' + r.branch).toLowerCase().includes(t)),
  );
};
function renderTree() {
  const filtered = visibleRepos();
  $('#count').textContent = filtered.length + ' / ' + repos.length;
  let previous = '';
  $('#tree').innerHTML =
    filtered
      .map((r) => {
        const dir = r.path.slice(0, r.path.lastIndexOf('/'));
        const heading = dir === previous ? '' : `<div class="group">▾ ${escapeText(dir)}/</div>`;
        previous = dir;
        return (
          heading +
          button(
            'repo-' + repos.indexOf(r),
            `<b>${r === repo ? '▶' : '└'}</b><span>${escapeText(r.name)}</span><small class="${r.files.length ? 'warn' : 'ok'}">${r.files.length ? '± ' + r.files.length : '✓'}</small><small>${window.explorerIcon('ahead',14)} ${r.ahead}</small>`,
            'row' + (r === repo ? ' selected' : ''),
          )
        );
      })
      .join('') || '<p class="empty">Нет совпадений. Esc — очистить.</p>';
}

const authors = ['А. Ким', 'М. Орлова', 'Д. Котов', 'И. Ли', 'О. Серов', 'Вы'];
const laneColors = ['hot', 'alt', 'ok', 'warn'];
const currentCommit = () => repo.log[repo.commit];
const comparing = () => Boolean(repo.a && repo.b);
const selectedCommits = () =>
  repo.log.filter((c) =>
    [
      c.title,
      c.hash,
      c.ref,
      c.authorName || authors[c.author],
      ...(repo.query ? compareCommit(c).map((p) => p.path) : []),
    ]
      .join(' ')
      .toLowerCase()
      .includes(repo.query.toLowerCase().trim()),
  );
function compareCommit(commit) {
  if (!commit) return [];
  const parent = repo.log.find((c) => c.hash === commit.parents[0]);
  return RevisionStore.compare(parent?.tree ?? {}, commit.tree);
}
function graph(row) {
  const height = compactHistory() ? 22 : 32;
  const mid = height / 2;
  const bend = compactHistory() ? 6 : 9;
  const x = (lane) => 10 + lane * 19;
  const c = repo.log[row];
  let svg = '';
  if (!repo.query.trim()) {
    for (const [index, source] of repo.log.entries()) {
      if (index > row) break;
      for (const [parentIndex, hash] of source.parents.entries()) {
        const target = repo.log.findIndex((p) => p.hash === hash);
        if (target < row) continue;
        const a = source.lane,
          b = repo.log[target].lane;
        // A first-parent edge stays on the child rail until its parent.
        // A merge's additional edge opens the incoming rail immediately.
        const lane = parentIndex === 0 ? a : b;
        const start = index === row,
          end = target === row;
        const x1 = x(start ? a : lane),
          x2 = x(end ? b : lane),
          y1 = start ? mid : 0,
          y2 = end ? mid : height;
        svg +=
          '<path d="M' +
          x1 +
          ' ' +
          y1 +
          ' C' +
          x1 +
          ' ' +
          (y1 + bend) +
          ' ' +
          x2 +
          ' ' +
          (y2 - bend) +
          ' ' +
          x2 +
          ' ' +
          y2 +
          '" stroke="var(--' +
          laneColors[lane] +
          ')" stroke-width="2.3" fill="none"/>';
      }
    }
  }
  const color = 'var(--' + laneColors[c.lane] + ')';
  return `<svg viewBox="0 0 78 ${height}" preserveAspectRatio="none" aria-hidden="true">${svg}<circle cx="${x(c.lane)}" cy="${mid}" r="${c.parents.length > 1 ? 6 : 5}" fill="${c.parents.length > 1 ? 'var(--bg)' : color}" stroke="${color}" stroke-width="2"/></svg>`;
}
function renderHistory() {
  const filtered = selectedCommits();
  $('#commitQuery').value = repo.query;
  $('#remote').innerHTML =
    (repo.remote === '' ? 'локально' : `origin ${window.explorerIcon('behind',14)} 0  ${window.explorerIcon('ahead',14)} ${repo.ahead}`) +
    ' - ' +
    filtered.length +
    '/' +
    repo.log.length;
  $('#remote').dataset.tip = repo.remote || '';
  $('#pair').innerHTML =
    button('pinA', 'A ' + escapeText(repo.a?.hash ?? 'начало'), repo.a ? 'from' : '') +
    button('swap', '⇄', 'swap') +
    button('pinB', 'B ' + escapeText(repo.b?.hash ?? 'конец'), repo.b ? 'to' : '') +
    button('clear', '× Сброс', 'clear');
  $('#pair .swap').disabled = !comparing();
  $('#pair .swap').dataset.tip = 'Поменять местами - X';
  $('#pair .clear').disabled = !repo.a && !repo.b;
  $('#pair [data-action=pinA]').dataset.tip = 'Назначить выбранный коммит началом - A';
  $('#pair [data-action=pinB]').dataset.tip = 'Назначить выбранный коммит концом - B';
  $('#commits').innerHTML =
    filtered
      .map((c) => {
        const i = repo.log.indexOf(c);
        const label = i === 0 ? repo.branch : c.ref;
        const tag = label
          ? `<span class="ref" data-tip="${escapeText(label)}" style="color:var(--${laneColors[c.lane]})">${escapeText(label)}</span>`
          : '';
        const marker = repo.a === c ? 'A' : repo.b === c ? 'B' : ' ';
        const hash = escapeText(c.hash);
        const name = escapeText(c.title);
        return `<div class="historyRow${i === repo.commit ? ' selected' : ''}">
 <button type="button" class="marker ${marker === 'A' ? 'from' : marker === 'B' ? 'to' : ''}" aria-label="Сравнить ${hash}" aria-pressed="${marker !== ' '}" data-tip="Выбрать для сравнения - A / B" data-action="pin-${i}">[${marker}]</button>
 <button class="commit" data-action="commit-${i}">${graph(i)}<span class="hash">${hash}</span>${tag}<span class="clip" data-tip="${name}">${name}</span><small class="author" data-tip="${escapeText(c.authorName || authors[c.author])}">${escapeText(c.authorName || authors[c.author])}</small><small class="age">${c.age}</small></button></div>`;
      })
      .join('') ||
    '<p class="empty">Нет коммитов ' + (repo.query ? button('resetQuery', 'Очистить фильтр') : '') + '</p>';
}
function selectPair(slot, index = repo.commit) {
  const candidate = repo.log[index];
  if (!candidate || !selectedCommits().includes(candidate)) return message('Выберите коммит из списка');
  if (slot === 'pin') {
    slot = repo.a === candidate ? 'pinA' : repo.b === candidate ? 'pinB' : !repo.a ? 'pinA' : 'pinB';
  }
  const key = slot === 'pinA' ? 'a' : 'b';
  if (repo[key === 'a' ? 'b' : 'a'] === candidate)
    return message('Выберите другой коммит. A и B должны отличаться.');
  repo[key] = repo[key] === candidate ? null : candidate;
  repo.commit = index;
  repo.patch = 0;
  repo.source = 'log';
  panel = 2;
  message(
    comparing()
      ? 'A -> B - 3 файлы - X поменять местами - Z развернуть - Esc выйти'
      : repo.a || repo.b
        ? 'Выберите второй коммит в графе кнопкой [ ] или клавишей ' + (repo.a ? 'B' : 'A')
        : 'Пара сброшена',
  );
}
function clearPair() {
  repo.a = null;
  repo.b = null;
  repo.patch = 0;
  repo.source = repo.log.length ? 'log' : 'files';
  panel = 2;
  message('Сравнение закрыто - 3 рабочая копия');
}
function renderPairFiles() {
  $('#fileMode').textContent = 'Сравнение';
  const patches = repo.comparison;
  $('#summary').textContent = 'A -> B - ' + patches.length;
  $('#files').innerHTML =
    patches
      .map((p, i) =>
        button(
          'patch-' + i,
          `<b class="${p.created ? 'ok' : p.deleted ? 'del' : 'warn'}">${p.created ? 'A' : p.deleted ? 'D' : 'M'}</b><span>${escapeText(p.path)}</span><small class="ok">+${p.added}</small><small class="del">−${p.removed}</small>`,
          'row' + (repo.patch === i ? ' selected' : ''),
        ),
      )
      .join('') || '<p class="empty">Содержимое совпадает</p>';
  $('#stage').innerHTML = button('swap', 'X ⇄ Сменить') + button('clear', 'Esc Выйти', 'primary');
}
function renderRevision() {
  const pair = comparing();
  const current = currentCommit();
  const patches = pair ? repo.comparison : compareCommit(current);
  const patch = patches[repo.patch];
  const caption = pair ? repo.a.hash + ' -> ' + repo.b.hash : (current?.hash ?? 'Нет коммитов');
  $('#path').textContent = patch?.path ?? '';
  const diff = $('#diff');
  diff.scrollTop = 0;
  diff.scrollLeft = 0;
  diff.innerHTML = '<div class="alt">' + escapeText(caption) + '</div>';
  if (!patch) {
    diff.innerHTML += '<div class="empty">Нет изменений</div>';
    $('#hint').innerHTML = pair ? button('clear', 'Esc Выйти') : button('focus-3', 'К рабочей копии');
    return;
  }
  const line = (l, r, sign, text, cls = '') =>
    `<div class="${cls}"><small>${l ?? ''}</small><small>${r ?? ''}</small>${sign}${escapeText(text)}</div>`;
  diff.innerHTML += patch.rows
    .map((row) =>
      !row.block
        ? line(row.l, row.r, ' ', row.a)
        : (row.a === null ? '' : line(row.l, null, '−', row.a, 'del')) +
          (row.b === null ? '' : line(null, row.r, '+', row.b, 'ok')),
    )
    .join('');
  $('#hint').innerHTML =
    `<span><b class="ok">+${patch.added}</b> <b class="del">−${patch.removed}</b></span><span class="clip muted">${escapeText(pair ? caption : current.title)}</span>` +
    (patches.length > 1
      ? button('nextPatch', 'Файл ' + (repo.patch + 1) + '/' + patches.length + ' →')
      : '') +
    (!pair && pro ? button('pick', 'Cherry-pick') : '') +
    button('zoom', document.body.classList.contains('zoom') ? 'Esc Назад' : 'Z Развернуть', 'ok');
}
function renderFiles() {
  if (comparing()) return renderPairFiles();
  $('#fileMode').textContent = 'Изменения';
  $('#summary').textContent = repo.files.length + (pro ? ' - в индексе ' : ' - выбрано ') + repo.staged.size;
  $('#files').innerHTML =
    repo.files
      .map((id, i) => {
        const staged = repo.staged.has(id);
        return `<div class="row${i === repo.file ? ' selected' : ''}">${button('stage-' + i, staged ? '[x]' : '[ ]', staged ? 'ok' : 'muted')}<b class="${id === 1 ? 'ok' : 'warn'}">${id === 1 ? 'A' : 'M'}</b>${button('file-' + i, files[id][0], 'clip')}</div>`;
      })
      .join('') || '<p class="empty">✓ Рабочая копия чистая</p>';
  $('#stage').innerHTML =
    button('all', repo.files.length && repo.files.length === repo.staged.size ? 'Снять все' : 'Выбрать все') +
    button('save', 'Коммит - ' + repo.staged.size, 'primary');
}
function renderDiff() {
  if (comparing() || repo.source === 'log') return renderRevision();
  $('#diff').scrollTop = 0;
  $('#diff').scrollLeft = 0;
  const id = repo.files[repo.file];
  if (id === undefined) {
    $('#path').textContent = '';
    $('#diff').textContent = '  Нет изменений';
    $('#hint').innerHTML = button('focus-2', 'Перейти к истории');
    return;
  }
  const [path, start, lines] = files[id];
  const plus = lines.filter((s) => s.startsWith('+')).length;
  const minus = lines.filter((s) => s.startsWith('-')).length;
  $('#path').textContent = path;
  let old = start,
    next = start;
  $('#diff').innerHTML =
    `<div class="alt">@@ -${id === 1 ? 0 : start},${lines.length - plus} +${start},${lines.length - minus} @@   ${repo.staged.has(id) ? 'INDEX' : 'WORKTREE'}</div>` +
    lines
      .map((line) => {
        const cls = line[0] === '+' ? 'ok' : line[0] === '-' ? 'del' : '';
        return `<div class="${cls}"><small>${cls === 'ok' ? '' : old++}</small><small>${cls === 'del' ? '' : next++}</small>${escapeText(line)}</div>`;
      })
      .join('');
  const status = repo.staged.has(id) ? (pro ? 'В индексе' : 'Выбран') : 'В рабочей копии';
  const stage = repo.staged.has(id) ? (pro ? 'Снять из индекса' : 'Снять') : pro ? 'В индекс' : 'Выбрать';
  $('#hint').innerHTML =
    `<span><b class="ok">+${plus}</b> <b class="del">−${minus}</b></span><span class="clip muted">${status}</span>` +
    button('stage-' + repo.file, stage, 'ok') +
    button('zoom', document.body.classList.contains('zoom') ? 'Esc Назад' : 'Z Развернуть');
}
const commands = [
  ['/', 'find', 'Найти'],
  ['Space', 'stage', 'Индекс'],
  ['C', 'save', 'Коммит'],
  ['P', 'push', 'Push'],
  ['F', 'flow', 'Git Flow'],
  ['R', 'review', 'PR / MR'],
  ['Y', 'pick', 'Cherry-pick'],
  ['?', 'help', 'Клавиши'],
];
function render() {
  if (comparing()) repo.comparison = RevisionStore.compare(repo.a.tree, repo.b.tree);
  $('header a').href = RevisionStore.link(
    'index',
    repo.path,
    comparing() ? [repo.a.hash, repo.b.hash] : [],
    repo.comparison?.[repo.patch]?.path,
  );
  $('header a').hidden = !sampleProjects.some(([path]) => path === repo.path);
  $('button[data-action=server]').dataset.tip = repo.remote || 'Настроить публикацию';

  $('#location').innerHTML =
    `<b>${escapeText(displayPath(repo))}</b><br>└─ <span class="ok">${escapeText(repo.branch)}</span>`;
  $('#mode').textContent = pro ? 'Профи ⇄' : 'Лёгкий ⇄';
  $('.activity').innerHTML =
    `Коммиты - 21 день<b>${'▂▁▅▆▃▄▆▇▂▁▃▂▅▃▁▂▇▆▃▄▅▂▁▅▆▃▄▆▇▂▁▃'.slice(repos.indexOf(repo), repos.indexOf(repo) + 21)}</b>`;
  $('nav').innerHTML = (
    comparing()
      ? [
          ['H', 'query', 'История'],
          ['A', 'pinA', 'Начало'],
          ['B', 'pinB', 'Конец'],
          ['X', 'swap', 'Поменять'],
          ['Z', 'zoom', 'Развернуть'],
          ['Esc', 'clear', 'Выйти'],
        ]
      : commands
  )
    .filter(([key]) => pro || !['Space', 'Y'].includes(key))
    .map(([key, id, label]) => button(id, `<kbd>${key}</kbd> ${label}`))
    .join('');
  renderTree();
  renderHistory();
  renderFiles();
  renderDiff();
  mark(panel);
  document
    .querySelectorAll('#files button[data-action^="stage"]')
    .forEach((el, i) => el.setAttribute('aria-label', 'Переключить индекс ' + files[repo.files[i]][0]));
}
function mark(n) {
  panel = n;
  document.querySelectorAll('main>section').forEach((el, i) => el.classList.toggle('active', i + 1 === n));
}
function focusPanel(n) {
  mark(n);
  if (n === 2 || n === 3) {
    repo.source = n === 2 ? 'log' : 'files';
    renderDiff();
  }
  const el = document.querySelector('section.active');
  const target =
    el.querySelector('.selected button.commit, .selected button.clip, button.selected, #diff') ||
    el.querySelector('input, button');
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'nearest' });
}

function modal(title, content, accept, callback) {
  const form = dialog.querySelector('form');
  form.innerHTML = `<h3>${title}</h3>${content}<div id="error" role="alert" class="del"></div><div class="bottom">${button('cancel', 'Закрыть - Esc')}${accept ? `<button class="primary">${accept}</button>` : ''}</div>`;
  form.onsubmit = (e) => {
    e.preventDefault();
    const error = callback?.(new FormData(form));
    if (error) {
      $('#error').textContent = error;
      return;
    }
    dialog.close();
    render();
  };
  if (!dialog.open) dialog.showModal();
  form.querySelector('input,select,button')?.focus();
}
const field = (label, value) =>
  `<label>${label}<input required maxlength="100" name="value" value="${escapeText(value)}"></label>`;
function addCommit(title, tree) {
  const parent = repo.log[0];
  if (parent) parent.ref = '';
  repo.a = repo.b = null;
  repo.query = '';
  repo.log.unshift({
    hash: (0xab31cd0 + serial++).toString(16),
    title,
    author: 5,
    age: 'сейчас',
    parents: parent ? [parent.hash] : [],
    tree,
    lane: 0,
    ref: repo.branch,
  });
  repo.commit = 0;
  repo.patch = 0;
  repo.source = 'log';
  repo.ahead++;
  panel = 2;
  $('#commits').scrollTop = 0;
  message('Демо - Создан коммит ' + repo.log[0].hash);
}
function save() {
  const selected = [...repo.staged];
  if (!selected.length) return message('Выберите файлы для коммита клавишей Space или кнопкой [ ]');
  modal(
    'Коммит - ' + escapeText(repo.branch),
    `<p>${selected.map((id) => files[id][0]).join('<br>')}</p>${field('Сообщение', repo.draft)}`,
    'Создать коммит',
    (data) => {
      const title = data.get('value').trim();
      if (!title) return 'Введите сообщение';
      const tree = { ...repo.log[0]?.tree };
      for (const id of selected) {
        const [path, , lines] = files[id];
        tree[path] = lines.filter((line) => !line.startsWith('-')).map((line) => line.slice(1));
      }
      addCommit(title, tree);
      repo.files = repo.files.filter((id) => !repo.staged.has(id));
      repo.staged.clear();
      repo.file = 0;
      repo.draft = '';
    },
  );
  dialog.querySelector('form input').oninput = (e) => (repo.draft = e.target.value);
}
function flow() {
  modal(
    'Git Flow - новая ветка',
    `<label>Сценарий<select name="kind"><option value="feature">Feature - от develop</option><option value="release">Release - от develop</option><option value="hotfix">Hotfix - от main</option></select></label>${field('Имя или версия', 'session-timeout')}<p class="muted" id="route"></p><p>Демо сохранит изменения в рабочей копии.</p>`,
    'Начать',
    (data) => {
      const value = data.get('value').trim();
      if (
        !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value) ||
        value.includes('..') ||
        value.endsWith('.') ||
        value.endsWith('.lock')
      )
        return 'Введите корректное имя ветки без префикса';
      const branch = data.get('kind') + '/' + value;
      if (repo.branches.has(branch)) return 'Такая ветка уже существует';
      repo.branches.add(branch);
      repo.branch = branch;
      if (repo.log[0]) repo.log[0].ref = branch;
      repo.ahead = 0;
      message('Демо - Создана ветка ' + branch);
    },
  );
  const kind = dialog.querySelector('form select');
  kind.onchange = () => {
    dialog.querySelector('form input').value = {
      feature: 'session-timeout',
      release: '2.5.0',
      hotfix: '2.4.1',
    }[kind.value];
    $('#route').textContent =
      kind.value === 'feature' ? 'develop -> feature -> develop' : 'Выпуск -> main + тег -> develop';
  };
  kind.onchange();
}
function review() {
  const target = repo.branch === 'develop' || /^(release|hotfix)\//.test(repo.branch) ? 'main' : 'develop';
  const route = repo.branch + ' -> ' + target;
  const list = repo.requests
    .map(
      (r) =>
        `<p><b>#${r.id}</b> ${escapeText(r.title)}<br><small>${escapeText(r.route)} - Открыт</small></p>`,
    )
    .join('');
  const exists = repo.requests.some((r) => r.route === route);
  modal(
    'PR / MR - ' + escapeText(repo.name),
    list +
      (exists
        ? ''
        : `<p class="ok">${escapeText(route)}</p>${field('Заголовок', repo.log[0]?.title ?? repo.branch)}<p>Демо - Ветка будет отправлена в origin. Незакоммиченные правки останутся локально.</p>`),
    exists ? null : 'Создать запрос',
    (data) => {
      const title = data.get('value').trim();
      if (!title) return 'Введите заголовок';
      const id = 142 + repo.requests.length;
      repo.requests.push({ id, title, route });
      repo.ahead = 0;
      message('Демо - Запрос #' + id + ' открыт');
    },
  );
}
function pick() {
  const source = currentCommit();
  if (!source) return message('Нет коммита для переноса');
  modal(
    'Cherry-pick',
    `<p>${escapeText(source.hash)} - ${escapeText(source.title)}</p><p>Куда -> ${escapeText(repo.branch)}</p><p class="muted">Демо заменяет затронутые файлы выбранной версией. Конфликты не проверяются.</p>`,
    'Смоделировать',
    () => {
      const tree = { ...repo.log[0].tree };
      for (const p of compareCommit(source)) {
        if (p.deleted) delete tree[p.path];
        else tree[p.path] = source.tree[p.path];
      }
      addCommit(source.title, tree);
    },
  );
}
function action(key) {
  const [op, index] = key.split('-');
  const i = Number(index);
  if (comparing() && ['save', 'stage', 'all', 'file', 'pick', 'push', 'flow', 'review'].includes(op))
    return message('Esc - Закройте сравнение перед изменением рабочей копии');
  switch (op) {
    case 'init':
      return startSetup(false, { paths: repos.flatMap((r) => [displayPath(r), 'D:/Work/' + r.path]) });
    case 'server':
      return startSetup(true, { name: repo.name, path: repo.path, branch: repo.branch, remote: repo.remote });
    case 'query':
      mark(2);
      $('#commitQuery').focus();
      return $('#commitQuery').select();
    case 'resetQuery':
      repo.query = '';
      panel = 2;
      break;
    case 'pin':
    case 'pinA':
    case 'pinB':
      selectPair(op, index === undefined ? repo.commit : i);
      break;
    case 'swap':
      if (!comparing()) return;
      {
        const path = repo.comparison[repo.patch]?.path;
        [repo.a, repo.b] = [repo.b, repo.a];
        repo.patch = Math.max(
          0,
          RevisionStore.compare(repo.a.tree, repo.b.tree).findIndex((p) => p.path === path),
        );
        message('A -> B - Направление изменено');
      }
      break;
    case 'clear':
      document.body.classList.remove('zoom');
      clearPair();
      break;
    case 'zoom': {
      const zoomed = document.body.classList.toggle('zoom');
      const toggle = $('#hint [data-action="zoom"]');
      if (toggle) toggle.textContent = zoomed ? 'Esc Назад' : 'Z Развернуть';
      return focusPanel(4);
    }
    case 'nextPatch': {
      const count = comparing() ? repo.comparison.length : compareCommit(currentCommit()).length;
      if (!count) return;
      repo.patch = (repo.patch + 1) % count;
      panel = 4;
      break;
    }
    case 'cancel':
      return dialog.close();
    case 'focus':
      return focusPanel(i);
    case 'find':
      mark(1);
      $('#search').focus();
      return $('#search').select();
    case 'repo':
      repo = repos[i];
      panel = 1;
      message(displayPath(repo));
      break;
    case 'commit':
      repo.commit = i;
      if (!comparing()) repo.patch = 0;
      repo.source = 'log';
      panel = 2;
      break;
    case 'patch':
      repo.patch = i;
      panel = 3;
      break;
    case 'file':
      repo.file = i;
      repo.source = 'files';
      panel = 3;
      break;
    case 'stage': {
      if (!repo.files.length) return message('Нет изменений');
      if (index !== undefined) repo.file = i;
      const id = repo.files[repo.file];
      if (repo.staged.has(id)) repo.staged.delete(id);
      else repo.staged.add(id);
      repo.source = 'files';
      panel = 3;
      break;
    }
    case 'all':
      repo.staged = new Set(repo.files.length === repo.staged.size ? [] : repo.files);
      repo.source = 'files';
      panel = 3;
      break;
    case 'save':
      return save();
    case 'push':
      if (repo.remote === '') return action('server');
      return modal(
        'Push',
        `<p>${escapeText(repo.branch)} -> origin</p><p>Коммитов к отправке - ${repo.ahead}</p>`,
        repo.ahead ? 'Отправить' : null,
        () => {
          repo.ahead = 0;
          message('Демо - Ветка синхронизирована');
        },
      );
    case 'flow':
      return flow();
    case 'review':
      if (repo.remote === '') return action('server');
      return review();
    case 'pick':
      return pick();
    case 'help':
      return modal(
        'Клавиши',
        '<p>1–4 - выбрать панель<br>↑ ↓ - перейти по списку<br>/ - поиск по всем папкам<br>Enter - первый результат поиска<br>H - поиск по истории<br>A и B - установить границы сравнения<br>X - сменить направление - Z - развернуть diff<br>→ - следующий файл сравнения<br>Space - добавить файл в индекс или снять<br>C - коммит - P - push<br>F - Git Flow - R - PR / MR<br>Y - cherry-pick выбранного коммита<br>Esc - закрыть диалог или сбросить поиск</p><small>Тестовые данные. Перезагрузка сбрасывает сессию.</small>',
      );
  }
  render();
  focusPanel(panel);
}
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (target) {
    const key = target.dataset.action;
    if ((e.ctrlKey || e.metaKey) && key.startsWith('commit-')) return action(key.replace('commit-', 'pin-'));
    action(key);
  }
});
$('#search').oninput = renderTree;
$('#search').onfocus = () => mark(1);
$('#diff').onfocus = () => mark(4);
$('#theme').onchange = (e) => (document.documentElement.dataset.theme = e.target.value);
$('#mode').onclick = () => {
  pro = !pro;
  render();
  message(
    pro ? 'Профи - Расширенные команды' : 'Лёгкий - Выберите файлы, сделайте коммит и откройте PR / MR',
  );
};
$('#commitQuery').onfocus = () => mark(2);
$('#commitQuery').oninput = (e) => {
  repo.query = e.target.value;
  const found = selectedCommits();
  if (found.length && !found.includes(currentCommit())) {
    repo.commit = repo.log.indexOf(found[0]);
    if (!comparing()) {
      repo.patch = 0;
      repo.source = 'log';
      renderDiff();
    }
  }
  renderHistory();
};
document.addEventListener('keydown', (e) => {
  if (
    document.getElementById('egit-setup') ||
    document.querySelector('dialog[open]') ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches('select,textarea')
  )
    return;
  const zoom = document.body.classList.contains('zoom');
  if (e.key === 'Escape') {
    if (zoom) return action('zoom');
    if (e.target.id === 'commitQuery') {
      e.preventDefault();
      return action('resetQuery');
    }
    if (e.target.id === 'search') {
      $('#search').value = '';
      renderTree();
      return focusPanel(1);
    }
    if (comparing() || repo.a || repo.b) return action('clear');
    if (repo.query) return action('resetQuery');
    $('#search').value = '';
    renderTree();
    return focusPanel(1);
  }
  if (e.target.matches('input')) {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.target.id === 'commitQuery') {
        const first = selectedCommits()[0];
        if (first) action('commit-' + repo.log.indexOf(first));
      } else {
        const first = visibleRepos()[0];
        if (first) action('repo-' + repos.indexOf(first));
      }
    }
    return;
  }
  if (e.code === 'KeyZ') {
    e.preventDefault();
    return action('zoom');
  }
  if (e.key === 'ArrowRight' && (comparing() || repo.source === 'log')) {
    e.preventDefault();
    return action('nextPatch');
  }
  if (e.code === 'KeyX' && comparing()) {
    e.preventDefault();
    return action('swap');
  }
  if (zoom) return;
  if (e.code === 'KeyH') {
    e.preventDefault();
    return action('query');
  }
  if (['KeyA', 'KeyB'].includes(e.code)) {
    e.preventDefault();
    return action('pin' + e.code.at(-1));
  }
  if (/^[1-4]$/.test(e.key)) return focusPanel(Number(e.key));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (panel === 4) return;
    e.preventDefault();
    const rows = [visibleRepos(), selectedCommits(), comparing() ? repo.comparison : repo.files][panel - 1];
    if (!rows.length) return;
    const current = [rows.indexOf(repo), rows.indexOf(currentCommit()), comparing() ? repo.patch : repo.file][
      panel - 1
    ];
    const next = Math.max(0, Math.min(rows.length - 1, current + (e.key === 'ArrowDown' ? 1 : -1)));
    if (panel === 1) return action('repo-' + repos.indexOf(rows[next]));
    if (panel === 2) return action('commit-' + repo.log.indexOf(rows[next]));
    return action((comparing() ? 'patch-' : 'file-') + next);
  }
  if (e.key === ' ' && panel === 2 && e.target.matches('button.commit')) {
    e.preventDefault();
    return action('pin');
  }
  const key = e.key === '?' ? '?' : e.code === 'Slash' ? '/' : e.code.replace('Key', '');
  const command = commands.find((c) => c[0] === key);
  if (command) {
    e.preventDefault();
    action(command[1]);
  }
});
window.addEventListener('egit-project', (e) => {
  const { path, name, branch, remote, tree, hash, title, author } = e.detail;
  repo = {
    path,
    name,
    branch,
    remote: remote || '',
    files: [],
    ahead: remote || !hash ? 0 : 1,
    staged: new Set(),
    log: hash
      ? [
          {
            hash,
            title,
            tree,
            author: 5,
            authorName: author,
            age: 'сейчас',
            ref: branch,
            lane: 0,
            parents: [],
          },
        ]
      : [],
    query: '',
    a: null,
    b: null,
    source: 'log',
    file: 0,
    patch: 0,
    commit: 0,
    draft: '',
    requests: [],
    branches: new Set([branch]),
  };
  repos.push(repo);
  $('#search').value = '';
  panel = 2;
  render();
  focusPanel(panel);
  message('Демо - ' + path + (remote ? ' -> ' + remote : ' - локальный Git'));
});
window.addEventListener('egit-remote', (e) => {
  repo.remote = e.detail.remote;
  repo.ahead = 0;
  render();
  message('Демо - origin -> ' + repo.remote);
});
const clock = () => ($('time').textContent = new Date().toLocaleTimeString('ru-RU'));
clock();
setInterval(clock, 1000);
render();
