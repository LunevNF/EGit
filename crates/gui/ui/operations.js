const commands = {
  worktree: [
    'Создать дерево',
    'Создать отдельное рабочее дерево для просмотра HEAD без переключения текущей ветки (detached HEAD)',
    'Абсолютный путь новой папки',
  ],
  branch: ['Новая ветка', 'Создать ветку от HEAD и переключиться', 'Имя ветки'],
  switch: ['Перейти', 'Переключить рабочую копию на выбранную ветку'],
  merge: ['Слить', 'Влить выбранную ветку в текущую'],
  tag: ['Поставить тег', 'Пометить текущий коммит', 'Имя тега'],
  'push-tag': ['Отправить тег', 'Отправить в origin только указанный тег', 'Имя тега'],
  identity: ['Сохранить', 'Задать автора коммитов только для этого репозитория', 'Имя <email>'],
  'cherry-pick': ['Cherry-pick', 'Перенести изменения коммита в текущую ветку'],
  revert: ['Revert', 'Создать коммит, отменяющий изменения'],
  stash: ['Отложить', 'Временно убрать локальные изменения', 'Описание (необязательно)'],
  pop: ['Вернуть', 'Применить последний stash и удалить его при успехе'],
  fetch: ['Извлечь', 'Fetch. Обновить сведения о ветках сервера без изменения рабочих файлов'],
  pull: ['Вытянуть', 'Pull. Обновить текущую ветку только при возможности fast-forward'],
  push: ['Отправить', 'Push. Отправить коммиты текущей ветки на сервер'],
  remote: ['Подключить', 'Добавить адрес сервера origin', 'HTTPS или SSH URL без пароля и токена'],
  clone: ['Клонировать', 'Скачать репозиторий в выбранную папку'],
  feature: ['Новая задача', 'Начать feature от develop', 'Имя задачи'],
  release: ['Релиз', 'Начать release от develop', 'Версия без v'],
  hotfix: ['Исправление', 'Начать hotfix от main', 'Версия без v'],
  finish: [
    'Завершить',
    'Влить feature в develop. Для release и hotfix выполнить слияние в main, поставить тег версии и перенести изменения в develop. Ветки останутся локально',
  ],
  continue: [
    'Продолжить',
    'Продолжить merge, cherry-pick или revert после разрешения конфликтов. Сначала добавьте исправленные файлы к коммиту',
  ],
  abort: [
    'Прервать',
    'Отменить текущий merge, cherry-pick или revert. Несохранённое разрешение конфликтов может быть потеряно',
  ],
};
async function perform(op, value = '', path = state.path) {
  if (pending) return;
  if (
    !path.trim() ||
    ([
      'worktree',
      'branch',
      'remote',
      'clone',
      'feature',
      'release',
      'hotfix',
      'tag',
      'identity',
      'push-tag',
    ].includes(op) &&
      !value)
  )
    return message('Укажите путь и значение для операции');
  if (['remote', 'clone'].includes(op) && /^https?:\/\/[^/]*@/i.test(value))
    return message('Используйте HTTPS без встроенных учётных данных');
  if (op === 'push' || op === 'pull') {
    if (state.status.upstream_gone) return message('Отслеживаемая ветка удалена. Проверьте настройки ветки.');
    if (op === 'pull' && !state.status.upstream) return message('Ветка пока не отслеживается. Сначала опубликуйте её.');
    value = state.status.upstream || 'origin/' + state.status.branch;
  }
  const [label, detail] = commands[op];
  const origin = { view: op === 'clone' ? 'history' : state.view, scroll: $('.operations')?.scrollTop || 0 };
  const context = op === 'clone' ? path : path + '\nТекущая ветка - ' + state.status.branch;
  const prefix = op === 'push' ? 'Куда отправить - ' : op === 'pull' ? 'Откуда вытянуть - ' : '';
  const prompt = detail + '\n\n' + context + (value ? '\n' + prefix + value : '');
  if (op === 'merge' || op === 'finish') {
    lock(true);
    try {
      const checks = op === 'merge'
        ? [previewMerge(path, 'HEAD', 'refs/heads/' + value)]
        : (/^(release|hotfix)\//.test(state.branch) ? ['main', 'develop'] : ['develop'])
          .map(base => previewMerge(path, 'refs/heads/' + base, 'HEAD'));
      if (!(await confirmMerge(label + '?', prompt, label, checks))) return;
    } finally { lock(false); }
  } else if (op !== 'fetch' && !(await dialog(label + '?', prompt, label))) return;
  lock(true);
  message('Git - ' + label + '…');
  try {
    const result = await invoke('action', { path, op, value });
    if (
      op === 'clone' ||
      op === 'switch' ||
      op === 'branch' ||
      op === 'feature' ||
      op === 'release' ||
      op === 'hotfix' ||
      op === 'finish'
    )
      origin.view = 'history';
    if (['cherry-pick', 'revert'].includes(op)) origin.view = 'history';
    if (origin.view === 'history' && !['push','pull','fetch'].includes(op))
      Object.assign(state, { selected: '', filter: '', historyFile: '', graphScroll: 0, scope: '' });
    await openRepo(path, false, origin);
    state.log.unshift(label + ' - ' + (op === 'remote' ? 'origin' : value));
    if (!$('dialog').open) message(label + ' - готово');
    if (result?.trim() && !$('dialog').open) dialog('Git - ' + label, result);
    return true;
  } catch (e) {
    if (op === 'pull') await openRepo(path, false, origin);
    if (['merge', 'finish', 'cherry-pick', 'revert', 'pop', 'abort'].includes(op)) {
      await openRepo(path);
    }
    failure(e);
  } finally {
    lock(false);
  }
}
function operation(op, advanced = false) {
  const [label, detail, placeholder] = commands[op];
  return `<form class="operation ${advanced ? 'advanced' : ''}" data-op="${op}">
 <div class="grow">${detail}</div>
 ${placeholder ? `<input name="value" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" ${op === 'stash' ? '' : 'required'}>` : ''}
 <button class="outline">${label}</button></form>`;
}
async function loadWorktrees() {
  const list = $('#worktrees');
  if (!list || list.dataset.loaded) return;
  list.dataset.loaded = 'true';
  try {
    const text = await invoke('action', { path: state.path, op: 'worktrees', value: '' });
    if (list.isConnected) list.textContent = text || 'Нет рабочих деревьев';
  } catch (error) {
    if (list.isConnected) list.textContent = String(error);
    delete list.dataset.loaded;
  }
}
async function operations(view, scroll = 0) {
  const server = view === 'server';
  const id = frame(view);
  main.classList.add('operationsScreen');
  const path = state.path;
  const read = (op) => invoke('action', { op, path, value: '' });
  const { branch } = state.status;
  const label = server ? 'Сервер' : 'Ветки';
  main.innerHTML = `<div class="bar"><h1>${label}</h1><span class="branch">${icon('branch')}${esc(branch)}</span>${server ? btn('oauth', 'Аккаунты', 'server', 'spacer outline') + btn('hosting', 'PR, MR и релизы', 'branch', 'outline') : ''}</div><div class="operations">Загрузка...</div>`;
  const body = $('.operations');
  try {
    if (server) {
      const remotes = await read('remotes');
      if (id !== revision) return;
      body.innerHTML = `<h2>Подключения</h2><pre>${esc(remotes || 'Пока нет подключений')}</pre>
 ${remotes.split(/\r?\n/).includes('origin') ? '' : btn('publish', 'Настроить origin', 'server', 'primary') + operation('remote')}
 <h2>Синхронизация</h2>${operation('fetch')}${operation('pull')}${operation('push')}${operation('push-tag')}
 <h2>Локальные настройки</h2>${operation('identity')}`;
    } else {
      const [branches, tags, stashes] = await Promise.all(['branches', 'tags', 'stashes'].map(read));
      if (id !== revision) return;
      const names = branches.split(/\r?\n/).filter(Boolean);
      body.innerHTML = `<div class="row"><h2>Локальные ветки</h2>${btn('mergePreview', 'Проверить слияние', 'branch', 'outline')}</div>${operation('branch')}
 <div class="branches-list">${names
   .map(
     (name, i) => `<div class="operation"><span class="grow ell" title="${esc(name)}">${esc(name)}</span>
 ${name === branch ? '<span class="good">Текущая</span>' : `<button data-index="${i}" data-op="switch" class="outline">Перейти</button><button class="outline advanced" data-index="${i}" data-op="merge">Слить в текущую</button>`}</div>`,
   )
   .join('')}</div>
 <h2>GitFlow</h2>${operation('feature')}${operation('release')}${operation('hotfix')}${operation('finish')}
 <h2>Отложенные изменения</h2>${operation('stash')}
 ${stashes ? `<pre>${esc(stashes)}</pre>${operation('pop')}` : ''}
 <h2>Теги</h2>${operation('tag')}<pre>${esc(tags || 'Нет тегов')}</pre>
 <h2>Разрешение конфликтов</h2>${btn('conflict', 'Редактор конфликтов', 'edit')}${operation('continue')}${operation('abort')}${btn('rebase', 'Rebase', 'branch')}
 <section class="advanced"><h2>Рабочие деревья</h2>${operation('worktree')}<pre id="worktrees">Загрузка...</pre></section>`;
      if (state.pro) loadWorktrees();
      $('.branches-list').onclick = (e) => {
        const b = e.target.closest('button');
        if (b) perform(b.dataset.op, names[b.dataset.index]);
      };
    }
    body.scrollTop = scroll;
    body.onsubmit = (e) => {
      e.preventDefault();
      perform(e.target.dataset.op, new FormData(e.target).get('value')?.trim() || '');
    };
  } catch (e) {
    if (id === revision) body.textContent = String(e);
  }
}
function hosting(initial = 'list') {
  const id = frame('hosting');
  main.classList.add('operationsScreen');
  const prefix = 'host:' + state.path;
  main.innerHTML = `<div class="bar">${btn('server', 'Сервер', 'back')}<h1>PR, MR и релизы</h1></div>
 <div class="operations">
 <form id="host"><div class="operation"><select id="provider" aria-label="Сервис"><option value="forgejo">Forgejo</option><option value="github">GitHub</option><option value="gitlab">GitLab</option></select>
 <input class="grow" id="projectName" aria-label="Проект на сервере" placeholder="Владелец/проект" required></div>
 <div class="operation"><span id="profile"></span><button type="button" id="accountSettings">Аккаунты</button></div>
 <div class="operation"><select id="operation" aria-label="Операция"><option value="list">Открытые PR / MR</option><option value="create">Создать PR / MR</option>
 <option value="detail">Подробности PR / MR</option>
 <option value="comment">Добавить комментарий</option>
 <option value="checks">Проверки коммита</option>
 <option value="merge">Слить PR / MR</option>
 <option value="releases">Релизы</option><option value="release">Опубликовать релиз</option><option value="repo">Создать приватный репозиторий</option></select>
 <div id="args" class="row grow"></div><button id="submit" class="primary">Показать</button></div>
 <p id="hostingHint"></p></form>
 <pre id="response" role="status"></pre></div>`;
  const provider = $('#provider'),
    op = $('#operation'),
    project = $('#projectName'),
    output = $('#response');
  provider.value = prefs[prefix] || 'forgejo';
  let generation = 0;
  const writes = new Set(['repo', 'release', 'create', 'comment', 'merge']);
  const reviews = new Set(['detail', 'merge', 'comment']);
  const numberField =
    '<input class="grow" name="head" required pattern="[1-9][0-9]*" inputmode="numeric" placeholder="Номер PR / MR" aria-label="Номер PR / MR">';
  const shaField = (name) =>
    `<input class="grow mono" name="${name}" required pattern="([a-fA-F0-9]{40}|[a-fA-F0-9]{64})" placeholder="Полный SHA источника" aria-label="Полный SHA источника">`;
  let reviewNumber = '';
  function fields() {
    generation++;
    const create = op.value === 'create',
      release = op.value === 'release';
    const write = writes.has(op.value);
    $('#args').innerHTML =
      (create || release
        ? `<input required class="grow" name="value" aria-label="Заголовок" placeholder="Заголовок">
 <input required class="grow" name="head" placeholder="${release ? 'Тег' : 'Источник'}" aria-label="${release ? 'Тег' : 'Источник'}" value="${release ? '' : esc(state.status.branch)}">`
        : '') +
      (create
        ? '<input required class="grow" name="base" placeholder="Цель" aria-label="Целевая ветка">'
        : '');
    if (reviews.has(op.value)) {
      const extra =
        op.value === 'merge'
          ? shaField('value')
          : op.value === 'comment'
            ? '<textarea class="grow" required name="value" aria-label="Комментарий" placeholder="Комментарий"></textarea>'
            : '';
      $('#args').innerHTML = numberField + extra;
      $('#args [name=head]').value = reviewNumber;
    }
    if (op.value === 'checks') $('#args').innerHTML = shaField('head');
    $('#hostingHint').textContent =
      op.value === 'repo'
        ? 'Укажите имя личного проекта или ' +
          (provider.value === 'gitlab' ? 'числовой ID пространства/имя.' : 'организация/имя.')
        : 'Укажите полный путь проекта на сервере, включая подгруппы.';
    if (op.value === 'merge')
      $('#hostingHint').textContent =
        'Перед слиянием проверьте номер запроса, целевую ветку и полный SHA исходного коммита в подробностях PR / MR.';
    $('#submit').textContent = write ? 'Продолжить' : 'Показать';
    if (create) {
      $('#args [name=value]').value = state.branch;
      $('#args [name=base]').value = /^(release|hotfix)\//.test(state.branch) ? 'main' : 'develop';
    }
    output.textContent = '';
  }
  provider.onchange = () => {
    reviewNumber = '';
    project.value = prefs[prefix + ':' + provider.value] || '';
    refreshProfile();
    fields();
  };
  async function refreshProfile() {
    const service = provider.value;
    const label = $('#profile');
    label.textContent = 'Проверяем настройки...';
    try {
      const result = await invoke('hosting', {
        provider: service, project: '', op: 'profile', value: '', base: '', head: '',
      });
      if (service !== provider.value || !label.isConnected) return;
      const profile = JSON.parse(result);
      label.textContent = profile.host
        ? profile.host + (profile.connected ? ' (есть сеанс)' : ' (вход не выполнен)')
        : 'Укажите адрес сервера в аккаунтах';
    } catch (e) {
      if (service === provider.value) label.textContent = String(e);
    }
  }
  $('#accountSettings').onclick = () => {
    window.openAccounts(provider.value);
    box.addEventListener('close', () => {
      if (provider.isConnected) refreshProfile();
    }, {once:true});
  };
  op.value = initial;
  provider.onchange();
  op.onchange = fields;
  project.oninput = () => {
    reviewNumber = '';
    generation++;
    output.textContent = '';
  };
  $('#args').oninput = (e) => {
    generation++;
    if (reviews.has(op.value) && e.target.name === 'head') reviewNumber = e.target.value;
    output.textContent = '';
  };
  $('#host').onsubmit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    const args = {
      provider: provider.value,
      project: project.value.trim(),
      op: op.value,
      value: form.get('value')?.trim() || '',
      base: form.get('base')?.trim() || '',
      head: form.get('head')?.trim() || '',
    };
    if (!args.project) return;
    const token = ++generation;
    const active = () => id === revision && generation === token;
    let locked = false;
    const write = writes.has(args.op);
    output.textContent = 'Загрузка...';
    try {
      if (write) {
        const server = await invoke('hosting', { ...args, op: 'server', base: '', head: '', value: '' });
        if (!active()) return;
        const detail = [
          args.provider,
          server,
          args.project,
          (reviews.has(args.op) ? 'PR / MR № ' : '') + args.head + (args.base ? ' -> ' + args.base : ''),
          args.value,
        ]
          .filter(Boolean)
          .join('\n');
        const title = op.selectedOptions[0].textContent + '?';
        const reports = ['create', 'merge'].includes(args.op) ? [await previewRequest(state.path, args)] : [];
        if (!active()) return;
        if (!(await confirmMerge(title, detail, 'Подтвердить', reports)) || !active()) {
          output.textContent = '';
          return;
        }
        locked = true;
        pending = true;
        $('#workspace').inert = $('header').inert = true;
      }
      prefs[prefix] = args.provider;
      if (args.op !== 'repo') prefs[prefix + ':' + args.provider] = args.project;
      const result = await invoke('hosting', args);
      if (active()) output.textContent = result || (write ? 'Готово' : 'Список пуст');
    } catch (e) {
      if (active()) output.textContent = String(e);
    } finally {
      if (locked) {
        pending = false;
        $('#workspace').inert = $('header').inert = false;
      }
    }
  };
}

async function reviews(id) {
  const toolbar =
    '<div class="tools">' +
    btn('reviewNew', 'Создать PR / MR', 'plus', 'primary') +
    btn('hosting', 'Настройки и действия', 'server') +
    btn('oauth', 'Аккаунты', 'server') +
    '</div>';
  main.innerHTML = toolbar + '<div class="cards">Загрузка...</div>';
  const prefix = 'host:' + state.path;
  let provider = prefs[prefix],
    project = provider && prefs[prefix + ':' + provider];
  if (!project) {
    try {
      const remote = (await action('origin')).trim().replace(/^git@([^:]+):/, 'https://$1/');
      if (id !== revision) return;
      const url = new URL(remote);
      for (const key of ['github', 'gitlab', 'forgejo']) {
        const info = await invoke('hosting', {
          provider: key,
          project: '',
          op: 'profile',
          base: '',
          head: '',
          value: '',
        }).catch(() => '');
        if (!info) continue;
        const address = JSON.parse(info).host;
        if (!address) continue;
        const host = new URL(address);
        if (host.host !== url.host) continue;
        const base = host.pathname.replace(/\/$/, '');
        if (!url.pathname.startsWith(base + '/')) continue;
        const rel = url.pathname.slice(base.length);
        project = rel.replace(/^\//, '').replace(/\.git$/, '');
        provider = key;
        break;
      }
    } catch {
      /* A local repository may not have a network origin. */
    }
  }
  if (id !== revision) return;
  if (!project) {
    $('.cards').textContent = 'Укажите сервер и проект в настройках запросов.';
    return;
  }
  prefs[prefix] = provider;
  prefs[prefix + ':' + provider] = project;
  state.profile = { provider, project };
  const type = provider === 'gitlab' ? 'MR' : 'PR';
  try {
    const raw = await invoke('hosting', { provider, project, op: 'reviews', value: '', base: '', head: '' });
    if (id !== revision) return;
    const items = JSON.parse(raw);
    state.reviews = items;
    $('.cards').innerHTML =
      items
        .map(
          (r, i) =>
            `<section class="block card"><span class="cap">${type} #${esc(r.number)}</span><h2>${esc(r.title)}</h2><div class="bar">${tag(r.from)} -> ${tag(r.to, 1)}</div><p>${esc(r.status)}</p>${btn('review:' + i, 'Посмотреть изменения', 'file', 'outline')}${btn('discussion:' + i, 'Обсуждение', 'pr')}</section>`,
        )
        .join('') || '<p>Нет открытых запросов</p>';
  } catch (e) {
    if (id === revision) $('.cards').textContent = String(e);
  }
}
async function showReview(i) {
  const id = revision,
    item = state.reviews[i],
    profile = state.profile;
  const raw = await invoke('hosting', {
    ...profile,
    op: 'review-diff',
    value: '',
    base: '',
    head: String(item.number),
  });
  if (id !== revision) return;
  state.snapshot = { ...item, files: parsePatch(raw), type: profile.provider === 'gitlab' ? 'MR' : 'PR' };
  state.file = 0;
  return render('reviewDiff');
}

async function newReview() {
  const id = revision,
    path = state.path;
  const refs = (await action('branches')).split(/\r?\n/).filter((r) => r && r !== state.branch);
  if (id !== revision) return;
  const base = /^(release|hotfix)\//.test(state.branch) ? 'main' : 'develop';
  const prefix = 'host:' + path;
  const platforms = { forgejo: 'PR - Forgejo', gitlab: 'MR - GitLab', github: 'PR - GitHub' };
  modal(
    'Новый запрос на слияние',
    tag(state.branch) +
      `<form id="newReview">
      <select id="type" aria-label="Платформа">${Object.entries(platforms)
        .map(([v, k]) => '<option value="' + v + '">' + k + '</option>')
        .join('')}</select>
      <label>Проект<input name="project" placeholder="Владелец/проект" required></label>
      <label>Целевая ветка<input id="target" list="refs" required value="${esc(refs.includes(base) ? base : refs[0] || base)}"><datalist id="refs">${refs.map((name) => '<option>' + esc(name) + '</option>').join('')}</datalist></label>
      <label>Заголовок<input id="subject" required value="${esc(state.branch)}"></label>
      <small id="preview"></small>
      <button class="primary">${icon('pr')}Создать PR / MR</button></form>`,
  );
  const form = $('#newReview'),
    type = $('#type'),
    target = $('#target');
  type.value = prefs[prefix] || 'forgejo';
  type.onchange = () => (form.elements.project.value = prefs[prefix + ':' + type.value] || '');
  target.oninput = () =>
    ($('#preview').textContent =
      state.branch + ' -> ' + target.value + ' - Исходная ветка должна быть отправлена на сервер.');
  type.onchange();
  target.oninput();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const args = {
      provider: type.value,
      project: form.elements.project.value.trim(),
      op: 'create',
      value: $('#subject').value.trim(),
      base: target.value.trim(),
      head: state.branch,
    };
    box.close();
    lock(true);
    try {
      const server = await invoke('hosting', { ...args, op: 'server' });
      if (
        !(await confirmMerge(
          'Создать запрос на слияние?',
          [server, args.project, args.head + ' -> ' + args.base, args.value].join('\n'),
          'Создать запрос',
          [previewRequest(path, args)],
        ))
      )
        return;
      const result = await invoke('hosting', args);
      prefs[prefix] = args.provider;
      prefs[prefix + ':' + args.provider] = args.project;
      state.log.unshift('Создан запрос - ' + args.value);
      await render('reviews');
      message(result || 'Создан запрос');
    } catch (error) {
      failure(error);
    } finally {
      lock(false);
    }
  };
}
