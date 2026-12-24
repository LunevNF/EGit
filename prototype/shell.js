'use strict';

const $ = (selector) => document.querySelector(selector);
const paths = {
  branch: 'M6 3v12m0 0a3 3 0 1 0 0 6 3 3 0 1 0 0-6Zm3 3c5 0 9-3 9-9m0 0a3 3 0 1 0 0-6 3 3 0 1 0 0 6Z',
  window: 'M3 4h18v16H3zM3 9h18M9 9v11',
  terminal: 'M3 5l7 7-7 7m9 0h9',
  mouse: 'M5 3l15 11-7 1-4 6Z',
  folder: 'M2 5q0-2 2-2h6l3 3h7q2 0 2 2v10q0 2-2 2H4q-2 0-2-2ZM2 9h20',
  file: 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h6',
  up: 'M12 21V3m-7 7 7-7 7 7',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6',
  scan: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M2 12h20',
  diff: 'M3 7h8M7 3v8m6 6h8M3 21 21 3',
  close: 'M5 5l14 14M5 19 19 5',
  more: 'M5 12h.2M12 12h.2M19 12h.2',
  history: 'M3 12a9 9 0 1 1 2 6M3 6v6h6M12 7v5l4 2',
  lines: 'M3 5h3m4 0h11M3 12h3m4 0h8M3 19h3m4 0h11',
  copy: 'M9 9h12v12H9zM15 5V3H3v12h2',
  stage: 'M12 4v16M4 12h16',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v6m0-10v.5',
};
function icon(name) {
  if (name === 'egit') return '<img src="egit.svg" width="18" height="18" alt="">';
  return `<svg aria-hidden="true" class="${name}" viewBox="0 0 24 24" fill="${name === 'folder' ? '#ffca6833' : 'none'}" stroke="currentColor" stroke-width="${name === 'more' ? 3 : 1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));

const api = 'Orbit/orbit-api';
const repositories = sampleProjects
  .filter(([path]) => path.startsWith('Orbit/'))
  .map(([path, branch, changes]) => ({ path, branch, changes }));
const files = {
  'session.ts': [
    'export const ttl = 60;',
    'export const ttl = 300;',
    'export const prefix = "orbit:";',
    'Настроить срок жизни сессии',
    'Добавить префикс ключей',
  ],
  'README.md': ['## API v1', '## API v2', '# Orbit API', 'Описать API', 'Добавить заголовок'],
  'package.json': [
    '  "version": "2.4.0",',
    '  "version": "2.4.1",',
    '  "name": "orbit-api",',
    'Поднять версию пакета',
    'Задать имя пакета',
  ],
  'index.ts': [
    'export { ttl };',
    'export { ttl };',
    'import { ttl } from "../session";',
    'Экспортировать настройки',
    'Подключить сессии',
  ],
  'session.test.ts': [
    'expect(ttl).toBe(60);',
    'expect(ttl).toBe(60);',
    'import { ttl } from "../session";',
    'Проверить TTL',
    'Подключить сессии',
  ],
  '.gitignore': ['dist/', 'dist/', 'node_modules/', 'Исключить сборку', 'Исключить зависимости'],
};
const pathsByName = Object.keys(files).map(
  (name) => api + '/' + (name === 'index.ts' ? 'src/' : name.endsWith('.test.ts') ? 'tests/' : '') + name,
);
const allPaths = [...repositories.map((r) => r.path), ...pathsByName];
const basename = (path) => path.split('/').at(-1);
const isFile = (path) => pathsByName.includes(path);
const inside = (path, dir) => path === dir || path.startsWith(dir + '/');
const repoAt = (path) =>
  repositories.filter((r) => inside(path, r.path)).sort((a, b) => b.path.length - a.path.length)[0];
const matches = (value, q) => value.toLowerCase().includes(q.trim().toLowerCase());
const changed = (path) => isFile(path) && files[basename(path)][0] !== files[basename(path)][1];
const staged = new Set();

let dir = api;
let target = api + '/session.ts';
let anchor;
let folderFilter = '';
let onlyDirty = false;
let stack = [];
const menu = $('#menus'),
  system = $('#systemMenu'),
  git = $('#gitMenu'),
  dialog = $('dialog');
const button = (action, name, title, more = '') =>
  `<button data-action="${action}">${icon(name)}${title}${more}</button>`;
const link = (href, name, title) => `<a href="${href}">${icon(name)}${title}</a>`;
const title = (name) => `<div class="overline clip">${name}</div>`;
const empty = (text) => `<div class="empty">${text}</div>`;
const info = (first, second, last = '') =>
  `<span><strong>${first}</strong><span class="meta">${second}</span></span>${last}`;
function children(folder) {
  const relative = allPaths
    .filter((path) => path.startsWith(folder + '/'))
    .map((path) => path.slice(folder.length + 1).split('/')[0]);
  return [...new Set(relative)]
    .map((name) => folder + '/' + name)
    .sort((a, b) => Number(isFile(a)) - Number(isFile(b)) || a.localeCompare(b));
}
function render() {
  const levels = dir.split('/');
  $('#up').disabled = levels.length === 1;
  $('#crumbs').innerHTML = levels
    .map((name, i) => `<button data-dir="${levels.slice(0, i + 1).join('/')}">${name}</button>`)
    .join(icon('right'));
  $('#crumbs').scrollLeft = $('#crumbs').scrollWidth;
  $('#tree').innerHTML = ['Orbit', ...children('Orbit')]
    .map(
      (path) =>
        `<button data-dir="${path}" class="${path === 'Orbit' ? '' : 'nested'}" ${dir === path || (path !== 'Orbit' && inside(dir, path)) ? 'aria-current="location"' : ''}>${icon('folder')}${basename(path)}</button>`,
    )
    .join('');
  const repo = repoAt(dir);
  $('#branch').innerHTML = repo ? icon('branch') + repo.branch : '';
  const shown = children(dir).filter((path) => matches(basename(path), $('#query').value));
  $('#count').textContent = 'Объектов - ' + shown.length;
  $('#rows').innerHTML =
    shown
      .map((path, i) => {
        const file = isFile(path);
        const roots = repositories.filter((r) => inside(r.path, path));
        const status = staged.has(path)
          ? 'В индексе'
          : changed(path)
            ? 'Изменён'
            : roots.length
              ? 'Git - ' + roots.length
              : 'Без правок';
        return `<div tabindex="0" role="button" class="row ${target === path ? 'selected' : ''}" data-path="${path}">
      <span>${icon(file ? 'file' : 'folder')}<span class="clip">${basename(path)}</span></span>
      <span>${['Сегодня, 12:45', 'Сегодня, 11:52', 'Вчера, 18:01', 'Пн, 10:28'][i % 4]}</span>
      <span class="${staged.has(path) ? 'ready' : changed(path) ? 'changed' : ''}">${status}</span>
      <button aria-label="Меню ${basename(path)}" title="Контекстное меню">${icon('more')}</button></div>`;
      })
      .join('') || empty($('#query').value ? 'Совпадений нет' : 'В демо нет других файлов');
}
function navigate(path) {
  closeMenus();
  dir = target = path;
  $('#query').value = '';
  render();
}
function select(path) {
  target = path;
  document
    .querySelectorAll('.row')
    .forEach((el) => el.classList.toggle('selected', el.dataset.path === target));
}
function closeMenus() {
  menu.hidden = system.hidden = git.hidden = true;
}
function place(el, x, y) {
  el.hidden = false;
  el.style.left = Math.max(10, Math.min(x, innerWidth - el.offsetWidth - 10)) + 'px';
  el.style.top = Math.max(10, Math.min(y, innerHeight - el.offsetHeight - 10)) + 'px';
}
function openMenu(path, el, x, y, expanded = false) {
  select(path);
  anchor = el;
  closeMenus();
  menu.hidden = false;
  system.innerHTML =
    title(basename(path)) +
    button('open', isFile(path) ? 'file' : 'folder', 'Открыть') +
    button('copy', 'copy', 'Копировать путь') +
    '<hr>' +
    button('git', 'egit', 'EGit', icon('right')) +
    '<hr>' +
    button('info', 'info', 'Свойства');
  place(system, x, y);
  if (expanded) openGit();
  else system.querySelector('[data-action="git"]').focus({ preventScroll: true });
}
function openGit() {
  const trigger = system.querySelector('[data-action="git"]');
  trigger.classList.add('active');
  const box = trigger.getBoundingClientRect();
  const repo = repoAt(target);
  const local = repo?.path === api;
  const file = isFile(target);
  git.innerHTML =
    title('EGit - ' + basename(target)) +
    (file
      ? button('history', 'history', 'История файла') +
        button('blame', 'lines', 'Кто менял строки') +
        button('diff', 'diff', 'Сравнить с HEAD') +
        (changed(target)
          ? button('stage', 'stage', staged.has(target) ? 'Убрать из индекса' : 'Добавить в индекс')
          : '')
      : button('scan', 'scan', 'Найти репозитории внутри') +
        button('dirty', 'diff', 'Только с изменениями') +
        (local ? button('history', 'history', 'История папки') : '')) +
    (repo
      ? '<hr>' +
        link(projectUrl('index', repo.path), 'window', 'Открыть в EGit') +
        link(projectUrl('terminal', repo.path), 'terminal', 'Открыть в консоли')
      : '<hr>' +
        link('index.html?init=' + encodeURIComponent('~/' + target), 'branch', 'Создать Git здесь')) +
    (innerWidth < 580 ? '<hr>' + button('parent', 'left', 'Назад') : '');
  const right = system.getBoundingClientRect().right + 4;
  if (innerWidth < 580) system.hidden = true;
  const x = system.hidden
    ? box.left
    : right + 308 < innerWidth
      ? right
      : box.left > 312
        ? box.left - 310
        : innerWidth - 310;
  if (!system.hidden && x > box.left - 300 && x < right)
    system.style.left = Math.max(10, x - system.offsetWidth - 4) + 'px';
  place(git, x, box.top - 40);
  git.querySelector('button').focus({ preventScroll: true });
}

function listRepos() {
  const found = repositories.filter(
    (r) =>
      inside(r.path, target) && (!onlyDirty || r.changes) && matches(r.path + ' ' + r.branch, folderFilter),
  );
  $('#results').innerHTML =
    found
      .map(
        (r) =>
          `<button class="item" data-dir="${r.path}">${info(r.path, icon('branch') + ' ' + r.branch, r.changes ? `<span class="changed">Правок - ${r.changes}</span>` : '<span class="ready">Чисто</span>')}</button>`,
      )
      .join('') || empty('Репозитории не найдены');
}
function detail(view, append = true, source = target) {
  closeMenus();
  if (append) stack.push({ view, source });
  $('#back').hidden = stack.length < 2;
  const name = basename(target);
  const [before, after, first, subject] = isFile(target) ? files[name] : [];
  const repo = repoAt(target);
  const item = (action, a, b, c = '', path = target) =>
    `<button class="item" data-action="${action}" data-src="${path}">${info(a, b, c)}</button>`;
  let heading, body;
  switch (view) {
    case 'scan':
      heading = 'Репозитории';
      body = `<div class="line"><label>${icon('search')}<input id="filter" type="search" aria-label="Поиск по пути или ветке" placeholder="Путь или ветка"></label><button id="toggle" aria-pressed="${onlyDirty}">${onlyDirty ? 'Показать все' : 'Только с изменениями'}</button></div><div id="results"></div>`;
      break;
    case 'history': {
      heading = 'История ' + (isFile(target) ? 'файла' : 'папки');
      const tracked = pathsByName.filter((p) => inside(p, target));
      body =
        tracked
          .map((path) => {
            const [, , , message, start] = files[basename(path)];
            return (
              item(
                'change',
                message,
                basename(path) + ' - Анна Котова - 12 дек',
                '<code>c5efe20</code>',
                path,
              ) +
              item('initial', start, basename(path) + ' - Иван Левин - 9 дек', '<code>113ad07</code>', path)
            );
          })
          .join('') || empty('История этой папки в демо пуста');
      break;
    }
    case 'initial':
    case 'change': {
      const file = files[basename(source)];
      const recent = view === 'change';
      heading = recent ? 'c5efe20 - ' + file[3] : '113ad07 - ' + file[4];
      body = `<p>${recent ? 'Анна Котова - 12 дек' : 'Иван Левин - 9 дек'} - ${basename(source)}</p><pre class="ready">+ ${recent ? file[0] : file[2]}</pre>`;
      break;
    }
    case 'blame':
      heading = 'Кто менял строки';
      body =
        '<p class="meta">Выберите строку, чтобы увидеть правку в коммите.</p>' +
        item(
          'initial',
          '<span class="mono">1　' + first + '</span>',
          'Иван Левин - 9 дек',
          '<code>113ad07</code>',
        ) +
        item(
          changed(target) ? 'diff' : 'change',
          '<span class="mono">2　' + after + '</span>',
          changed(target) ? 'Локальная правка' : 'Анна Котова - 12 дек',
          changed(target) ? '<code>diff</code>' : '<code>c5efe20</code>',
        ) +
        item('change', subject, 'Последний коммит - Анна Котова - 12 дек', '<code>c5efe20</code>');
      break;
    case 'diff':
      heading = 'HEAD -> рабочая копия';
      body = changed(target)
        ? `<pre>  ${first}\n<span class="remove">− ${before}</span>\n<span class="ready">+ ${after}</span></pre>` +
          button('stage', 'stage', staged.has(target) ? 'Убрать из индекса' : 'Добавить в индекс')
        : empty('Файл совпадает с HEAD');
      break;
    case 'stage':
      heading = staged.has(target) ? 'Файл в индексе' : 'Файл убран из индекса';
      body =
        '<p>Демо - Рабочая копия сохранена. Файлы на диске не менялись.</p>' +
        button('diff', 'diff', 'Посмотреть изменения');
      break;
    case 'open':
      heading = name;
      body = `<pre>${first}\n${after}</pre>` + button('blame', 'lines', 'Кто менял строки');
      break;
    case 'copy':
      heading = 'Путь для копирования';
      body = '<p id="copyMessage">Выделите путь и нажмите Ctrl+C</p><pre id="pathText"></pre>';
      break;
    default:
      heading = 'Свойства';
      body =
        `<p>${isFile(target) ? 'Файл' : 'Папка'} - ${name}</p><p>${repo ? 'Корень Git - ' + repo.path : 'Вне репозитория'}</p>` +
        (isFile(target)
          ? button('history', 'history', 'История файла')
          : button('scan', 'scan', 'Найти репозитории внутри'));
  }
  $('#heading').textContent = heading;
  $('#details').innerHTML = `<div class="meta">${target}${repo ? ' - ' + repo.branch : ''}</div>${body}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  if (view === 'scan') {
    $('#filter').value = folderFilter;
    $('#filter').oninput = (e) => {
      folderFilter = e.target.value;
      listRepos();
    };
    $('#toggle').onclick = () => {
      onlyDirty = !onlyDirty;
      detail('scan', false);
      $('#toggle').focus();
    };
    listRepos();
    $('#filter').focus();
  } else if (view === 'copy') {
    const path = 'D:\\Work\\' + target.replaceAll('/', '\\');
    $('#pathText').textContent = path;
    const message = $('#copyMessage');
    getSelection().selectAllChildren($('#pathText'));
    navigator.clipboard
      ?.writeText(path)
      .then(() => (message.textContent = 'Демопуть скопирован'))
      .catch(() => (message.textContent = 'Буфер недоступен. Нажмите Ctrl+C'));
  } else $('#close').focus();
}
function act(action, el) {
  switch (action) {
    case 'git':
      openGit();
      return;
    case 'parent':
      git.hidden = true;
      system.hidden = false;
      system.querySelector('[data-action="git"]').focus();
      return;
    case 'open':
      if (!isFile(target)) return navigate(target);
      break;
    case 'dirty':
    case 'scan':
      onlyDirty = action === 'dirty';
      folderFilter = '';
      return detail('scan');
    case 'stage':
      if (staged.has(target)) staged.delete(target);
      else staged.add(target);
      render();
      anchor = document.querySelector('.selected');
      stack = [];
      break;
    case 'change':
    case 'initial':
      return detail(action, true, el.dataset.src);
  }
  detail(action);
}
$('#close').onclick = () => dialog.close();
$('#back').onclick = () => {
  stack.pop();
  const { view, source } = stack.at(-1);
  detail(view, false, source);
};
dialog.onclose = () => {
  stack = [];
  anchor?.focus({ preventScroll: true });
};
$('#up').onclick = () => navigate(dir.slice(0, dir.lastIndexOf('/')));
$('#query').oninput = render;
for (const action of ['scan', 'dirty'])
  $('#' + action).onclick = (e) => {
    anchor = e.currentTarget;
    select('Orbit');
    act(action);
  };
function atElement(path, el, expand = false) {
  const box = el.getBoundingClientRect();
  openMenu(path, el, box.left + Math.min(190, box.width / 2), box.top + 18, expand);
}
$('#folderMenu').onclick = (e) => atElement(dir, e.currentTarget, true);
$('#files').oncontextmenu = (e) => {
  e.preventDefault();
  const row = e.target.closest('.row');
  openMenu(row?.dataset.path || dir, row || $('#folderMenu'), e.clientX, e.clientY);
};
document.addEventListener('pointerdown', (e) => {
  if (!menu.contains(e.target)) closeMenus();
});
document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]');
  if (action) return act(action.dataset.action, action);
  const folder = e.target.closest('[data-dir]');
  if (folder) {
    if (dialog.open) {
      anchor = null;
      dialog.close();
    }
    return navigate(folder.dataset.dir);
  }
  const row = e.target.closest('.row');
  if (row) {
    select(row.dataset.path);
    anchor = row;
    if (e.target.closest('button')) atElement(target, row, true);
  }
});
$('#rows').ondblclick = (e) => {
  const row = e.target.closest('.row');
  if (row && !e.target.closest('button')) {
    select(row.dataset.path);
    act('open');
  }
};
document.addEventListener('keydown', (e) => {
  if (dialog.open) return;
  if (!menu.hidden) {
    const active = git.hidden ? system : git;
    const items = [...active.querySelectorAll('button,a')];
    if (e.key === 'Escape') {
      closeMenus();
      anchor?.focus();
      return;
    }
    if (e.key === 'Tab') {
      closeMenus();
      return;
    }
    if (e.key === 'ArrowRight' && active === system) openGit();
    if (e.key === 'ArrowLeft' && active === git) act('parent');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      items[
        (items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + items.length) %
          items.length
      ].focus();
    }
    return;
  }
  const row = e.target.closest('.row');
  if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
    e.preventDefault();
    atElement(row?.dataset.path || dir, row || $('#folderMenu'));
  } else if (row && e.target === row && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    select(row.dataset.path);
    anchor = row;
    act('open');
  }
});
window.addEventListener('resize', closeMenus);
render();
if (innerWidth >= 920 && innerHeight >= 580) atElement(target, $('.selected'), true);
