(() => {
  const providers = {
    'GitHub.com': 'https://github.com',
    'GitHub Enterprise Server': '',
    Forgejo: '',
    'GitLab.com': 'https://gitlab.com',
    'GitLab Self-Managed': '',
  };
  const ignores = {
    Базовый: ['.env', '.env.*', '!.env.example', '.DS_Store', 'Thumbs.db'],
    'Node.js': ['node_modules/', 'dist/'],
    Python: ['__pycache__/', '.venv/', '*.pyc'],
    '.NET': ['bin/', 'obj/', '.vs/'],
    Rust: ['/target/'],
  };
  const html = (value) => String(value).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const normalize = (path) => path.trim().replaceAll('\\', '/').replace(/\/+$/, '');
  const folderName = (path) => normalize(path).split('/').pop();
  const pathKey = (path) => (/^[a-z]:/i.test(path) ? normalize(path).toLowerCase() : normalize(path));
  const slug = /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u;
  function httpsEndpoint(text) {
    try {
      const url = new URL(text);
      return (
        /^https:\/\/[^/]/i.test(text) &&
        !/[\s\\?#@]/.test(text) &&
        !url.username &&
        !url.password &&
        url.hostname
      );
    } catch {
      return false;
    }
  }
  function validRemote(value) {
    if (httpsEndpoint(value)) return new URL(value).pathname.length > 1;
    return /^(?:git@[\w.-]+:|ssh:\/\/git@[\w.-]+(?::\d+)?\/)[\p{L}\p{N}_./-]+$/u.test(value);
  }
  function generatedRemote(data) {
    if (data.mode === 'Готовый URL') return data.url.trim();
    if (!data.namespace.trim() || data.provider.startsWith('GitLab'))
      return (
        data.host +
        ' - ' +
        [data.namespace.trim(), data.project.trim()].filter(Boolean).join('/') +
        ' - URL после создания'
      );
    return (
      data.host.trim().replace(/\/+$/, '') + '/' + data.namespace.trim() + '/' + data.project.trim() + '.git'
    );
  }
  function previewFiles(data) {
    const rules = ignores['Базовый'].concat(data.ignore === 'Базовый' ? [] : ignores[data.ignore]);
    return { 'README.md': ['# ' + folderName(data.path)], '.gitignore': rules };
  }
  function validate(step, data, paths) {
    if (step === 0) {
      const path = normalize(data.path);
      if (
        !/^(?:[a-z]:\/|\/).+/i.test(path) ||
        /[\x00-\x1f]/.test(path) ||
        path.split('/').some((s) => ['.git', '.', '..'].includes(s.toLowerCase())) ||
        !folderName(path).trim()
      )
        return [
          'path',
          'Укажите полный путь к папке проекта, например D:\\Work\\demo или /home/user/Code/demo.',
        ];
      if (paths.some((p) => pathKey(p) === pathKey(path)))
        return ['path', 'Эта рабочая копия уже есть в каталоге. Укажите другую папку.'];
      if (
        !data.branch
          .split('/')
          .every((part) => slug.test(part) && !part.endsWith('.') && !part.endsWith('.lock')) ||
        data.branch.startsWith('-') ||
        data.branch.includes('..') ||
        data.branch === 'HEAD'
      )
        return ['branch', 'Проверьте имя ветки. Пример — main или feature/start.'];
      if (!data.author.trim() || /[<>]/.test(data.author))
        return ['author', 'Укажите имя автора без угловых скобок.'];
      if (!/^[^@\s<>]+@[^@\s<>]+$/.test(data.email.trim())) return ['email', 'Проверьте адрес автора.'];
      if (!data.title.trim()) return ['title', 'Введите сообщение первого коммита.'];
    }
    if (step === 1) {
      if (data.mode === 'Готовый URL') {
        if (!validRemote(data.url.trim())) return ['url', 'Введите адрес HTTPS или SSH без пароля и токена.'];
      } else {
        if (!httpsEndpoint(data.host.trim()))
          return ['host', 'Нужен адрес HTTPS без логина, пароля и параметров.'];
        const namespaces = data.namespace.trim().split('/');
        if (
          (data.namespace.trim() && !namespaces.every((name) => slug.test(name))) ||
          (!data.provider.startsWith('GitLab') && namespaces.length !== 1)
        )
          return ['namespace', 'Проверьте владельца. Подгруппы через / доступны для GitLab.'];
        if (
          data.provider.startsWith('GitLab') &&
          data.namespace.trim() &&
          !/^\d+$/.test(data.namespace.trim())
        )
          return ['namespace', 'Укажите числовой namespace_id группы или оставьте поле пустым.'];
        if (!slug.test(data.project.trim()) || data.project.trim().endsWith('.git'))
          return ['project', 'Введите имя без пробелов и суффикса .git.'];
      }
    }
  }

  const providerId = (data) =>
    data.provider.startsWith('GitLab') ? 'gitlab' : data.provider.startsWith('GitHub') ? 'github' : 'forgejo';
  window.startSetup = function (existing = false, context = {}) {
    if (document.getElementById('egit-setup')) return;
    const terminal = document.documentElement.hasAttribute('data-theme');
    const wrapper = document.createElement('div');
    wrapper.id = 'egit-setup';
    wrapper.hidden = false;
    const root = wrapper.attachShadow({ mode: 'open' });
    root.innerHTML =
      '<link rel="stylesheet" href="setup.css"><dialog aria-labelledby="setup-title"><form novalidate></form></dialog>';
    document.body.append(wrapper);
    const dialog = root.querySelector('dialog');
    const form = root.querySelector('form');
    dialog.classList.toggle('terminal', terminal);
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    dialog.addEventListener('close', () => wrapper.remove());
    const data = {
      path: context.path || '',
      branch: context.branch || 'main',
      author: '',
      email: '',
      title: 'Первый коммит',
      ignore: 'Базовый',
      destination: 'Только локально',
      mode: context.remote ? 'Готовый URL' : 'Новый репозиторий',
      provider: 'GitHub.com',
      host: providers['GitHub.com'],
      namespace: '',
      project: context.name || '',
      visibility: 'Приватный',
      url: context.remote || '',
    };
    const paths = context.paths || [];
    let step = existing ? 1 : 0;
    const upload = () => existing || data.destination === 'На сервер';
    const publicRepo = () => upload() && data.mode === 'Новый репозиторий' && data.visibility === 'Публичный';
    const field = (key, label, attrs = '') =>
      '<label>' +
      label +
      '<input autocomplete="off" name="' +
      key +
      '" value="' +
      html(data[key]) +
      '" ' +
      attrs +
      '></label>';
    const select = (key, label, items) =>
      '<label>' +
      label +
      '<select name="' +
      key +
      '">' +
      items
        .map((item) => '<option ' + (item === data[key] ? 'selected' : '') + '>' + html(item) + '</option>')
        .join('') +
      '</select></label>';
    const choices = (key, values) =>
      '<div class="choices">' +
      values
        .map(
          (value) =>
            '<button type="button" data-choice="' +
            key +
            '" aria-pressed="' +
            (value === data[key]) +
            '">' +
            value +
            '</button>',
        )
        .join('') +
      '</div>';
    const line = (label, value) => '<dt>' + label + '</dt><dd>' + html(value) + '</dd>';

    function local() {
      return (
        choices('destination', ['Только локально', 'На сервер']) +
        field('path', 'Папка без Git', 'spellcheck="false"') +
        '<button type="button" data-cmd="choose">Выбрать папку...</button>' +
        '<div class="pair">' +
        field('branch', 'Первая ветка') +
        select('ignore', 'Шаблон .gitignore', Object.keys(ignores)) +
        '</div>' +
        '<div class="pair">' +
        field('author', 'Автор в этом проекте') +
        field('email', 'Почта автора', 'type="email"') +
        '</div>' +
        field('title', 'Первый коммит') +
        '<small>В первый коммит попадут только созданные EGit README.md и .gitignore. Существующие файлы останутся нетронутыми.</small>'
      );
    }
    function server() {
      const gitlab = data.provider.startsWith('GitLab');
      return (
        '<div class="source">' +
        html(data.path) +
        ' - ' +
        html(data.branch) +
        '</div>' +
        choices('mode', ['Новый репозиторий', 'Готовый URL']) +
        (data.mode === 'Готовый URL'
          ? field(
              'url',
              'Адрес для клонирования',
              'placeholder="git@host:team/repo.git" spellcheck="false"',
            ) +
            '<small>Используйте HTTPS или SSH. Сохраняются текущие права и видимость на сервере. Не вводите токен или пароль.</small>'
          : '<div class="pair">' +
            select('provider', 'Платформа', Object.keys(providers)) +
            field('host', 'Адрес сервера', data.provider.endsWith('.com') ? 'readonly' : '') +
            '</div>' +
            '<div class="pair">' +
            field(
              'namespace',
              gitlab ? 'ID группы или пусто для личного' : 'Организация или пусто для личного',
            ) +
            field('project', 'Репозиторий') +
            '</div>' +
            choices('visibility', ['Приватный', 'Публичный']) +
            (publicRepo()
              ? '<small class="warn">После публикации код и история будут доступны всем с доступом к серверу.</small>'
              : '<small>Только для участников с доступом к проекту.</small>'))
      );
    }
    function review() {
      const files = previewFiles(data);
      const changesRemote = existing && context.remote && context.remote !== generatedRemote(data);
      return (
        '<dl>' +
        line('Папка', data.path) +
        (!existing && paths.some((p) => pathKey(p).startsWith(pathKey(data.path) + '/'))
          ? line('Вложенные Git', 'В каталоге есть отдельные проекты. В первый коммит они не входят.')
          : '') +
        (!existing && paths.some((p) => pathKey(data.path).startsWith(pathKey(p) + '/'))
          ? line('Внешний Git', 'Папка внутри рабочей копии. Будет создан отдельный вложенный проект.')
          : '') +
        line('Ветка', data.branch) +
        (existing
          ? ''
          : line('Автор', data.author + ' <' + data.email + '>') +
            line('Коммит', data.title) +
            line('Файлы', Object.keys(files).join(', ')) +
            line('Исключения', files['.gitignore'].join(' '))) +
        (upload()
          ? (changesRemote ? line('Прежний origin', context.remote) : '') +
            line(changesRemote ? 'Новый origin' : 'origin', generatedRemote(data)) +
            line('Доступ', data.mode === 'Готовый URL' ? 'Определяется сервером' : data.visibility) +
            line('Отправка', data.branch + ' -> origin/' + data.branch)
          : line('Назначение', 'Только на этом компьютере')) +
        '</dl>' +
        (upload() ? '<small>Проверьте адрес и видимость. Отправка выполняется без force push.</small>' : '') +
        (publicRepo()
          ? '<label class="confirm"><input type="checkbox" name="confirm">Подтверждаю публичную видимость репозитория</label>'
          : '')
      );
    }

    function render(focus) {
      const steps = existing ? [1, 2] : upload() ? [0, 1, 2] : [0, 2];
      const titles = ['Папка и коммит', 'Сервер', 'Проверка'];
      const caption =
        step === 2
          ? upload()
            ? 'Создать и отправить'
            : 'Создать Git'
          : step === 0 && upload()
            ? 'Настроить сервер'
            : 'Проверить';
      form.innerHTML =
        '<header><h2 id="setup-title">' +
        (existing ? 'Настройка origin' : 'Создать Git') +
        '</h2><button type="button" data-cmd="cancel">Закрыть - Esc</button></header>' +
        '<ol>' +
        steps
          .map(
            (s, i) =>
              '<li ' +
              (s === step ? 'aria-current="step"' : '') +
              '><b>' +
              (s < step ? '✓' : '0' + (i + 1)) +
              '</b>' +
              titles[s] +
              '</li>',
          )
          .join('') +
        '</ol>' +
        '<section>' +
        [local, server, review][step]() +
        '<div role="alert"></div></section>' +
        '<footer>' +
        (step !== steps[0] ? '<button type="button" data-cmd="back">Назад</button>' : '') +
        '<small>Изменения после подтверждения</small><button type="submit">' +
        caption +
        '</button></footer>';
      if (!dialog.open) dialog.showModal();
      const target = focus ? form.querySelector(focus) : null;
      (target || form.querySelector('input:not([readonly]),select,button[type=submit]')).focus();
    }

    function capture() {
      for (const [key, value] of new FormData(form)) if (key !== 'confirm') data[key] = value;
    }
    let busy = false;
    dialog.oncancel = (e) => {
      if (busy) e.preventDefault();
    };
    form.onclick = async (e) => {
      const { choice, cmd } = e.target.dataset;
      if (cmd === 'cancel') return dialog.close();
      if (!cmd && !choice) return;
      capture();
      if (cmd === 'choose') {
        try {
          const path = await invoke('choose', { root: data.path || state.root });
          if (path) {
            data.path = path;
            render('[name=path]');
          }
        } catch (e) {
          form.querySelector('[role=alert]').textContent = String(e);
        }
        return;
      }
      if (cmd === 'back') {
        step = step === 2 && upload() ? 1 : 0;
        return render();
      }
      data[choice] = e.target.textContent;
      render('[data-choice="' + choice + '"][aria-pressed=true]');
    };
    form.onchange = async (e) => {
      if (e.target.name !== 'provider') return;
      capture();
      data.host = providers[data.provider];
      render('[name=provider]');
      const chosen = data.provider;
      if (!data.host) {
        try {
          const info = await invoke('hosting', {
            provider: providerId(data),
            project: '',
            op: 'profile',
            value: '',
            base: '',
            head: '',
          });
          if (data.provider === chosen && form.elements.host && !form.elements.host.value) {
            data.host = JSON.parse(info).host;
            form.elements.host.value = data.host;
          }
        } catch (e) {
          if (data.provider === chosen) form.querySelector('[role=alert]').textContent = String(e);
        }
      }
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      capture();
      let issue = validate(step, data, paths);
      if (step === 2 && publicRepo() && !form.elements.confirm.checked)
        issue = ['confirm', 'Проверьте и подтвердите видимость.'];
      if (issue) {
        const [key, message] = issue;
        const input = form.elements.namedItem(key);
        form.querySelector('[role=alert]').textContent = message;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      if (step === 0) {
        data.path = normalize(data.path);
        const name = folderName(data.path);
        if (!data.project || data.project === data.previousName) data.project = name;
        data.previousName = name;
        step = upload() ? 1 : 2;
        return render();
      }
      if (step === 1) {
        step = 2;
        return render();
      }

      if (busy) return;
      busy = true;
      form.inert = true;
      const alert = form.querySelector('[role=alert]');
      alert.textContent = 'Выполнение...';
      const provider = providerId(data),
        path = data.path;
      const project = [data.namespace.trim(), data.project.trim()].filter(Boolean).join('/');
      const api = (op) => invoke('hosting', { provider, project, op, value: '', base: '', head: '' });
      const completed = [];
      try {
        if (upload() && data.mode !== 'Готовый URL') {
          const info = await api('profile');
          if (JSON.parse(info).host.replace(/\/+$/, '') !== data.host.trim().replace(/\/+$/, ''))
            throw Error(
              'Адрес отличается от профиля. Проверьте раздел «Аккаунты» и выберите нужный сервер.',
            );
        }
        if (!existing) {
          await invoke('init', { path, branch: data.branch });
          completed.push('Инициализация Git');
          await action('identity', data.author.trim() + ' <' + data.email.trim() + '>', path);
          const created = (await invoke('seed', { path, ignore: data.ignore }))
            .trim()
            .split(/\r?\n/)
            .filter(Boolean);
          if (!created.length)
            throw Error('Файлы уже существуют. Выберите содержимое первого коммита вручную.');
          for (const file of created) await invoke('stage', { path, file, staged: true });
          await invoke('commit', { path, message: data.title });
          completed.push('Первый коммит');
        }
        if (upload()) {
          const remote =
            data.mode === 'Готовый URL' ? data.url.trim() : await api(publicRepo() ? 'public-repo' : 'repo');
          if (data.mode !== 'Готовый URL') completed.push('Проект ' + remote);
          await action('remote', remote, path);
          completed.push('Добавлен origin');
          await action('push', '', path);
          completed.push('Отправка ветки');
        }
        dialog.close();
        await openRepo(path, false, { view: 'history' });
        state.log.unshift(...completed);
        message(completed.join(' - '));
      } catch (e) {
        if (completed.length) {
          dialog.close();
          await openRepo(path, false, { view: 'changes' });
          state.log.unshift(...completed);
          failure('Выполнено: ' + completed.join(', ') + '. ' + String(e));
        } else alert.textContent = String(e);
      } finally {
        busy = false;
        form.inert = false;
      }
    };
    render();
  };
})();
