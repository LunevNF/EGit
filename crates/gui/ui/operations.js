const commands = {
  get worktree() { return [t('ops.worktree'), t('ops.worktreeHint'), t('ops.worktreePath')]; },
  get branch() { return [t('ops.newBranch'), t('ops.newBranchHint'), t('ops.branchName')]; },
  get switch() { return [t('ops.switch'), t('ops.switchHint')]; },
  get merge() { return [t('ops.merge'), t('ops.mergeHint')]; },
  get tag() { return [t('ops.tag'), t('ops.tagHint'), t('ops.tagName')]; },
  get 'push-tag'() { return [t('ops.pushTag'), t('ops.pushTagHint'), t('ops.tagName')]; },
  get identity() { return [t('ops.save'), t('ops.identityHint'), t('ops.identity')]; },
  get 'cherry-pick'() { return [t('ops.cherryPick'), t('ops.cherryHint')]; },
  get revert() { return [t('ops.revert'), t('ops.revertHint')]; },
  get stash() { return [t('ops.stash'), t('ops.stashHint'), t('ops.stashName')]; },
  get pop() { return [t('ops.pop'), t('ops.popHint')]; },
  get fetch() { return [t('ops.fetch'), t('ops.fetchHint')]; },
  get pull() { return [t('ops.pull'), t('ops.pullHint')]; },
  get push() { return [t('ops.push'), t('ops.pushHint')]; },
  get remote() { return [t('ops.connect'), t('ops.remoteHint'), t('ops.remoteUrl')]; },
  get clone() { return [t('ops.clone'), t('ops.cloneHint')]; },
  get feature() { return [t('ops.feature'), t('ops.featureHint'), t('ops.featureName')]; },
  get release() { return [t('ops.release'), t('ops.releaseHint'), t('ops.version')]; },
  get hotfix() { return [t('ops.hotfix'), t('ops.hotfixHint'), t('ops.version')]; },
  get finish() { return [t('ops.finish'), t('ops.finishHint')]; },
  get continue() { return [t('ops.continue'), t('ops.continueHint')]; },
  get abort() { return [t('ops.abort'), t('ops.abortHint')]; },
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
    return message(t('ops.missing'));
  if (['remote', 'clone'].includes(op) && /^https?:\/\/[^/]*@/i.test(value))
    return message(t('ops.credentials'));
  if (op === 'push' || op === 'pull') {
    if (state.status.upstream_gone) return message(t('ops.gone'));
    if (op === 'pull' && !state.status.upstream) return message(t('ops.untracked'));
    value = state.status.upstream || 'origin/' + state.status.branch;
  }
  const [label, detail] = commands[op];
  const origin = { view: op === 'clone' ? 'history' : state.view, scroll: $('.operations')?.scrollTop || 0 };
  const context = op === 'clone' ? path : path + '\n' + t('ops.currentBranch', {branch: state.status.branch});
  const destination = op === 'push' ? t('ops.pushTo', {target: value}) : op === 'pull' ? t('ops.pullFrom', {target: value}) : value;
  const prompt = detail + '\n\n' + context + (value ? '\n' + destination : '');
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
  message('Git: ' + label + '…');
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
    state.log.unshift(label + (value ? ': ' + (op === 'remote' ? 'origin' : value) : ''));
    if (!$('dialog').open) message(t('ops.completed', {action: label}));
    if (result?.trim() && !$('dialog').open) dialog('Git: ' + label, result);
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
    if (list.isConnected) list.textContent = text || t('ops.noWorktrees');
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
  const label = server ? t('ops.server') : t('ops.branches');
  main.innerHTML = `<div class="bar"><h1>${label}</h1><span class="branch">${icon('branch')}${esc(branch)}</span>${server ? btn('oauth', t('ops.accounts'), 'server', 'spacer outline') + btn('hosting', t('ops.hosting'), 'branch', 'outline') : ''}</div><div class="operations">${t('ops.loading')}</div>`;
  const body = $('.operations');
  try {
    if (server) {
      const remotes = await read('remotes');
      if (id !== revision) return;
      body.innerHTML = `<div class="connectionSummary"><h2>${t('ops.connections')}</h2><pre>${esc(remotes || t('ops.noConnections'))}</pre></div>
 ${remotes.split(/\r?\n/).includes('origin') ? '' : btn('publish', t('ops.configureOrigin'), 'server', 'primary') + operation('remote')}
 <h2>${t('ops.sync')}</h2><div class="serverSync">${operation('fetch')}${operation('pull')}${operation('push')}</div>${operation('push-tag')}
 <h2>${t('ops.localSettings')}</h2>${operation('identity')}`;
    } else {
      const [branches, tags, stashes] = await Promise.all(['branches', 'tags', 'stashes'].map(read));
      if (id !== revision) return;
      const names = branches.split(/\r?\n/).filter(Boolean);
      body.innerHTML = `<div class="row"><h2>${t('ops.localBranches')}</h2>${btn('mergePreview', t('ops.checkMerge'), 'branch', 'outline')}</div>${operation('branch')}
 <div class="branches-list">${names
   .map(
     (name, i) => `<div class="operation"><span class="grow ell" title="${esc(name)}">${esc(name)}</span>
 ${name === branch ? `<span class="good">${t('ops.current')}</span>` : `<button data-index="${i}" data-op="switch" class="outline">${t('ops.switch')}</button><button class="outline advanced" data-index="${i}" data-op="merge">${t('ops.mergeInto')}</button>`}</div>`,
   )
   .join('')}</div>
 <h2>GitFlow</h2>${operation('feature')}${operation('release')}${operation('hotfix')}${operation('finish')}
 <h2>${t('ops.stashes')}</h2>${operation('stash')}
 ${stashes ? `<pre>${esc(stashes)}</pre>${operation('pop')}` : ''}
 <h2>${t('ops.tags')}</h2>${operation('tag')}<pre>${esc(tags || t('ops.noTags'))}</pre>
 <h2>${t('ops.conflicts')}</h2>${btn('conflict', t('ops.editor'), 'edit')}${operation('continue')}${operation('abort')}${btn('rebase', t('ops.rebaseTitle'), 'branch')}
 <section class="advanced"><h2>${t('ops.worktrees')}</h2>${operation('worktree')}<pre id="worktrees">${t('ops.loading')}</pre></section>`;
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
  main.innerHTML = `<div class="bar">${btn('server', t('ops.server'), 'back')}<h1>${t('ops.hosting')}</h1></div>
 <div class="operations">
 <form id="host"><div class="operation"><select id="provider" aria-label="${t('ops.service')}"><option value="forgejo">Forgejo</option><option value="github">GitHub</option><option value="gitlab">GitLab</option></select>
 <input class="grow" id="projectName" aria-label="${t('ops.remoteProject')}" placeholder="${t('ops.slug')}" required></div>
 <div class="operation"><span id="profile"></span><button type="button" id="accountSettings">${t('ops.accounts')}</button></div>
 <div class="operation"><select id="operation" aria-label="${t('ops.operation')}"><option value="list">${t('ops.openRequests')}</option><option value="create">${t('ops.createRequest')}</option>
 <option value="detail">${t('ops.requestDetails')}</option>
 <option value="comment">${t('ops.addComment')}</option>
 <option value="checks">${t('ops.checks')}</option>
 <option value="merge">${t('ops.mergeRequest')}</option>
 <option value="releases">${t('ops.releases')}</option><option value="release">${t('ops.publishRelease')}</option><option value="repo">${t('ops.createPrivate')}</option></select>
 <div id="args" class="row grow"></div><button id="submit" class="primary">${t('ops.show')}</button></div>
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
    '<input class="grow" name="head" required pattern="[1-9][0-9]*" inputmode="numeric" placeholder="' + t('ops.requestNumber') + '" aria-label="' + t('ops.requestNumber') + '">';
  const shaField = (name) =>
    `<input class="grow mono" name="${name}" required pattern="([a-fA-F0-9]{40}|[a-fA-F0-9]{64})" placeholder="${t('ops.sourceSha')}" aria-label="${t('ops.sourceSha')}">`;
  let reviewNumber = '';
  function fields() {
    generation++;
    const create = op.value === 'create',
      release = op.value === 'release';
    const write = writes.has(op.value);
    $('#args').innerHTML =
      (create || release
        ? `<input required class="grow" name="value" aria-label="${t('ops.title')}" placeholder="${t('ops.title')}">
 <input required class="grow" name="head" placeholder="${release ? t('ops.tagLabel') : t('ops.source')}" aria-label="${release ? t('ops.tagLabel') : t('ops.source')}" value="${release ? '' : esc(state.status.branch)}">`
        : '') +
      (create
        ? '<input required class="grow" name="base" placeholder="' + t('ops.target') + '" aria-label="' + t('ops.targetBranch') + '">'
        : '');
    if (reviews.has(op.value)) {
      const extra =
        op.value === 'merge'
          ? shaField('value')
          : op.value === 'comment'
            ? '<textarea class="grow" required name="value" aria-label="' + t('ops.comment') + '" placeholder="' + t('ops.comment') + '"></textarea>'
            : '';
      $('#args').innerHTML = numberField + extra;
      $('#args [name=head]').value = reviewNumber;
    }
    if (op.value === 'checks') $('#args').innerHTML = shaField('head');
    $('#hostingHint').textContent =
      op.value === 'repo'
        ? (provider.value === 'gitlab' ? t('ops.namespaceHint') : t('ops.ownerHint'))
        : t('ops.projectHint');
    if (op.value === 'merge')
      $('#hostingHint').textContent =
        t('ops.mergeHintSha');
    $('#submit').textContent = write ? t('ops.continue') : t('ops.show');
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
    label.textContent = t('ops.checkingProfile');
    try {
      const result = await invoke('hosting', {
        provider: service, project: '', op: 'profile', value: '', base: '', head: '',
      });
      if (service !== provider.value || !label.isConnected) return;
      const profile = JSON.parse(result);
      label.textContent = profile.host
        ? profile.host + ' (' + (profile.connected ? t('ops.signedIn') : t('ops.signedOut')) + ')'
        : t('ops.configureProfile');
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
    output.textContent = t('ops.loading');
    try {
      if (write) {
        const server = await invoke('hosting', { ...args, op: 'server', base: '', head: '', value: '' });
        if (!active()) return;
        const detail = [
          args.provider,
          server,
          args.project,
          (reviews.has(args.op) ? 'PR / MR #' : '') + (args.base ? t('ops.route', {from: args.head, to: args.base}) : args.head),
          args.value,
        ]
          .filter(Boolean)
          .join('\n');
        const title = op.selectedOptions[0].textContent + '?';
        const reports = ['create', 'merge'].includes(args.op) ? [await previewRequest(state.path, args)] : [];
        if (!active()) return;
        if (!(await confirmMerge(title, detail, t('ops.confirm'), reports)) || !active()) {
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
      if (active()) output.textContent = result || (write ? t('ops.done') : t('ops.empty'));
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
    btn('reviewNew', t('ops.createRequest'), 'plus', 'primary') +
    btn('hosting', t('ops.settings'), 'server') +
    btn('oauth', t('ops.accounts'), 'server') +
    '</div>';
  main.innerHTML = toolbar + '<div class="cards">' + t('ops.loading') + '</div>';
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
    $('.cards').textContent = t('ops.missingProfile');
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
            `<section class="block card"><span class="cap">${type} #${esc(r.number)}</span><h2>${esc(r.title)}</h2><div class="bar">${t('ops.route', {from: tag(r.from), to: tag(r.to, 1)})}</div><p>${esc(r.status)}</p>${btn('review:' + i, t('ops.changes'), 'file', 'outline')}${btn('discussion:' + i, t('ops.discussion'), 'pr')}</section>`,
        )
        .join('') || '<p>' + t('ops.noRequests') + '</p>';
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
  const platforms = { forgejo: 'PR Forgejo', gitlab: 'MR GitLab', github: 'PR GitHub' };
  modal(
    t('ops.newRequest'),
    tag(state.branch) +
      `<form id="newReview">
      <select id="type" aria-label="${t('ops.platform')}">${Object.entries(platforms)
        .map(([v, k]) => '<option value="' + v + '">' + k + '</option>')
        .join('')}</select>
      <label>${t('ops.project')}<input name="project" placeholder="${t('ops.slug')}" required></label>
      <label>${t('ops.targetBranch')}<input id="target" list="refs" required value="${esc(refs.includes(base) ? base : refs[0] || base)}"><datalist id="refs">${refs.map((name) => '<option>' + esc(name) + '</option>').join('')}</datalist></label>
      <label>${t('ops.title')}<input id="subject" required value="${esc(state.branch)}"></label>
      <small id="preview"></small>
      <button class="primary">${icon('pr')}${t('ops.createRequest')}</button></form>`,
  );
  const form = $('#newReview'),
    type = $('#type'),
    target = $('#target');
  type.value = prefs[prefix] || 'forgejo';
  type.onchange = () => (form.elements.project.value = prefs[prefix + ':' + type.value] || '');
  target.oninput = () =>
    ($('#preview').textContent =
      t('ops.route', {from: state.branch, to: target.value}) + '\n' + t('ops.pushSource'));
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
          t('ops.confirmRequest'),
          [server, args.project, t('ops.route', {from: args.head, to: args.base}), args.value].join('\n'),
          t('ops.submitRequest'),
          [previewRequest(path, args)],
        ))
      )
        return;
      const result = await invoke('hosting', args);
      prefs[prefix] = args.provider;
      prefs[prefix + ':' + args.provider] = args.project;
      state.log.unshift(t('ops.requestCreated') + ': ' + args.value);
      await render('reviews');
      message(result || t('ops.requestCreated'));
    } catch (error) {
      failure(error);
    } finally {
      lock(false);
    }
  };
}
