async function scan(root, dirty = false) {
  if (!root.trim()) return;
  state.root = prefs.root = root;
  await render('catalog');
  const id = revision;
  $('#results').innerHTML = '<div class="empty">Поиск проектов...</div>';
  let list;
  try {
    list = await invoke('scan', { root });
  } catch (e) {
    if (id === revision) {
      catalog();
      failure(e);
    }
    return;
  }
  if (id !== revision) return;
  if (dirty) {
    const changed = [];
    let failed = 0;
    for (const project of list) {
      if (id !== revision) return;
      try {
        const status = await invoke('status', { path: project.path });
        if (status.files.length) changed.push(project);
      } catch { failed++; }
    }
    if (id !== revision) return;
    projects = changed;
    if (failed) message('Недоступно проектов - ' + failed);
  } else projects = uniqueProjects(list);
  catalog();
}
function uniqueProjects(list) {
  return [...new Map([...recentProjects().reverse(), ...list].map((p) => [p.path, p])).values()];
}
async function branches(id) {
  main.innerHTML = '<div class="empty">Чтение веток...</div>';
  const names = (await action('branches')).split(/\r?\n/).filter(Boolean);
  if (id !== revision) return;
  const refs = [state.branch, ...names.filter((n) => n !== state.branch)];
  main.innerHTML =
    '<section class="block"><h2>Локальные ветки</h2><div class="list">' +
    refs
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
    '</div><div class="row">' +
    btn('new', 'Новая ветка', 'plus', 'outline') +
    btn('operations', 'Операции', 'branch', 'outline') +
    btn('rebase', 'Rebase', 'graph') +
    '</div></section>';
  state.refs = refs;
}
function createBranch(index) {
  const flow = Number.isInteger(index);
  const base = flow ? (index === 2 ? 'main' : 'develop') : state.branch;
  const prefix = flow ? kinds[index] + '/' : '';
  modal(
    'Создать ветку',
    tag(base) +
      '<form id="newBranch"><label>Имя ветки<input id="name" required value="' +
      prefix +
      '"></label><div class="row">' +
      (flow ? '<button value="pr" class="outline">' + icon('pr') + 'Создать и перейти к PR</button>' : '') +
      '<button value="create" class="primary">' +
      icon('check') +
      'Создать и перейти</button></div></form>',
  );
  $('#newBranch').onsubmit = async (e) => {
    e.preventDefault();
    let value = $('#name').value.trim();
    if (flow && value.startsWith(prefix)) value = value.slice(prefix.length);
    if (!value) return $('#name').focus();
    box.close();
    const success = await perform(flow ? kinds[index] : 'branch', value);
    if (success && e.submitter?.value === 'pr') dispatch('reviewNew');
  };
}
function cloneRepo() {
  modal(
    'Клонировать',
    '<form id="clone"><label>Репозиторий<input name="url" required placeholder="URL без пароля и токена"></label><label>Новая или пустая папка<div class="row"><input id="root" name="path" required>' +
      btn('choose', 'Обзор', 'folder') +
      '</div></label><button class="primary">Клонировать</button></form>',
  );
  $('#clone').onsubmit = (e) => {
    e.preventDefault();
    const data = new FormData(e.target);
    box.close();
    perform('clone', data.get('url').trim(), data.get('path').trim()).catch(failure);
  };
}
async function pickCommit() {
  const id = revision;
  const c = state.view === 'revision' ? state.snapshot : entries()[state.commit];
  if (!c) return;
  const refs = (await action('branches')).split(/\r?\n/).filter(Boolean);
  if (id !== revision) return;
  if (!refs.includes(state.branch)) refs.unshift(state.branch);
  modal(
    'Перенести коммит',
    `<code>${esc(c.hash)}</code><p>${esc(c.title)}</p>
    <form id="pick"><label>Целевая ветка<select id="target">${refs.map((r) => '<option>' + esc(r) + '</option>').join('')}</select></label>
    <small id="where"></small><button class="primary">${icon('check')}Cherry-pick</button></form>`,
  );
  const target = $('#target');
  target.onchange = () =>
    ($('#where').textContent =
      target.value === state.branch
        ? 'В текущей рабочей копии.'
        : 'В отдельной рабочей копии. Текущая ветка сохранится.');
  target.onchange();
  $('#pick').onsubmit = async (e) => {
    e.preventDefault();
    box.close();
    if (target.value === state.branch) return perform('cherry-pick', c.hash);
    lock(true);
    try {
      const info = await action('pick-into', JSON.stringify({ branch: target.value, hash: c.hash }));
      await openRepo(state.path, false, { view: 'history' });
      state.log.unshift('Cherry-pick - ' + short(c.hash) + ' -> ' + target.value);
      message(info || state.log[0]);
    } catch (error) {
      failure(error);
    } finally {
      lock(false);
    }
  };
}
async function builds() {
  const id = revision;
  const origin = await action('origin');
  if (id !== revision) return;
  if (
    !(await dialog(
      'Сборка и публикация',
      origin +
        '\n\nОткрыть задачи сборки в браузере? Выберите проверенную ветку и параметры запуска на сервере.',
      'Открыть сборки',
    ))
  )
    return;
  await action('builds');
}
async function route(id) {
  const [key, value] = id.split(':'),
    i = Number(value);
  if (key === 'close') return box.close();
  if (pending) return;
  if (box.open && key !== 'choose') box.close();
  if (tabs.some((t) => t[0] === key) || ['catalog', 'operations', 'hosting', 'server', 'blame'].includes(key))
    return render(key);
  switch (key) {
    case 'easy':
    case 'pro':
      state.pro = key === 'pro';
      prefs.mode = key;
      return render(!state.pro && ['branches', 'operations'].includes(state.view) ? 'history' : state.view);
    case 'theme':
      return chooseTheme();
    case 'refresh':
      if (!state.path || state.view === 'catalog') return scan($('#root')?.value || state.root);
      return openRepo(state.path, false, {
        view: state.view,
        file: state.view === 'head' ? state.snapshot.file : '',
      });
    case 'search':
      modal('Быстрый переход', searchBox.replace('id="query"','id="paletteQuery"').replace('id="results"','id="paletteResults"'));
      $('#paletteResults').innerHTML = results('', true);
      return searchable(true);
    case 'repo':
      editorOptions.focus = false;
      return openRepo(projects[i].path);
    case 'open':
      return openRepo($('#root').value);
    case 'choose': {
      const input = $('#clone #root') || $('#root');
      const path = await invoke('choose', { root: input.value || state.root });
      if (path && input.isConnected) input.value = path;
      return;
    }
    case 'scan':
      return scan($('#root')?.value || state.root);
    case 'clone':
      return cloneRepo();
    case 'import':
      return importData();
    case 'init':
      return startSetup(false, { path: $('#root')?.value || '', paths: projects.map((p) => p.path) });
    case 'publish':
      return startSetup(true, { path: state.path, name: fileName(state.path), branch: state.branch });
    case 'fetch':
    case 'pull':
    case 'push':
    case 'finish':
      return perform(key);
    case 'switch':
      return i ? perform('switch', state.refs[i]) : null;
    case 'new':
      return createBranch();
    case 'flowStart':
      return createBranch(i);
    case 'pick':
      return pickCommit();
    case 'revert':
      return perform(
        'revert',
        state.view === 'revision' ? state.snapshot.hash : entries()[state.commit].hash,
      );
    case 'commit':
      state.commit = i;
      document.querySelectorAll('.entry').forEach((n) => {
        const current = n.dataset.do === id;
        n.classList.toggle('on', current);
        n.closest('.logRow').classList.toggle('current', current);
      });
      detail();
      if (innerWidth <= 820) $('#details').scrollIntoView();
      return;
    case 'file':
      state.file = i;
      return state.view === 'history' ? showCommit() : openEditor();
    case 'pin':
      return pin(i);
    case 'manual':
      return manualPair();
    case 'mergePreview':
      return inspectMerge();
    case 'compare':
      return openPair();
    case 'reverse':
      if (state.view === 'pair') return openPair(true);
      state.pair.reverse();
      return drawRows();
    case 'clearPair':
      state.pair = [];
      return drawRows();
    case 'locate':
      return locate(value);
    case 'reset':
      state.scope = state.filter = '';
      return render();
    case 'split':
    case 'inline':
    case 'wrap':
    case 'focus':
    case 'prevBlock':
    case 'nextBlock':
    case 'nextFile':
    case 'previousFile':
    case 'toggle':
    case 'hunk':
      return editorAction(key);
    case 'fileHistory':
      return fileHistory(patches[state.file].path);
    case 'allCommits':
      return fileHistory('');
    case 'all':
      return stageAll();
    case 'save':
      return commit();
    case 'ai':
      return ai();
    case 'externalTUI':
    case 'terminal': {
      const [a = '', b = ''] = ['pair','history'].includes(state.view) && state.pair.length===2 ? state.pair : [];
      const params = {
        path: state.path || state.root,
        a,
        b,
        file: $('.canvas') ? patches[state.file]?.path || '' : state.historyFile || '',
      };
      if (key === 'externalTUI') return invoke('terminal', params);
      const view = !state.path ? 'projects' : a && b ? 'compare' : state.view === 'changes' ? 'changes' : 'history';
      sessionStorage.egitTransfer = JSON.stringify({...params,view,root:state.root,
        draft:state.draft,filter:state.filter,historyFile:state.historyFile,
        selectedSha:entries()[state.commit]?.hash || state.selected});
      window.location.href = 'terminal.html';
    }
    case 'shell':
      return window.shellPreferences();
    case 'log':
      return dialog(
        'Операции - ' + fileName(state.path),
        state.log.join('\n\n') || 'Действий в этой сессии пока нет.',
      );
    case 'conflict':
      return advanced(key, { file: state.view === 'changes' ? patches[state.file]?.path || '' : '' });
    case 'rebase':
    case 'oauth':
      return advanced(key, {});
    case 'reviewNew':
      return newReview();
    case 'build':
      return builds();
    case 'review':
      return showReview(i);
    case 'discussion':
      return advanced('review', { ...state.profile, head: String(state.reviews[i].number) });
  }
}
function dispatch(id) {
  route(id).catch(failure);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]');
  if (!b) return;
  e.preventDefault();
  if (b.matches('.entry') && (e.ctrlKey || e.metaKey || e.shiftKey)) {
    const index = Number(b.dataset.do.split(':')[1]);
    if (!state.pair.length && state.commit !== index) state.pair = [entries()[state.commit].hash];
    return pin(index);
  }
  dispatch(b.dataset.do);
});
document.addEventListener('change', (e) => {
  if (e.target.dataset.stage === undefined) return;
  stageRow(Number(e.target.dataset.stage)).catch(failure);
});
document.addEventListener('keydown', (e) => {
  if (pending || document.activeElement?.id === 'egit-setup' || document.querySelector('dialog.shell-options[open],dialog.line-review[open]')) return;
  if (e.target.matches('.entry,.choose,.list button') && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    const row = e.target.closest('.logRow') || e.target;
    const adjacent = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
    const next = adjacent?.querySelector('.entry') || adjacent;
    next?.focus();
    if (next?.matches('.entry')) next.click();
    return;
  }
  if (box.open) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
    e.preventDefault();
    return dispatch('search');
  }
  if (e.key === 'F5') {
    e.preventDefault();
    return dispatch('refresh');
  }
  if (e.key === 'Escape' && e.target.id === 'needle' && !e.target.value)
    return $('#rows .on')?.focus();
  if (e.target.matches('input:not([type=checkbox]),textarea,select')) return;
  if (state.view === 'history' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (['KeyA', 'KeyB'].includes(e.code) && $('#rows .on')) {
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
      return dispatch('compare');
    }
    if (e.key === 'Escape' && state.pair.length) return dispatch('clearPair');
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    if (main.classList.contains('expanded')) return main.classList.remove('expanded');
    if (state.view === 'head') return dispatch('changes');
    if (state.view === 'reviewDiff') return dispatch('reviews');
    if (state.view === 'hosting') return dispatch('server');
    if (state.view !== 'history') return dispatch('history');
  }
});
const themes = new Map([
  ['dark', 'Тёмная'], ['light', 'Светлая'], ['matrix', 'Матрица'],
  ['mono', 'Чёрно-белая'], ['paper', 'Бело-чёрная'],
  ...window.egitPalettes,
]);
function applyTheme(name) {
  const selected = themes.has(name) ? name : 'dark';
  document.documentElement.className = selected;
  document.querySelector('[data-do="theme"]').title = 'Текущая тема: ' + themes.get(selected);
}
function chooseTheme() {
  modal('Тема оформления', '<div class="themeChoices">' +
    Array.from(themes, ([id, name]) =>
      '<button data-palette="' + id + '" aria-pressed="' + (document.documentElement.className === id) +
      '"><span aria-hidden="true"></span>' + name + '</button>').join('') + '</div>');
  const list = box.querySelector('.themeChoices');
  const current = list.querySelector('[aria-pressed=true]');
  current.focus();
  list.onkeydown = event => {
    const buttons = Array.from(list.children);
    const columns = buttons.filter(el => el.offsetTop === buttons[0].offsetTop).length;
    const delta = {ArrowDown:columns,ArrowUp:-columns,ArrowLeft:-1,ArrowRight:1}[event.key];
    if (!delta) return;
    event.preventDefault();
    buttons[buttons.indexOf(event.target) + delta]?.focus();
  };
  list.onclick = e => {
    const button = e.target.closest('[data-palette]');
    if (!button) return;
    prefs.theme = button.dataset.palette;
    applyTheme(prefs.theme);
    box.close();
  };
}
async function start() {
  applyTheme(prefs.theme);
  const transfer = sessionStorage.egitTransfer;
  sessionStorage.removeItem('egitTransfer');
  const [path, launch] = transfer ? [JSON.parse(transfer).path,JSON.parse(transfer)] : await Promise.all([invoke('root'), invoke('launch')]);
  if (window.shouldOpenConsole(launch, transfer)) {
    sessionStorage.egitTransfer = JSON.stringify({...launch, path, root:path});
    return window.location.replace('terminal.html');
  }
  state.root = launch.root || (launch.view === 'projects' ? path : state.root || path);
  projects = uniqueProjects([]);
  if (launch.view === 'dirty') {
    state.root = path;
    if (await dialog('Найти проекты с правками?', 'Git status будет запущен во всех найденных рабочих копиях. Проверяйте только доверенные каталоги.\n' + path,'Проверить')) return scan(path,true);
    return render('catalog');
  }
  if (launch.view === 'projects' && !launch.command) return scan(path);
  if (launch.view === 'new') {
    await render('catalog');
    return startSetup(false, { path, paths: projects.map((p) => p.path) });
  }
  if (transfer && launch.command === 'init') {
    await render('catalog');
    return startSetup(false, { path, paths: projects.map((p) => p.path) });
  }
  const cached = invoke('cached', { root: state.root }).catch(() => []);
  if (launch.view === 'projects') await render('catalog');
  else await openRepo(path, true, launch);
  if (['new','flow','reviews','reviewNew','publish','clone','operations','server','oauth','conflict','rebase','init'].includes(launch.command)) dispatch(launch.command);
  projects = uniqueProjects(await cached);
  if (state.view === 'catalog' && !$('#query')?.value && !$('#root')?.matches(':focus')) catalog();
}
start().catch(failure);
