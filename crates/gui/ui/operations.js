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
  get 'stash-apply'() { return [t('audit.apply'), t('ops.stashes')]; },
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
  const sync = ['fetch','pull','push'].includes(op);
  const [label, detail] = commands[op];
  const origin = { view: op === 'clone' ? 'history' : state.view, scroll: $('.operations')?.scrollTop || 0 };
  const context = op === 'clone' ? path : path + '\n' + t('ops.currentBranch', {branch: state.status.branch});
  const destination = op === 'push' ? t('ops.pushTo', {target: value}) : op === 'pull' ? t('ops.pullFrom', {target: value}) : value;
  const prompt = detail + '\n\n' + context + (value ? '\n' + destination : '');
  let merge;
  if (['switch','branch','feature','hotfix','release'].includes(op)) {
    const id = revision;
    lock(true);
    try {
      const current = await invoke('status', {path});
      if (id !== revision || path !== state.path || (op==='switch' && current.branch === value)) return;
      if (current.files.length) {
        const warning = t('ops.switchDirty') + ' (' + current.files.length + ')' + '\n\n' + path + '\n' +
          t('ops.currentBranch', {branch:current.branch}) + '\n' + label + ': ' + value;
        if (!await dialog(t('ui.uncommitted'), warning, label) || id !== revision || path !== state.path) return;
      }
    } finally { lock(false); }
  } else if (op === 'merge' || op === 'finish') {
    lock(true);
    try {
      if (op === 'merge') {
        merge = await previewMerge(path, 'HEAD', 'refs/heads/' + value);
        if (!(merge.clean && merge.fastForward) &&
            !await confirmMerge(label + '?',prompt,label,[merge])) return;
        if (!merge.base || !merge.head || path !== state.path) return failure(merge.text);
      } else {
        const checks = (/^(release|hotfix)\//.test(state.branch) ? ['main','develop'] : ['develop'])
          .map(base => previewMerge(path,'refs/heads/' + base,'HEAD'));
        if (!await confirmMerge(label+'?',prompt,label,checks)) return;
      }
    } finally { lock(false); }
  } else if (op==='abort' || op==='pop' || (op==='push' && !state.status.upstream)) {
    const warning = op==='abort' ? t('audit.abort')+'\n'+prompt : prompt;
    if (!await dialog(label+'?',warning,label) || state.path!==path) return;
  }
  lock(true);
  if (sync) document.body.dataset.syncBusy = op;
  try {
    const result = merge
      ? await invoke('history_action',{path,op:merge.fastForward && merge.clean?'merge-ff':'merge-checked',hash:merge.head,value:merge.base})
      : await invoke('action', { path, op, value });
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
    state.log.unshift(label + (value ? ': ' + (op === 'remote' ? 'origin' : value) : ''));
    if (!sync && result?.trim()) state.log[0] += '\n' + result;
    await openRepo(path, false, origin);
    return true;
  } catch (e) {
    if (op === 'pull') await openRepo(path, false, origin);
    if (['merge', 'finish', 'cherry-pick', 'revert', 'pop', 'stash-apply', 'abort'].includes(op)) {
      await openRepo(path);
    }
    failure(e);
  } finally {
    if (sync) delete document.body.dataset.syncBusy;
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
async function operations(view) {
  if (view === 'server') { frame(view); return window.openHub(view); }
  if (!window.tagHost) return pickBranch();
  const path = state.path;
  const items = await action('branches','',path);
  if (path!==state.path) return;
  const html = items.split(/\r?\n/).filter(Boolean).map(name=>
    '<button data-local="'+esc(name)+'" '+(name===state.branch?'disabled':'')+'>'+icon('branch')+esc(name)+'</button>').join('');
  const panel = auditPanel(t('ui.branches'),'<div class="auditBranches">'+html+'</div>'+
    ['branch','stash','tag','worktree','conflict','mergePreview','rebase'].map((key,i)=>
      '<button data-tool="'+key+'">'+[t('ui.newBranch'),t('ops.stashes'),t('ops.tags'),t('ops.worktrees'),t('ops.conflicts'),t('ops.checkMerge'),'Rebase'][i]+'</button>').join(''));
  panel.onclick = e => {
    const {local,tool} = e.target.closest('button')?.dataset || {};
    if ((!local && !tool) || path!==state.path) return;
    panel.dismiss();
    if (local) perform('switch',local,path).catch(failure);
    else if (['mergePreview','rebase'].includes(tool)) routeTerminal(tool).catch(failure);
    else repositoryTool(tool).catch(failure);
  };
}

async function repositoryTool(op,anchor) {
  const path = state.path;
  const meta = {branch:['ui.newBranch'],stash:['ops.stashes','stashes'],tag:['ops.tags','tags'],
    worktree:['ops.worktrees','worktrees'],conflict:['ops.conflicts']}[op];
  const sequence = operation('continue')+operation('abort');
  const content = op==='conflict' ? '<button data-resolve>'+t('ops.editor')+'</button>'+sequence :
    operation(op)+(op==='stash'?'<small>'+t('audit.newFiles')+'</small>':'')+
    (meta[1]?'<pre>'+t('ui.loading')+'</pre>':'');
  const panel = auditPanel(t(meta[0]),content,anchor);
  panel.classList.add('repoTool');
  panel.onsubmit = e => {
    e.preventDefault();
    if (path!==state.path) return;
    panel.dismiss();
    perform(e.target.dataset.op,new FormData(e.target).get('value')?.trim() || '',path).catch(failure);
  };
  if (op==='conflict') panel.querySelector('[data-resolve]').onclick=()=>{
    panel.dismiss();
    if (state.path===path) advanced('conflict').catch(failure);
  };
  if (!meta[1]) return;
  const data = await action(meta[1],'',path);
  if (!panel.isConnected || path!==state.path) return;
  panel.querySelector('pre').textContent = data || t(op==='tag'?'ops.noTags':op==='worktree'?'ops.noWorktrees':'term.emptyList');
  if (op==='stash' && data.trim()) panel.insertAdjacentHTML('beforeend',operation('stash-apply'));
}

async function repositoryProfiles(path) {
  const [binding,...sets]=await Promise.all([
    invoke('repo_profile',{path}).catch(()=>null),
    ...['forgejo','github','gitlab'].map(kind=>window.accountList(kind).catch(()=>[{provider:kind}]))
  ]);
  return {binding,profiles:sets.flat()};
}

// Show the public server and optional account alias, never the internal provider key.
function serverLabel({provider,host},project='') {
  const [service,alias] = provider.split(':');
  const domain = host?.replace(/^https:\/\//i,'').replace(/\/+$/,'') ||
    ({github:'GitHub',gitlab:'GitLab',forgejo:'Forgejo'})[service];
  const destination = project ? domain+'/'+project : domain;
  return alias ? destination+' ('+alias+')' : destination;
}
async function hostingDestination(args) {
  const profile=JSON.parse(await invoke('hosting',{provider:args.provider,project:'',op:'profile',head:'',base:'',value:''}));
  return serverLabel({provider:args.provider,host:profile.host},args.project);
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
  let binding;
  async function loadProviders() {
    const path=state.path;
    const {binding:bound,profiles}=await repositoryProfiles(path);
    if(!provider.isConnected || state.path!==path)return;
    binding=bound;
    provider.innerHTML=profiles.map(p=>'<option value="'+esc(p.provider)+'">'+esc(serverLabel(p))+'</option>').join('');
    provider.value=bound?.provider || prefs[prefix] || 'forgejo';
    if(!provider.value)provider.selectedIndex=0;
    provider.onchange();
  }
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
        ? (provider.value.split(':')[0] === 'gitlab' ? t('ops.namespaceHint') : t('ops.ownerHint'))
        : t('ops.projectHint');
    if (op.value === 'merge')
      $('#hostingHint').textContent =
        t('ops.mergeHintSha');
    $('#submit').textContent = write ? op.selectedOptions[0].textContent : t('ops.show');
    if (create) {
      $('#args [name=value]').value = state.branch;
      $('#args [name=base]').value = /^(release|hotfix)\//.test(state.branch) ? 'main' : 'develop';
    }
    output.textContent = '';
  }
  provider.onchange = () => {
    reviewNumber = '';
    project.value = binding?.provider===provider.value ? binding.project : prefs[prefix + ':' + provider.value] || '';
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
        ? (profile.connected ? t('ops.signedIn') : t('ops.signedOut'))
        : t('ops.configureProfile');
    } catch (e) {
      if (service === provider.value) label.textContent = String(e);
    }
  }
  $('#accountSettings').onclick = () => {
    window.openAccounts(provider.value);
    box.addEventListener('close', () => {
      if (provider.isConnected) loadProviders().catch(failure);
    }, {once:true});
  };
  op.value = initial;
  fields();
  loadProviders().catch(failure);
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
    if (!args.project || pending) return;
    const token = ++generation;
    const active = () => id === revision && generation === token;
    let locked = false;
    const write = writes.has(args.op);
    output.textContent = t('ops.loading');
    try {
      if (write) {
        locked = true;
        lock(true);
        if (args.op === 'merge' || args.op === 'release') {
          const destination = await hostingDestination(args);
          const title = op.selectedOptions[0].textContent;
          const details = [destination, args.op==='merge'?'#'+args.head:args.head,args.value];
          if (args.op === 'merge') {
            const review = JSON.parse(await invoke('hosting',{...args,op:'review-state',value:''}));
            if (!review.open || !review.sha || review.sha !== args.value) throw Error(t('ops.staleCommit'));
            details.push(t('ops.route',{from:review.from,to:review.to}));
            details.push(await invoke('hosting',{...args,op:'checks',head:args.value,value:''}).catch(String) || t('ops.noChecks'));
          }
          const reports = args.op === 'merge' ? [await previewRequest(state.path, args)] : [];
          if (!active()) return;
          if (!(await confirmMerge(title, details.join('\n'), title, reports)) || !active()) {
            output.textContent = '';
            return;
          }
        }
      }
      prefs[prefix] = args.provider;
      if (args.op !== 'repo') prefs[prefix + ':' + args.provider] = args.project;
      const result = await invoke('hosting', args);
      if (active()) output.textContent = result || (write ? t('ops.done') : t('ops.empty'));
    } catch (e) {
      if (active()) output.textContent = String(e);
    } finally {
      if (locked) lock(false);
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
  const account=await invoke('repo_profile',{path:state.path}).catch(()=>null);
  const provider=account?.provider, project=account?.project;
  if (id !== revision) return;
  if (!project) {
    $('.cards').textContent = t('ops.missingProfile');
    return;
  }
  prefs[prefix] = provider;
  prefs[prefix + ':' + provider] = project;
  state.profile = { provider, project };
  const type = provider.split(':')[0] === 'gitlab' ? 'MR' : 'PR';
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
  state.snapshot = { ...item, files: parsePatch(raw), type: profile.provider.split(':')[0] === 'gitlab' ? 'MR' : 'PR' };
  state.file = 0;
  return render('reviewDiff');
}

async function newReview() {
  const id = revision, path = state.path;
  const {binding,profiles} = await repositoryProfiles(path);
  if (id !== revision || path !== state.path) return;
  return window.hubLibrary.create(binding,false,profiles);
}
