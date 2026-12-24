(() => {
  const providers = {
    'GitHub.com': 'https://github.com',
    'GitHub Enterprise Server': '',
    Forgejo: '',
    'GitLab.com': 'https://gitlab.com',
    'GitLab Self-Managed': '',
  };
  const ignores = {
    basic: ['.env', '.env.*', '!.env.example', '.DS_Store', 'Thumbs.db'],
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
    if (data.mode === 'existing') return data.url.trim();
    if (!data.namespace.trim() || data.provider.startsWith('GitLab'))
      return (
        data.host +
        ' ' +
        [data.namespace.trim(), data.project.trim()].filter(Boolean).join('/') +
        ' (' + t('ops.generated') + ')'
      );
    return (
      data.host.trim().replace(/\/+$/, '') + '/' + data.namespace.trim() + '/' + data.project.trim() + '.git'
    );
  }
  function previewFiles(data) {
    const rules = ignores['basic'].concat(data.ignore === 'basic' ? [] : ignores[data.ignore]);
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
          t('ops.invalidPath', {windows: 'D:\\Work\\demo', linux: '/home/user/Code/demo'}),
        ];
      if (paths.some((p) => pathKey(p) === pathKey(path)))
        return ['path', t('ops.duplicate')];
      if (
        !data.branch
          .split('/')
          .every((part) => slug.test(part) && !part.endsWith('.') && !part.endsWith('.lock')) ||
        data.branch.startsWith('-') ||
        data.branch.includes('..') ||
        data.branch === 'HEAD'
      )
        return ['branch', t('ops.invalidBranch')];
      if (!data.author.trim() || /[<>]/.test(data.author))
        return ['author', t('ops.invalidAuthor')];
      if (!/^[^@\s<>]+@[^@\s<>]+$/.test(data.email.trim())) return ['email', t('ops.invalidEmail')];
      if (!data.title.trim()) return ['title', t('ops.missingTitle')];
    }
    if (step === 1) {
      if (data.mode === 'existing') {
        if (!validRemote(data.url.trim())) return ['url', t('ops.invalidUrl')];
      } else {
        if (!httpsEndpoint(data.host.trim()))
          return ['host', t('ops.invalidHost')];
        const namespaces = data.namespace.trim().split('/');
        if (
          (data.namespace.trim() && !namespaces.every((name) => slug.test(name))) ||
          (!data.provider.startsWith('GitLab') && namespaces.length !== 1)
        )
          return ['namespace', t('ops.invalidOwner')];
        if (
          data.provider.startsWith('GitLab') &&
          data.namespace.trim() &&
          !/^\d+$/.test(data.namespace.trim())
        )
          return ['namespace', t('ops.invalidGroup')];
        if (!slug.test(data.project.trim()) || data.project.trim().endsWith('.git'))
          return ['project', t('ops.invalidProject')];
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
      '<link rel="stylesheet" href="setup.css">' +
      '<link rel="stylesheet" href="dialog-controls.css">' +
      '<link rel="stylesheet" href="dropdown.css">' +
      '<link rel="stylesheet" href="tooltip.css">' +
      '<dialog aria-labelledby="setup-title"><form novalidate></form></dialog>';
    const ready = [...root.querySelectorAll('link')].map(link => new Promise(resolve => {
      link.onload = link.onerror = resolve;
    }));
    window.watchTooltips?.(root);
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
      title: t('ops.initialCommit'),
      ignore: 'basic',
      destination: 'local',
      mode: context.remote ? 'existing' : 'newRepo',
      account: 'github',
      provider: 'GitHub.com',
      host: providers['GitHub.com'],
      namespace: '',
      project: context.name || '',
      visibility: 'private',
      url: context.remote || '',
    };
    const paths = context.paths || [];
    let step = existing ? 1 : 0;
    const upload = () => existing || data.destination === 'upload';
    const publicRepo = () => upload() && data.mode === 'newRepo' && data.visibility === 'public';
    const labels = {
      basic: t('ops.basic'),
      existing: t('ops.existingUrl'),
      local: t('ops.localOnly'),
      newRepo: t('ops.newRepo'),
      private: t('ops.private'),
      upload: t('ops.upload'),
      public: t('ops.public'),
    };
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
        .map((item) => '<option value="' + html(item) + '" ' + (item === data[key] ? 'selected' : '') + '>' + html(labels[item] || item) + '</option>')
        .join('') +
      '</select></label>';
    const choices = (key, values) =>
      '<div class="choices">' +
      values
        .map(
          (value) =>
            '<button type="button" data-choice="' +
            key +
            '" data-value="' + value + '" aria-pressed="' +
            (value === data[key]) +
            '">' +
            html(labels[value]) +
            '</button>',
        )
        .join('') +
      '</div>';
    const line = (label, value) => '<dt>' + label + '</dt><dd>' + html(value) + '</dd>';

    function local() {
      return (
        choices('destination', ['local', 'upload']) +
        field('path', t('ops.folderNoGit'), 'spellcheck="false"') +
        '<button type="button" data-cmd="choose">' + t('ops.chooseFolder') + '</button>' +
        '<div class="pair">' +
        field('branch', t('ops.initialBranch')) +
        select('ignore', t('ops.ignore'), Object.keys(ignores)) +
        '</div>' +
        '<div class="pair">' +
        field('author', t('ops.projectAuthor')) +
        field('email', t('ops.email'), 'type="email"') +
        '</div>' +
        field('title', t('ops.initialCommit')) +
        '<small>' + t('ops.seedHint') + '</small>'
      );
    }
    const profiles = new Map();
    for(const kind of ['github','gitlab','forgejo']){
      window.accountList?.(kind).then(list=>{
        profiles.set(kind,list);
        if(!form.elements.account || providerId(data)!==kind || busy)return;
        const picker=form.elements.account;
        picker.innerHTML=accountOptions();
      }).catch(()=>{});
    }
    function accountOptions(){
      const kind=providerId(data);
      return (profiles.get(kind)||[{provider:kind}]).map(p=>
        '<option value="'+html(p.provider)+'" '+(p.provider===data.account?'selected':'')+'>'+html(p.provider+(p.host?' ('+p.host+')':''))+'</option>').join('');
    }
    function server() {
      const gitlab = data.provider.startsWith('GitLab');
      return (
        '<div class="source">' +
        html(data.path) +
        ' ' +
        html(data.branch) +
        '</div>' +
        choices('mode', ['newRepo', 'existing']) +
        (data.mode === 'existing'
          ? field(
              'url',
              t('ops.cloneUrl'),
              'placeholder="git@host:team/repo.git" spellcheck="false"',
            ) +
            '<small>' + t('ops.existingHint') + '</small>'
          : '<div class="pair">' +
            select('provider', t('ops.platform'), Object.keys(providers)) +
            '<label>'+t('ops.profileName')+'<select name="account">'+accountOptions()+'</select></label></div><div>' +
            field('host', t('ops.host'), data.provider.endsWith('.com') ? 'readonly' : '') +
            '</div>' +
            '<div class="pair">' +
            field(
              'namespace',
              gitlab ? t('ops.group') : t('ops.org'),
            ) +
            field('project', t('ops.repo')) +
            '</div>' +
            choices('visibility', ['private', 'public']) +
            (publicRepo()
              ? '<small class="warn">' + t('ops.publicHint') + '</small>'
              : '<small>' + t('ops.privateHint') + '</small>'))
      );
    }
    function review() {
      const files = previewFiles(data);
      const changesRemote = existing && context.remote && context.remote !== generatedRemote(data);
      return (
        '<dl>' +
        line(t('ops.folder'), data.path) +
        (!existing && paths.some((p) => pathKey(p).startsWith(pathKey(data.path) + '/'))
          ? line(t('ops.nested'), t('ops.nestedHint'))
          : '') +
        (!existing && paths.some((p) => pathKey(data.path).startsWith(pathKey(p) + '/'))
          ? line(t('ops.parent'), t('ops.parentHint'))
          : '') +
        line(t('ops.branch'), data.branch) +
        (existing
          ? ''
          : line(t('ops.author'), data.author + ' <' + data.email + '>') +
            line(t('ops.commit'), data.title) +
            line(t('ops.files'), Object.keys(files).join(', ')) +
            line(t('ops.exclusions'), files['.gitignore'].join(' '))) +
        (upload()
          ? (changesRemote ? line(t('ops.oldOrigin'), context.remote) : '') +
            line(changesRemote ? t('ops.newOrigin') : 'origin', generatedRemote(data)) +
            line(t('ops.access'), data.mode === 'existing' ? t('ops.serverAccess') : labels[data.visibility]) +
            line(t('ops.sending'), t('ops.route', {from: data.branch, to: 'origin/' + data.branch}))
          : line(t('ops.destination'), t('ops.computer'))) +
        '</dl>' +
        (upload() ? '<small>' + t('ops.verifyRemote') + '</small>' : '') +
        (publicRepo()
          ? '<label class="confirm"><input type="checkbox" name="confirm">' + t('ops.confirmPublic') + '</label>'
          : '')
      );
    }

    function render(focus) {
      const steps = existing ? [1, 2] : upload() ? [0, 1, 2] : [0, 2];
      const titles = [t('ops.folderCommit'), t('ops.server'), t('ops.verify')];
      const caption =
        step === 2
          ? upload()
            ? t('ops.createPush')
            : t('ops.createGit')
          : step === 0 && upload()
            ? t('ops.setupServer')
            : t('ops.check');
      form.innerHTML =
        '<header><h2 id="setup-title">' +
        (existing ? t('ops.setupOrigin') : t('ops.createGit')) +
        '</h2><button type="button" data-cmd="cancel" data-tip="' + html(t('ops.close')) +
        '" aria-label="' + html(t('ui.close')) + '">' +
        (terminal ? t('ops.close') : window.explorerIcon('close', 17)) + '</button></header>' +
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
        (step !== steps[0] ? '<button type="button" data-cmd="back">' + t('ops.back') + '</button>' : '') +
        '<small>' + t('ops.applyHint') + '</small><button type="submit">' +
        caption +
        '</button></footer>';
      window.mountDropdowns?.(form);
      if (!dialog.open) dialog.showModal();
      const target = focus ? form.querySelector(focus) : null;
      const control = target?.matches('select[hidden]') ? target.nextElementSibling : target;
      (control || form.querySelector('input:not([readonly]),select:not([hidden]),.egSelect,button[type=submit]')).focus();
    }

    function capture() {
      for (const [key, value] of new FormData(form)) if (key !== 'confirm') data[key] = value;
    }
    let busy = false;
    dialog.oncancel = (e) => {
      if (busy) e.preventDefault();
    };
    form.onclick = async (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      const { choice, cmd } = button.dataset;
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
      data[choice] = button.dataset.value;
      render('[data-choice="' + choice + '"][aria-pressed=true]');
    };
    form.onchange = async (e) => {
      if(e.target.name==='account'){
        capture();
        const p=profiles.get(providerId(data))?.find(p=>p.provider===data.account);
        if(p?.host){
          data.host=p.host;
          if(data.account.startsWith('gitlab'))data.provider=p.host===providers['GitLab.com']?'GitLab.com':'GitLab Self-Managed';
          if(data.account.startsWith('github'))data.provider=p.host===providers['GitHub.com']?'GitHub.com':'GitHub Enterprise Server';
        }
        return render('[name=account]');
      }
      if (e.target.name !== 'provider') return;
      capture();
      data.account=providerId(data);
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
        issue = ['confirm', t('ops.verifyPublic')];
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
      alert.textContent = t('ops.running');
      const provider = data.account,
        path = data.path;
      const project = [data.namespace.trim(), data.project.trim()].filter(Boolean).join('/');
      const api = (op) => invoke('hosting', { provider, project, op, value: '', base: '', head: '' });
      const completed = [];
      try {
        if (upload() && data.mode !== 'existing') {
          const info = await api('profile');
          if (JSON.parse(info).host.replace(/\/+$/, '') !== data.host.trim().replace(/\/+$/, ''))
            throw Error(
              t('ops.wrongHost'),
            );
        }
        if (!existing) {
          await invoke('init', { path, branch: data.branch });
          completed.push(t('ops.initialized'));
          await action('identity', data.author.trim() + ' <' + data.email.trim() + '>', path);
          const created = (await invoke('seed', { path, ignore: data.ignore === 'basic' ? 'Базовый' : data.ignore }))
            .trim()
            .split(/\r?\n/)
            .filter(Boolean);
          if (!created.length)
            throw Error(t('ops.filesExist'));
          for (const file of created) await invoke('stage', { path, file, staged: true });
          await invoke('commit', { path, message: data.title });
          completed.push(t('ops.initialCommit'));
        }
        if (upload()) {
          const remote =
            data.mode === 'existing' ? data.url.trim() : await api(publicRepo() ? 'public-repo' : 'repo');
          if (data.mode !== 'existing') completed.push(t('ops.project') + ': ' + remote);
          await action('remote', remote, path);
          completed.push(t('ops.addedOrigin'));
          if(data.mode!=='existing')await invoke('bind_account',{path,provider});
          await action('push', '', path);
          completed.push(t('ops.pushed'));
        }
        dialog.close();
        await openRepo(path, false, { view: 'history' });
        state.log.unshift(...completed);
        message(completed.join(', '));
      } catch (e) {
        if (completed.length) {
          dialog.close();
          await openRepo(path, false, { view: 'changes' });
          state.log.unshift(...completed);
          failure(t('ops.completed', {action: completed.join(', ')}) + '. ' + String(e));
        } else alert.textContent = String(e);
      } finally {
        busy = false;
        form.inert = false;
      }
    };
    Promise.all(ready).then(() => {
      if (wrapper.isConnected) render();
    });
  };
})();
