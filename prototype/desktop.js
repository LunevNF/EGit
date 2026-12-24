const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const paths = {
  tree: 'M3 3h7v5H3zM6 8v11h7M6 12h7M13 10h8v4h-8zM13 17h8v4h-8z',
  swap: 'M3 8h17l-4-4M21 16H4l4 4',
  server: 'M3 3h18v7H3zM3 14h18v7H3zM7 6.5h1M7 17.5h1',
  split: 'M3 4h18v16H3zM12 4v16',
  inline: 'M3 4h18v16H3zM3 12h18',
  prev: 'M6 15l6-6 6 6',
  next: 'M6 9l6 6 6-6',
  back: 'M20 12H4m7-7-7 7 7 7',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  wrap: 'M3 6h18M3 12h14a3 3 0 0 1 0 6h-5m3-3-3 3 3 3M3 18h4',
  edit: 'M3 5h10M3 11h7M3 17h4M10 21l1-5L20 7l3 3-9 9z',

  commands: 'M9 9H6a3 3 0 1 1 3-3v12a3 3 0 1 1-3-3h12a3 3 0 1 1-3 3V6a3 3 0 1 1 3 3H9',
  search: 'M18 18l4 4 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  terminal: 'M4 5l7 7-7 7M13 19h8',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  branch: 'M6 3v12M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 9q0 7-9 8',
  box: 'M3 6l9-4 9 4v12l-9 4-9-4zM3 6l9 5 9-5M12 11v11',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  mouse: 'M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0zM12 3v6',
  spark: 'M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3M19 2v6m-3-3h6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  folder: 'M2 5h8l2 3h10v12H2z',
  plus: 'M5 12h14M12 5v14',
  down: 'M6 9l6 6 6-6',
  up: 'M12 18V3m-6 6 6-6 6 6M4 17v4h16v-4',
  pull: 'M12 3v14m-6-6 6 6 6-6M4 17v4h16v-4',
  file: 'M5 2h10l4 4v16H5zM9 12h6m-6 4h6',
  pr: 'M6 8a3 3 0 1 1 0-6 3 3 0 1 1 0 6v8a3 3 0 1 1 0 6 3 3 0 1 1 0-6M18 16a3 3 0 1 1 0 6 3 3 0 1 1 0-6V9q0-4-5-4m3-3-3 3 3 3',
  tag: 'M3 3h9l10 10-9 9L3 12zM8 8h.1',
  check: 'M3 13l6 6L21 5',
  close: 'M5 5l14 14M19 5 5 19',
  graph: 'M4 4v16M4 10q0 4 6 4h4q5 0 5 6M19 4v4q0 3-4 3',
  sync: 'M3 11a9 9 0 0 1 16-5l2 3m0-6v6h-6M21 13A9 9 0 0 1 5 18l-2-3m0 6v-6h6',
};
const icon = (name, size = 17) =>
  name
    ? `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
    : '';
document
  .querySelectorAll('[data-icon]')
  .forEach((n) => n.insertAdjacentHTML('afterbegin', icon(n.dataset.icon)));
const btn = (id, label, i = '', cl = '') =>
  `<button data-do="${id}" class="${cl}">${icon(i)}${label}</button>`;
const colors = ['a', 'blue', 'purple', 'gold', 'red'];
const tone = (i) => 'style="--c:var(--' + colors[i % 5] + ')"';
const people = ['Алексей Ким', 'Мария Орлова', 'Денис Котов', 'Ирина Ли', 'Олег Серов'];
const avatar = (i, name = people[i]) =>
  `<span class="avatar" ${tone(i)} title="${esc(name)}">${esc(
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0])
      .join(''),
  )}</span>`;
const tag = (s, i = 0) =>
  `<span class="tag" ${tone(i)}>${icon('branch', 12)}<span class="ell">${esc(s)}</span></span>`;
const projects = sampleProjects.map(([path, branch, changes]) => ({
  name: path.split('/').at(-1),
  path: '~/' + path,
  branch,
  changes,
}));
const tabs = [
  ['history', 'История', 'clock'],
  ['changes', 'Изменения', 'file'],
  ['branches', 'Ветки', 'branch'],
  ['reviews', 'PR / MR', 'pr'],
  ['flow', 'Git Flow', 'graph'],
];
const states = new Map();
const catalogStart = new URLSearchParams(location.search).get('view') === 'catalog';
let repo = catalogStart && !requestedPath
    ? projects.findIndex(project => project.path === '~/Demo/Cinema/backend')
    : initialProject,
  pro = true,
  view = projects[repo].changes ? 'changes' : 'history',
  state,
  filter = '',
  timer;
const dialog = $('dialog');
function activate(id) {
  repo = id;
  if (!states.has(id))
    states.set(id, {
      commit: 0,
      pair: [],
      scope: '',
      remote: projects[id].remote || '',
      base: projects[id].initial ? [projects[id].initial] : RevisionStore.history(projects[id].branch),
      currentFiles: new Map(),
      collapsed: new Set(),
      file: 0,
      branch: projects[id].branch,
      staged: new Set(),
      dirty: [0, 1, 2, 3].slice(0, projects[id].changes ?? 0),
      ahead: id === 0 ? 2 : 0,
      log: [],
      extra: [],
      refs: [],
      reviews: [],
      draft: '',
    });
  state = states.get(id);
  filter = '';
}
activate(repo);
const initialPair = RevisionStore.restore(state.base);
if (catalogStart) {
  view = 'catalog';
} else if (initialPair) {
  state.pair = [initialPair.a.hash, initialPair.b.hash];
  state.commit = state.base.indexOf(initialPair.b);
  view = 'pair';
  state.file = initialPair.index;
}
function toast(msg) {
  $('#toast').textContent = msg;
  $('#toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('#toast').hidden = true), 3200);
}
function modal(title, content) {
  dialog.innerHTML =
    '<div class="block"><div class="row"><h2 id="modalTitle">' +
    title +
    '</h2><div class="spacer"></div>' +
    btn('close', 'Закрыть', 'close') +
    '</div>' +
    content +
    '</div>';
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('input,textarea,select')?.focus();
}
const projectIcon = (i) =>
  `<span class="badge" ${tone(i)}>${esc(projects[i].name.slice(0, 1).toUpperCase())}</span>`;
function sidebar() {
  const p = projects[repo];
  const selected = ['revision', 'pair'].includes(view) ? 'history' : view === 'reviewDiff' ? 'reviews' : view;
  const nav = [
    ['changes', 'Правки', 'edit'],
    ['history', 'История', 'clock'],
    ['branches', 'Ветки', 'branch'],
    ['reviews', 'PR / MR', 'pr'],
    ['flow', 'Git Flow', 'graph'],
  ];
  $('#side').innerHTML =
    btn('catalog', 'Проекты', 'grid', view === 'catalog' ? 'on' : '') +
    '<hr>' +
    (p.kind
      ? ''
      : nav
          .filter(([id]) => pro || id !== 'branches')
          .map(([id, title, ic]) => btn(id, title, ic, id === selected ? 'on' : ''))
          .join('')) +
    '<div style="margin-top:auto"></div>' +
    (p.kind ? '' : btn('server', 'Сервер', 'server')) +
    btn('init', 'Создать Git', 'plus');
  $('#context').innerHTML =
    btn('switchProject', '<strong class="ell">' + esc(p.name) + '</strong>' + icon('down', 13), 'box') +
    (p.kind
      ? ''
      : btn('branches', '<span class="ell">' + esc(state.branch) + '</span>' + icon('down', 13), 'branch') +
        symbol('new', 'Новая ветка', 'plus'));
  $('#context').title = p.path;
  $('#sync').innerHTML = p.kind
    ? ''
    : btn('pull', 'Pull', 'pull') + btn('push', 'Push: ' + state.ahead, 'up');
  $('footer span').textContent = 'Демо: ' + p.path;
}
function render() {
  if (!['changes', 'revision', 'pair', 'reviewDiff'].includes(view)) editorOptions.focus = false;
  document.body.classList.toggle('focus', editorOptions.focus);
  $('#top').innerHTML = '';
  $('#historyBar').replaceChildren();

  sidebar();
  for (const key of ['easy', 'pro'])
    $('[data-do=' + key + ']').classList.toggle('on', pro === (key === 'pro'));
  const p = projects[repo];
  const tui = $('header a');
  tui.href = p.kind || p.initial ? 'terminal.html' : projectUrl('terminal', sampleProjects[repo][0]);
  tui.hidden = Boolean(p.initial);
  tui.title = p.kind ? 'Открыть демо TUI' : 'Открыть проект в TUI';
  const body = $('#body');
  body.className = 'full';
  if (view === 'catalog') {
    catalog();
    return;
  }
  if (p.kind) {
    $('#top').innerHTML =
      '<div class="block"><h1>' +
      esc(p.name) +
      '</h1><p style="overflow-wrap:anywhere">' +
      esc(p.path) +
      '</p></div>';
    body.innerHTML =
      '<div class="block"><h2>Локальный снимок - ' +
      esc(p.kind) +
      '</h2>' +
      tag(p.branch) +
      '<p>В снимке есть только путь, тип и HEAD. История и изменения не загружены.</p>' +
      btn('catalog', 'Вернуться к списку', 'grid', 'outline') +
      '</div>';
    return;
  }
  if (!pro) {
    const step = state.dirty.length
      ? ['changes', 'Подготовить изменения']
      : state.ahead
        ? ['push', 'Отправить коммиты']
        : ['reviewNew', 'Открыть PR / MR'];
    $('#top').insertAdjacentHTML(
      'beforeend',
      '<div class="tools nextSteps" style="padding-left:0"><b>Следующий шаг</b>' +
        btn(step[0], step[1], 'check', 'outline') +
        btn('flow', 'Задача или релиз', 'graph') +
        '</div>',
    );
  }
  if (view === 'history') {
    historyView();
    if (state.graphScroll != null) {
      $('.scroll').scrollTop = state.graphScroll;
      state.graphScroll = null;
    }
    const active = $('#rows .on');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }
  if (['changes', 'revision', 'pair', 'reviewDiff'].includes(view)) openEditor();
  if (view === 'branches') branches();
  if (view === 'reviews') reviews();
  if (view === 'flow') flow();
}
function matches(p, q, i) {
  const data = [p.name, p.path, states.get(i)?.branch ?? p.branch, p.kind]
    .join(' ')
    .toLowerCase()
    .replaceAll('\\', '/');
  return q
    .trim()
    .toLowerCase()
    .replaceAll('\\', '/')
    .split(/\s+/)
    .every((w) => data.includes(w));
}
function results(q, group) {
  const actions = [
    ['catalog', 'Все проекты', 'grid'],
    ['import', 'Импорт каталога', 'plus'],
    ['init', 'Создать Git', 'plus'],
    ['server', 'Настроить сервер', 'server'],
    ...tabs,
    ['new', 'Новая ветка', 'branch'],
    ['ai', 'Помощник ИИ', 'spark'],
  ];
  const commandList = !group
    ? (projects[repo].kind ? actions.slice(0, 2) : actions)
        .filter(([key, name]) => (name + ' ' + key).toLowerCase().includes(q.toLowerCase()))
        .map((a) => btn(...a))
        .join('')
    : '';
  const list = projects
    .map((p, i) =>
      (!group || group.items.includes(p)) && matches(p, q, i)
        ? btn(
            'repo:' + i,
            projectIcon(i) +
              '<span><b>' +
              esc(p.name) +
              '</b> ' +
              tag(states.get(i)?.branch ?? p.branch, 1) +
              '<br><small>' +
              esc(p.path) +
              (p.kind ? ' (' + esc(p.kind) + ')' : '') +
              '</small></span>',
          )
        : '',
    )
    .join('');
  return (
    (q ? list + commandList : commandList + list) ||
    '<p class="empty">Ничего не найдено. Попробуйте часть пути или имени ветки.</p>'
  );
}
function quickSwitch(scoped) {
  const group = scoped && window.currentProjectGroup(demoCatalog.root, projects, projects[repo].path, demoCatalog.selected);
  modal(group ? esc(group.path) : 'Быстрый переход', searchBox +
    (group ? btn('catalog', 'Все проекты', 'tree') : ''));
  const paint = () => { $('#results').innerHTML = results($('#paletteQuery').value, group); };
  paint();
  $('#paletteQuery').oninput = paint;
  $('#paletteQuery').onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const first = $('#results button');
      if (first) e.key === 'Enter' ? first.click() : first.focus();
    }
  };
}
const searchBox =
  '<input id="paletteQuery" aria-label="Поиск" placeholder="Имя, ветка, путь"><div class="list" id="results"></div>';
function refs() {
  return [
    ...new Set([
      state.branch,
      ...state.refs,
      projects[repo].branch,
      'develop',
      'main',
      'fix/auth-timeout',
      'release/2.4',
    ]),
  ];
}
function branches() {
  $('#body').innerHTML =
    '<section class="branchPanel"><h2>Локальные ветки</h2><div class="list">' +
    refs()
      .map((r, i) =>
        btn(
          'switch:' + i,
          tag(r, i) +
            (i === 0
              ? '<span class="spacer good">Текущая</span>'
              : '<span class="spacer dim">Перейти →</span>'),
        ),
      )
      .join('') +
    '</div></section>';
}
function reviews() {
  const list = [
    ...state.reviews,
    {
      title: 'Кэш сессий пользователя',
      from: 'feature/session-cache',
      to: 'develop',
      status: 'CI пройден - ожидает ревью',
      type: 'PR',
    },
    { title: 'Валидация токена', from: 'fix/auth-timeout', to: 'main', status: 'CI выполняется', type: 'MR' },
  ];
  $('#body').innerHTML =
    '<div class="tools">' +
    btn('reviewNew', 'Создать PR / MR', 'plus', 'primary') +
    '</div><div class="cards">' +
    list
      .map(
        (r, i) =>
          `<section class="block card"><span class="cap">${r.type} #${42 + list.length - i}</span><h2>${esc(r.title)}</h2><div class="bar">${tag(r.from)} -> ${tag(r.to, 1)}</div><p>${r.status}</p>${btn('review:' + i, 'Посмотреть изменения', 'file', 'outline')}</section>`,
      )
      .join('') +
    '</div>';
  state.visibleReviews = list;
}
const kinds = ['feature', 'release', 'hotfix'];
function flow() {
  $('#body').innerHTML =
    '<div class="flowActions"><h2>Текущая ветка</h2>' +
    tag(state.branch) +
    '<div class="flowCommands">' +
    btn('reviewNew', 'Подготовить PR / MR', 'pr', 'outline') +
    btn('build', 'Сборка и публикация', 'box', 'primary') +
    '</div></div>' +
    '<div class="cards flowCards">' +
    ['Новая задача', 'Подготовить релиз', 'Срочное исправление']
      .map(
        (title, i) =>
          `<section class="block card"><span class="cap">${kinds[i]}</span><h2>${title}</h2><div class="row">${tag(i === 2 ? 'main' : 'develop', 1)} -> ${tag(kinds[i] + '/*', i)}</div><p>${['Разработка в отдельной ветке. Проверка и PR в develop.', 'Стабилизация, PR в main, тег и возврат в develop.', 'Исправление от main, патч-релиз и синхронизация develop.'][i]}</p>${btn('flowStart:' + i, 'Начать', 'plus', 'outline')}</section>`,
      )
      .join('') +
    '</div>';
}
function targets() {
  return (
    '<label>Целевая ветка<select id="target">' +
    refs()
      .slice(1)
      .map((r) => '<option>' + esc(r) + '</option>')
      .join('') +
    '</select></label>'
  );
}
function confirmDemo(title, msg, action, label = 'Подтвердить') {
  modal(
    title,
    '<p class="dim" style="overflow-wrap:anywhere">' +
      esc(projects[repo].path) +
      '</p>' +
      msg +
      btn(action, label, 'check', 'primary') +
      '<small>Только демонстрация - без записи на диск и сетевых запросов</small>',
  );
}
function done(message, next = view) {
  state.log.unshift(message);
  dialog.close();
  view = next;
  render();
  toast('Демо - ' + message);
}
function changeBranch(name) {
  state.refs = [...new Set([state.branch, ...state.refs, name])];
  state.branch = name;
  state.commit = 0;
  state.scope = '';
  state.pair = [];
  filter = '';
  done('Переход на ' + name, 'history');
}
function create(out) {
  const name = $('#name').value.trim();
  if (
    !/^[\p{L}\p{N}_][\p{L}\p{N}._/-]*$/u.test(name) ||
    /[./]$|\.\.|\/\/|\/\.|\.lock(?:\/|$)/.test(name) ||
    refs().includes(name)
  ) {
    $('#error').textContent = 'Укажите новое корректное имя ветки';
    return;
  }
  changeBranch(name);
  if (out) dispatch('reviewNew');
}
function importData() {
  modal(
    'Импорт каталога',
    '<p>Выберите JSON из tools/discover.py. Импортируются только имена, пути, типы и ветки. История и операции остаются демонстрационными.</p><input id="json" aria-label="Файл JSON" type="file" accept=".json"><span id="error" role="alert"></span>',
  );
  $('#json').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const error = $('#error');
    try {
      if (file.size > 5000000) throw Error();
      const list = JSON.parse(await file.text());
      if (
        !Array.isArray(list) ||
        !list.every(
          (p) =>
            p && ['name', 'branch', 'kind', 'path'].every((k) => typeof p[k] === 'string' && p[k].length),
        )
      )
        throw Error();
      if (!dialog.open || !error.isConnected) return;
      const paths = new Set(projects.map((p) => p.path));
      let added = 0;
      for (const { name, branch, kind, path } of list)
        if (!paths.has(path)) {
          projects.push({ name, branch, kind, path });
          paths.add(path);
          added++;
        }
      dialog.close();
      resetCatalog('~', '@outside');
      view = 'catalog';
      render();
      toast('Добавлено проектов - ' + added);
    } catch {
      error.textContent = 'Нужен JSON-массив discover.py до 5 МБ. Проверьте формат и повторите выбор.';
    }
  };
}
function dispatch(id) {
  const [key, value] = id.split(':'),
    i = Number(value);
  const c = entries()[state.commit];
  if (
    dialog.open &&
    ['repo', 'catalog', 'history', 'changes', 'branches', 'reviews', 'flow', 'commit'].includes(key)
  )
    dialog.close();
  if (dialog.open && ['new', 'ai'].includes(key)) dialog.close();
  if (tabs.some((t) => t[0] === key) || key === 'catalog') {
    if (key === 'history' && view === 'pair') state.file = state.beforePair ?? 0;
    if (key === 'changes') state.file = state.currentFiles.get('changes') ?? 0;
    view = key;
    render();
    return;
  }
  switch (key) {
    case 'init':
      dialog.close();
      startSetup(false, { paths: projects.map((p) => p.path) });
      break;
    case 'server':
      dialog.close();
      startSetup(true, {
        name: projects[repo].name,
        path: projects[repo].path,
        branch: state.branch,
        remote: state.remote,
      });
      break;
    case 'pin':
      pin(i);
      break;
    case 'reverse':
      state.pair.reverse();
      if (view === 'pair') openPair(true);
      else drawRows();
      break;
    case 'compare':
      openPair();
      break;
    case 'clearPair':
      state.pair = [];
      drawRows();
      break;
    case 'locate':
      state.commit = entries().findIndex((c) => c.hash === value);
      filter = '';
      state.scope = '';
      render();
      break;
    case 'split':
    case 'inline':
    case 'wrap':
    case 'focus':
    case 'prevBlock':
    case 'nextBlock':
    case 'nextFile':
    case 'previousFile':
    case 'toggle':
      editorAction(key);
      break;
    case 'close':
      dialog.close();
      break;
    case 'easy':
    case 'pro':
      pro = key === 'pro';
      if (!pro && view === 'branches') view = 'history';
      render();
      break;
    case 'theme':
      document.documentElement.classList.toggle('light');
      break;
    case 'repo':
      editorOptions.focus = false;
      activate(i);
      state.file = state.currentFiles.get('changes') ?? 0;
      view = state.dirty.length ? 'changes' : 'history';
      render();
      break;
    case 'search':
    case 'switchProject':
      quickSwitch(key === 'switchProject');
      break;
    case 'import':
      importData();
      break;
    case 'commit':
      state.commit = i;
      if (view !== 'history' || !$('#rows [data-do="commit:' + i + '"]')) {
        filter = '';
        view = 'revision';
        render();
        break;
      }
      document.querySelectorAll('.entry').forEach((n) => {
        const current = n.dataset.do === id;
        n.classList.toggle('on', current);
        n.closest('.logRow').classList.toggle('current', current);
      });
      detail();
      if (innerWidth <= 820) $('#details').scrollIntoView();
      break;
    case 'file':
      state.file = i;
      if (view === 'history') {
        state.graphScroll = $('.scroll').scrollTop;
        view = 'revision';
        render();
      } else openEditor();
      break;
    case 'fileHistory': {
      const path = patches[state.file].path;
      const matches = entries()
        .map((item, n) =>
          commitDiff(item).some((p) => p.path === path)
            ? btn('atFile:' + n, '<code>' + esc(item.hash) + '</code>' + esc(item.title))
            : '',
        )
        .join('');
      modal(
        esc(path),
        '<div class="list">' + (matches || '<p>Файл ещё не добавлен в историю.</p>') + '</div>',
      );
      break;
    }
    case 'atFile': {
      const path = patches[state.file].path;
      dialog.close();
      state.commit = i;
      state.file = commitDiff(entries()[i]).findIndex((p) => p.path === path);
      state.scope = '';
      filter = '';
      view = 'revision';
      render();
      break;
    }
    case 'reset':
      state.scope = '';
      filter = '';
      render();
      break;
    case 'all':
      state.staged = state.staged.size === state.dirty.length ? new Set() : new Set(state.dirty);
      openEditor();
      break;
    case 'save': {
      if (!state.staged.size || !state.draft.trim()) {
        toast('Выберите файлы и введите сообщение');
        return;
      }
      const head = entries()[0];
      const tree = { ...head.tree };
      for (const id of state.staged) {
        const patch = workingPatches[id];
        tree[patch.path] = patch.rows.filter((row) => row.b !== null).map((row) => row.b);
      }
      state.scope = '';
      state.pair = [];
      state.extra.unshift({
        parents: [head.hash],
        tree,
        title: state.draft,

        lane: 0,
        hash: (0xa25fb12 + state.extra.length).toString(16),
        age: 'сейчас',
        author: 0,
        index: -1,
      });
      state.dirty = state.dirty.filter((f) => !state.staged.has(f));
      state.staged.clear();
      state.draft = '';
      state.ahead++;
      state.commit = 0;
      filter = '';
      done('Коммит создан', 'history');
      break;
    }
    case 'pull':
    case 'push':
      if (projects[repo].initial && !state.remote) {
        dispatch('server');
        break;
      }
      confirmDemo(
        key === 'push' ? 'Отправить коммиты - ' + state.ahead : 'Обновить без слияния',
        tag(state.branch) +
          '<p>' +
          esc(state.remote || 'origin') +
          '</p><p>origin/' +
          esc(state.branch) +
          '</p>',
        'sync:' + key,
      );
      break;
    case 'sync':
      if (value === 'push') state.ahead = 0;
      done(value === 'push' ? 'Изменения отправлены' : 'Ветка актуальна');
      break;
    case 'switch':
      if (i)
        confirmDemo(
          'Сменить ветку',
          tag(state.branch) +
            ' -> ' +
            tag(refs()[i], 1) +
            '<p>Локальные правки останутся в рабочем дереве.</p>',
          'go:' + i,
        );
      break;
    case 'go':
      changeBranch(refs()[i]);
      break;
    case 'pick':
      confirmDemo(
        'Перенести коммит',
        `<code>${c.hash}</code><p>${esc(c.title)}</p>${targets()}<small>В отдельной рабочей копии. Текущая ветка сохранится.</small>`,
        'picked',
        'Cherry-pick',
      );
      break;
    case 'picked':
      done(c.hash + ' перенесён в ' + $('#target').value + ' - отдельная копия');
      break;
    case 'new':
    case 'flowStart': {
      const flow = key === 'flowStart';
      const base = flow ? (i === 2 ? 'main' : 'develop') : state.branch;
      confirmDemo(
        'Создать ветку',
        tag(base) +
          '<label>Имя ветки<input id="name" value="' +
          (flow ? kinds[i] + '/' + ['profile-v2', '2.5.0', '2.3.1'][i] : 'feature/') +
          '"></label><span id="error" role="alert"></span>' +
          (flow ? btn('createPR', 'Создать и перейти к PR', 'pr', 'outline') : ''),
        'create',
        'Создать и перейти',
      );
      break;
    }
    case 'create':
    case 'createPR':
      create(key === 'createPR');
      break;
    case 'reviewNew': {
      const to = /^(release|hotfix)\//.test(state.branch) ? 'main' : 'develop';
      confirmDemo(
        'Новый запрос на слияние',
        tag(state.branch) +
          '<select id="type" aria-label="Платформа"><option>PR - Forgejo</option><option>MR - GitLab</option><option>PR - GitHub</option></select>' +
          targets() +
          '<label>Заголовок<input id="subject" value="' +
          esc(state.branch) +
          '"></label><div id="preview"></div>',
        'submitReview',
        'Создать черновик',
      );
      const t = $('#target');
      if (to !== state.branch) t.value = to;
      t.onchange = () =>
        ($('#preview').innerHTML =
          '<small>Сравнение с ' +
          esc(t.value) +
          ' - демо</small>' +
          totals(t.value === 'main' ? [1, 0] : [0, 1, 2], workingPatches));
      t.onchange();
      break;
    }
    case 'submitReview':
      if (!$('#subject').value.trim()) {
        $('#subject').focus();
        return;
      }
      state.reviews.unshift({
        title: $('#subject').value,
        from: state.branch,
        to: $('#target').value,
        type: $('#type').value,
        status: 'Черновик - CI не запущен',
      });
      done('Создан черновик', 'reviews');
      break;
    case 'review': {
      state.review = state.visibleReviews[i];
      state.file = state.review.to === 'main' ? 1 : 0;
      view = 'reviewDiff';
      render();
      break;
    }
    case 'build':
      confirmDemo(
        'Выпуск всех сборок',
        '<label>Версия<input id="version" value="2.5.0"></label><p>Windows - Setup x64<br>macOS - DMG Apple Silicon / Intel<br>Linux - AppImage и DEB x64</p><p>Тесты -> подпись -> проверка установки -> SHA256SUMS -> Forgejo Releases</p>',
        'built',
        'Собрать и опубликовать - демо',
      );
      break;
    case 'built':
      if (!/^\d+\.\d+\.\d+$/.test($('#version').value)) {
        $('#version').focus();
        return;
      }
      done('Смоделирован выпуск v' + $('#version').value + ' - 5 пакетов');
      break;
    case 'ai':
      if (projects[repo].kind || !state.dirty.length) {
        modal('Помощник ИИ', '<p>Нет доступных изменений. Данные не отправляются.</p>');
        break;
      }
      modal(
        'Помощник ИИ - отключён',
        '<p>Пример подключения. Данные не отправляются.</p><label>Провайдер<select><option>Локальная модель</option><option>OpenAI-совместимый API</option></select></label><p>Контекст - ' +
          state.staged.size +
          ' файлов в индексе</p>' +
          btn('suggest', 'Показать пример сообщения', 'spark', 'outline'),
      );
      break;
    case 'suggest':
      modal(
        'Пример сообщения',
        '<p>Добавлен кэш сессий с настраиваемым TTL</p>' +
          btn('use', 'Вставить в черновик', 'check', 'primary'),
      );
      break;
    case 'use':
      state.draft += (state.draft ? '\n' : '') + 'Добавлен кэш сессий с настраиваемым TTL';
      dispatch('changes');
      break;
    case 'log':
      modal(
        'Операции - ' + esc(projects[repo].name),
        state.log.map((s) => '<p>' + esc(s) + '</p>').join('') || '<p>Действий в этой сессии пока нет.</p>',
      );
      break;
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]');
  if (b?.matches('.entry') && (e.ctrlKey || e.metaKey || e.shiftKey)) {
    if (!state.pair.length && state.commit !== Number(b.dataset.do.split(':')[1]))
      state.pair = [entries()[state.commit].hash];
    pin(Number(b.dataset.do.split(':')[1]));
    return;
  }
  if (b) dispatch(b.dataset.do);
});
document.addEventListener('change', (e) => {
  if (e.target.dataset.stage === undefined) return;
  const id = Number(e.target.dataset.stage);
  state.staged[e.target.checked ? 'add' : 'delete'](id);
  state.file = id;
  openEditor();
  $('input[data-stage="' + id + '"]').focus();
});
document.addEventListener('keydown', (e) => {
  if (document.activeElement?.id === 'egit-setup') return;
  if (
    !dialog.open &&
    view === 'history' &&
    !e.target.matches('input,textarea,select') &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  ) {
    if (['KeyA', 'KeyB'].includes(e.code)) {
      const h = entries()[state.commit].hash;
      state.pair = (e.code === 'KeyA' ? [h, state.pair[1]] : [state.pair[0], h]).filter(
        (v, i, arr) => v && arr.indexOf(v) === i,
      );
      drawRows();
      $('#rows .on')?.focus();
      return;
    }
    if (e.key === 'Enter' && state.pair.length === 2 && e.target.matches('.entry,.choose')) {
      e.preventDefault();
      openPair();
      return;
    }
    if (e.key === 'Escape' && state.pair.length) {
      dispatch('clearPair');
      return;
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
    e.preventDefault();
    dispatch('search');
    return;
  }
  if (e.target.matches('input:not([type=checkbox]),textarea,select')) return;
  if (e.key === 'Escape' && !dialog.open && view !== 'history')
    dispatch(view === 'reviewDiff' ? 'reviews' : 'history');
  if (e.target.matches('.entry,.choose,.list button') && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    const row = e.target.closest('.logRow') || e.target;
    const adjacent = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
    const next = adjacent?.querySelector('.entry') || adjacent;
    next?.focus();
    if (next?.matches('.entry')) next.click();
  }
});
render();

window.addEventListener('egit-project', ({ detail: p }) => {
  const initial = {
    title: p.title,
    hash: p.hash,
    tree: p.tree,
    parents: [],
    lane: 0,
    age: 'сейчас',
    author: 0,
    by: p.author,
    ref: p.branch,
  };
  projects.push({ name: p.name, path: p.path, branch: p.branch, remote: p.remote, initial, changes: 0 });
  activate(projects.length - 1);
  state.ahead = p.remote ? 0 : 1;
  done(p.remote ? 'Первый коммит и отправка на сервер' : 'Создан локальный репозиторий', 'history');
});
window.addEventListener('egit-remote', ({ detail }) => {
  state.remote = detail.remote;
  state.ahead = 0;
  done('Настроен origin - ' + state.remote);
});

const initPath = new URLSearchParams(location.search).get('init');
if (initPath)
  window.addEventListener('DOMContentLoaded', () =>
    startSetup(false, { path: initPath, paths: projects.map((p) => p.path) }),
  );
