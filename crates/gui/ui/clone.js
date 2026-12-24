'use strict';

(() => {
  const sources = {url:'URL', github:'GitHub', gitlab:'GitLab', forgejo:'Forgejo'};
  const absolute = path => /^(?:[a-z]:[\\/]|\/(?!\/)|\\\\[^\\]+\\[^\\]+)/i.test(path) && !/[\x00-\x1f]/.test(path);
  const local = value => absolute(value) && !value.startsWith('\\\\');
  const validSource = value => local(value) || (
    !/[\s?#%\\\x00-\x1f]/.test(value) &&
    /^(?:https:\/\/[\w.-]+(?::\d+)?\/|ssh:\/\/(?:[\w.-]+@)?[\w.-]+(?::\d+)?\/|git@[\w.-]+:)[^/\-].*$/.test(value)
  );
  function suggested(parent, value) {
    if (!absolute(parent) || !validSource(value)) return '';
    const leaf = value.replace(/[\\/]+$/, '').split(/[\\/:]/).pop().replace(/\.git$/i,'');
    if (!leaf || /^\.+$/.test(leaf)) return '';
    const separator = parent.includes('\\') ? '\\' : '/';
    return parent.replace(/[\\/]+$/, '') + separator + leaf;
  }

  globalThis.openClone = function(parent = '') {
    if (document.querySelector('#cloneWindow')) return;
    const panel = document.createElement('dialog');
    panel.id = 'cloneWindow';
    panel.setAttribute('aria-labelledby','cloneTitle');
    panel.innerHTML = `
      <div class="cloneHead"><strong id="cloneTitle">${icon('pull',18)}${t('term.cloneRepo')}</strong>
        <button type="button" class="cloneClose" aria-label="${t('ui.close')}">${icon('close')}</button>
      </div>
      <div class="cloneSources" role="group" aria-label="${t('clone.source')}">
        ${Object.entries(sources).map(([id,name])=>`<button type="button" data-provider="${id}">${name}</button>`).join('')}
      </div>
      <div class="cloneCatalog" hidden>
        <div class="cloneServer">
          ${icon('server')}<select id="cloneAccount" aria-label="${t('clone.account')}"></select>
          <button type="button" class="cloneAccounts">${t('ops.accounts')}</button>
          <button type="button" class="cloneReload" aria-label="${t('ui.refresh')}">${icon('sync')}</button>
        </div>
        <div class="cloneFilters">
          <select id="cloneGroup" aria-label="${t('clone.group')}"></select>
          <input type="search" dir="auto" aria-label="${t('clone.find')}" placeholder="${t('clone.find')}">
        </div>
        <div class="cloneRepos" role="group" aria-label="${t('ui.repository')}"></div>
        <div class="clonePages"><span role="status"></span><button type="button" hidden></button></div>
      </div>
      <form novalidate>
        <label for="cloneAddress">${t('clone.address')}</label>
        <div class="cloneAddress">
          <input id="cloneAddress" dir="ltr" spellcheck="false" autocomplete="off" placeholder="https://github.com/owner/repo.git">
          <div class="cloneProtocols" hidden role="group" aria-label="${t('clone.protocol')}">
            <button type="button" data-protocol="https">HTTPS</button>
            <button type="button" data-protocol="ssh">SSH</button>
          </div>
        </div>
        <small class="cloneHint">${t('clone.addressHint')}</small>
        <label for="clonePath">${t('ui.newOrEmptyFolder')}</label>
        <div class="cloneDestination">
          <input id="clonePath" dir="ltr" spellcheck="false" autocomplete="off" placeholder="${esc(parent)}">
          <button type="button" class="cloneBrowse">${icon('folder')}${t('ui.browse')}</button>
        </div>
        <div class="cloneError" role="alert" hidden></div>
        <div class="cloneFooter">
          <button type="button" class="cloneCancel">${t('ui.cancel')}</button>
          <button type="submit" class="primary">${icon('pull')}${t('ui.clone')}</button>
        </div>
      </form>`;
    const get = selector => panel.querySelector(selector);
    const address = get('#cloneAddress'), path = get('#clonePath');
    const list = get('.cloneRepos'), search = get('input[type=search]'), group = get('#cloneGroup');
    const account = get('#cloneAccount');
    const status = get('[role=status]'), more = get('.clonePages button'), error = get('.cloneError');
    const repos = new Map(), groups = new Set();
    let provider = 'url', protocol = 'https', selected, manual = '', manualPath = false;
    let version = 0, page = 0, loading = false, submitting = false;
    const showError = text => {
      error.textContent = text;
      error.hidden = !text;
    };
    function suggest() {
      if (!manualPath) path.value = suggested(parent,address.value.trim());
      showError('');
    }
    function select(repo) {
      selected = repo;
      if (repo && !repo[protocol]) protocol = repo.https ? 'https' : 'ssh';
      for (const button of panel.querySelectorAll('[data-protocol]')) {
        const name = button.dataset.protocol;
        button.disabled = !repo?.[name];
        button.setAttribute('aria-pressed',String(protocol === name));
      }
      for (const button of list.querySelectorAll('button')) {
        button.setAttribute('aria-pressed',String(repo?.path === button.dataset.repo));
      }
      address.value = provider === 'url' ? manual : repo?.[protocol] || '';
      suggest();
    }
    function renderList() {
      const prefix = group.value ? group.value + '/' : '';
      const words = search.value.toLowerCase().trim().split(/\s+/);
      const visible = [...repos.values()].filter(r=>r.path.startsWith(prefix) &&
        words.every(word=>r.path.toLowerCase().includes(word)));
      if (selected && !visible.includes(selected)) select(null);
      list.innerHTML = visible.map(repo=>{
        const disabled = !repo.https && !repo.ssh;
        return `<button type="button" data-repo="${esc(repo.path)}" aria-pressed="${selected === repo}" ${disabled?'disabled':''}>
          ${icon(provider,16)}<bdi dir="ltr">${esc(repo.path)}</bdi>
          ${disabled?`<small>${t('clone.unavailable')}</small>`:icon('check',16)}
        </button>`;
      }).join('') || `<p>${t(loading?'clone.loading':'clone.empty')}</p>`;
      status.textContent = loading ? t('clone.loading') : t('clone.count',{count:visible.length,total:repos.size});
    }
    function groupOptions() {
      const old = group.value;
      group.innerHTML = '<option value="">' + t('clone.all') + '</option>' +
        [...groups].sort((a,b)=>a.localeCompare(b,uiLanguage())).map(name=>
          `<option value="${esc(name)}">${esc(name)}</option>`).join('');
      if (groups.has(old)) group.value = old;
    }
    async function readPage() {
      if (loading || provider === 'url' || !account.value) return;
      const request = ++version;
      const current = () => panel.open && version === request;
      loading = true;
      more.hidden = true;
      showError('');
      renderList();
      list.setAttribute('aria-busy','true');
      try {
        const data = await invoke('remote_catalog',{provider:account.value,page:page+1});
        if (!current()) return;
        for (const name of data.groups) if (name) groups.add(name);
        for (const repo of data.repos) {
          if (!repo.path || repos.has(repo.path)) continue;
          repos.set(repo.path,repo);
          const parts = repo.path.split('/');
          while (parts.length > 1) {
            parts.pop();
            groups.add(parts.join('/'));
          }
        }
        page++;
        groupOptions();
        more.textContent = t('clone.more');
        more.hidden = !data.more;
      } catch (reason) {
        if (!current()) return;
        showError(String(reason));
        more.textContent = t('clone.retry');
        more.hidden = false;
      } finally {
        if (current()) {
          loading = false;
          list.setAttribute('aria-busy','false');
          renderList();
        }
      }
    }
    async function readProfiles(preferred) {
      const request = ++version;
      account.disabled = true;
      account.innerHTML = '<option value="">' + sources[provider] + '</option>';
      more.hidden = true;
      status.textContent = t('clone.loading');
      list.replaceChildren();
      try {
        const accounts = await window.accountList(provider);
        if (request !== version || !panel.open) return;
        const profiles = accounts.filter(p=>p.provider===provider || p.provider.startsWith(provider+':'));
        if (!profiles.length) throw Error(t('clone.noAccount'));
        account.innerHTML = profiles.map(p=>{
          const name = p.provider.slice(provider.length+1) || sources[provider];
          const host = p.host ? ' (' + p.host + ')' : '';
          return '<option value="' + esc(p.provider) + '">' + esc(name + host + (p.connected ? '' : ' ('+t('ops.disconnected')+')')) + '</option>';
        }).join('');
        account.value = (profiles.find(p=>p.provider===preferred && p.connected) || profiles.find(p=>p.connected) || profiles[0]).provider;
        account.disabled = false;
        return readPage();
      } catch (reason) {
        if (request !== version || !panel.open) return;
        status.textContent = '';
        showError(String(reason));
      }
    }
    function source(name, changeAccount = false) {
      version++;
      provider = name;
      page = 0;
      loading = false;
      repos.clear();
      groups.clear();
      groupOptions();
      search.value = '';
      list.scrollTop = 0;

      for (const button of panel.querySelectorAll('[data-provider]')) {
        button.setAttribute('aria-pressed',String(button.dataset.provider === name));
      }
      const manualMode = name === 'url';
      get('.cloneCatalog').hidden = get('.cloneProtocols').hidden = manualMode;
      get('.cloneHint').hidden = address.readOnly = !manualMode;
      address.placeholder = manualMode ? 'https://github.com/owner/repo.git' : t('clone.choose');
      select(null);
      if (manualMode) address.focus();
      else {
        search.focus();
        return changeAccount ? readPage() : readProfiles(account.value);
      }
    }
    for (const button of panel.querySelectorAll('[data-provider]')) {
      button.onclick = () => { if (button.dataset.provider !== provider) return source(button.dataset.provider); };
    }
    for (const button of panel.querySelectorAll('[data-protocol]')) {
      button.onclick = () => { protocol = button.dataset.protocol; select(selected); };
    }
    get('.cloneReload').onclick = () => source(provider);
    get('.cloneAccounts').onclick = async () => {
      version++;
      await window.openAccounts(account.value || provider);
      if (box.open) box.addEventListener('close',()=>{ if (panel.open) source(provider); },{once:true});
      else if (panel.open) source(provider);
    };
    account.onchange = () => source(provider,true);
    group.onchange = search.oninput = () => { renderList(); list.scrollTop = 0; };
    more.onclick = readPage;
    list.onclick = e => {
      const button = e.target.closest('button[data-repo]');
      if (button && !button.disabled) select(repos.get(button.dataset.repo));
    };
    search.onkeydown = e => {
      if (e.isComposing || !['Enter','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const first = list.querySelector('button:not(:disabled)');
      if (e.key === 'Enter') first?.click();
      first?.focus();
    };
    list.onkeydown = e => {
      if (!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
      e.preventDefault();
      const rows = [...list.querySelectorAll('button:not(:disabled)')];
      const index = rows.indexOf(e.target);
      const next = {ArrowUp:index-1,ArrowDown:index+1,Home:0,End:rows.length-1}[e.key];
      (next<0 ? search : rows[next])?.focus();
    };
    address.oninput = () => { manual = address.value; suggest(); };
    path.oninput = () => { manualPath = !!path.value; showError(''); };
    get('.cloneBrowse').onclick = async () => {
      try {
        const chosen = await invoke('choose',{root:manualPath ? path.value : parent});
        if (!chosen || !panel.open) return;
        path.value = chosen;
        path.oninput();
        path.focus();
      } catch (reason) { showError(String(reason)); }
    };
    get('form').onsubmit = async e => {
      e.preventDefault();
      if (submitting) return;
      const url = address.value.trim();
      const dest = path.value.trim();
      const profile = provider !== 'url' ? account.value : '';
      if (provider !== 'url' && (!profile || !selected || url !== selected[protocol] || local(url))) {
        showError(t('clone.choose'));
        search.focus();
        return;
      }
      if (!validSource(url)) {
        showError(t('clone.addressHint'));
        address.focus();
        return;
      }
      if (!absolute(dest) || !dest.split(/[\\/]/).filter(Boolean).length || /(?:^|[\\/])\.{1,2}[\\/]*$/.test(dest)) {
        showError(t('clone.path'));
        path.focus();
        return;
      }
      // Use the ordinary confirmation, credential helper and history transition.
      // An OAuth profile is never part of the Git URL.
      submitting = true;
      panel.inert = true;
      try {
        if (!await perform('clone',url,dest)) return;
        panel.close();
        if (profile) {
          try { await invoke('bind_account',{path:dest,provider:profile}); }
          catch { message(t('clone.bindError')); }
        }
      } catch (reason) { showError(String(reason)); }
      finally { submitting = false; panel.inert = false; }
    };
    get('.cloneClose').onclick = get('.cloneCancel').onclick = () => panel.close();
    panel.oncancel = e => { if (submitting) e.preventDefault(); };
    panel.onkeydown = e => e.stopPropagation();
    panel.onclose = () => { version++; panel.remove(); };
    document.body.append(panel);
    panel.showModal();
    source('url');
  };
})();
