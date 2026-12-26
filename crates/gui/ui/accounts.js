'use strict';
window.accountList = async provider => JSON.parse(await invoke('hosting',{
  provider,project:'',op:'profiles',value:'',base:'',head:''
}));

// UI hint only. The core rechecks origin and the profile when saving a binding.
function accountMatchesOrigin(host, origin) {
  try {
    const server = new URL(host);
    const remote = new URL(origin.replace(/^git@([^:]+):/, 'ssh://$1/'));
    return remote.hostname === server.hostname &&
      (remote.protocol === 'ssh:' || remote.origin === server.origin) &&
      remote.pathname.startsWith(server.pathname.replace(/\/$/, '') + '/');
  } catch { return false; }
}

window.openAccounts = async function (initial) {
  const services = {
    forgejo: ['Forgejo', t('ops.forgejoScope')],
    github: ['GitHub', t('ops.githubScope')],
    gitlab: ['GitLab', t('ops.gitlabScope')],
  };
  const path = state.view === 'catalog' ? '' : state.path;
  const callback = 'http://127.0.0.1:48127/callback';
  const compact = (op, label, glyph) => `<button type="button" class="accountIcon" data-op="${op}"
    aria-label="${esc(label)}" data-tip="${esc(label)}">${icon(glyph,16)}</button>`;
  const copyIcon = (op, label) => `<button type="button" class="inlineIcon" data-op="${op}"
    aria-label="${esc(label)}" data-tip="${esc(label)}">${icon('copy',16)}</button>`;
  modal(t('ops.accounts'), `<div class="accounts">
    <div class="providers">${Object.entries(services).map(([id,[name]]) =>
      `<button type="button" data-service="${id}">${icon(id,16)}${name}</button>`).join('')}</div>
    <div class="accountBody">
    <small id="apiBinding" dir="auto" hidden></small>
    <div class="accountList"></div>
    <div class="row accountCommands" hidden>${dialogAction('add',t('ops.addAccount'),'plus')}
      ${dialogAction('custom',t('ops.customServer'),'server')}</div>
    <form hidden novalidate>
      <strong></strong>
      <label id="newAlias">${t('ops.profileName')}<input name="alias" aria-describedby="aliasHint aliasError" maxlength="48" autocomplete="off" placeholder="work">
        <small id="aliasHint">${t('account.alias')}</small>
        <small class="fieldError" role="alert" id="aliasError"></small></label>
      <div class="fixAlias" hidden><button type="button" class="dialog-action" data-op="fix-alias"></button></div>
      <div class="accountServer">
        <label>${t('ops.https')}<input type="url" name="server" aria-describedby="serverError" placeholder="https://git.example.org"><small class="fieldError" role="alert" id="serverError"></small></label>
        <label>${t('ops.client')}<input name="client" aria-describedby="clientError" autocomplete="off" placeholder="${esc(t('ops.clientId'))}"><small class="fieldError" role="alert" id="clientError"></small></label>
      </div>
      <div class="row">
        <button type="button" data-op="reset-profile"></button>
        ${dialogAction('back',t('term.cancel'))}<button class="primary"></button>
      </div>
    </form>

    <div class="deviceLogin" hidden>
      <div><span>${t('account.code')}</span><code dir="ltr"></code>${copyIcon('copy-code',t('account.copyCode'))}</div>
      <div><bdi dir="ltr"></bdi>${copyIcon('copy-url',t('account.copyUrl'))}</div>
      <small aria-live="polite"></small>
    </div>
    <div role="status" aria-live="polite"></div>
    <button data-op="cancel" hidden>${t('ops.cancelLogin')}</button>
    <div class="accountGuide">
      <strong></strong>
      <button type="button" class="applicationLink" role="link" hidden><bdi dir="ltr"></bdi>${window.hubIcon('external-link')}</button>
      <ol></ol>
      <div class="scope"></div>
    </div></div></div>`);

  const close=box.querySelector('[data-do=close]');
  close.setAttribute('aria-label',t('ui.close'));
  close.innerHTML=icon('close',16);
  const root = box.querySelector('.accounts');
  const get = selector => root.querySelector(selector);
  const control = op => get('[data-op="'+op+'"]');
  const status = get('[role=status]');
  const device = get('.deviceLogin');
  const code = get('.deviceLogin code'), url = get('.deviceLogin bdi');
  const feedback = get('.deviceLogin small');
  function clearDevice() {
    device.hidden = true;
    code.textContent = url.textContent = feedback.textContent = '';
  }
  async function copyDevice(field) {
    if (device.hidden || !active) return;
    const value = field.textContent;
    try {
      await navigator.clipboard.writeText(value);
      if (field.textContent === value) feedback.textContent = t(field === code ? 'account.codeCopied' : 'about.copied');
    } catch {
      if (field.textContent !== value) return;
      window.getSelection()?.selectAllChildren(field);
      feedback.textContent = t('account.manualCopy');
    }
  }
  const form = get('form');
  const list = get('.accountList');
  const commands = get('.accountCommands');
  let provider = Object.hasOwn(services,initial?.split(':')[0]) ? initial : 'github';
  const kind = () => provider.split(':')[0];
  const visible = () => box.open && root.isConnected;
  let bound, origin='', adding=false, sequence=0, changed=false;
  let active=false, cancellation;
  const profiles = new Map(), names = new Map();
  const api = (op, value='', base='', id=provider) =>
    invoke('hosting',{provider:id,project:'',op,value,base,head:''});
  function busy(value) {
    for (const el of root.querySelectorAll('button:not([data-op=cancel]),input')) el.disabled = value;
    control('cancel').hidden = !active;
  }
  function card([id,p]) {
    const linked = bound?.explicit && bound.provider===id;
    const canLink = path && bound && p.connected && accountMatchesOrigin(p.host,origin);
    const name = names.get(id);
    const alias = id.split(':')[1] || t('account.default');
    const actions = [];
    if (linked) actions.push(`<span class="accountLinked">${icon('check',15)}${t('account.linked')}</span>`,
      compact('bind',t('ops.unbind'),'minus'));
    else if (canLink) actions.push(dialogAction('bind',t('account.bind')));
    if (p.connected) {
      actions.push(dialogAction('whoami',t('ops.checkLogin'),'check'));
      if (!p.externalToken) actions.push(dialogAction('logout',t('account.logout')));
    } else {
      if (!p.managed) actions.push(compact('edit',t('account.edit'),'edit'));
      if (p.configured) actions.push(dialogAction('login',t('ops.login'),'server',true));
    }
    const label = p.externalToken ? t('ops.envToken') : p.connected ? t('ops.connected') : t('ops.disconnected');
    return `<article data-profile="${esc(id)}">
      <div class="accountHeading"><strong>${icon(kind(),16)}<bdi>${esc(p.host.replace(/^https:\/\//,'') || t('ops.setServer'))}</bdi></strong>
      <small>${esc(label)}</small></div>
      <div class="accountLine"><code>${esc(name?'@'+name+' ('+alias+')':alias)}</code>
      <div class="accountButtons">${actions.join('')}</div></div></article>`;
  }
  const settings = get('.applicationLink');
  function settingsServer() {
    const profile = profiles.get(provider) || profiles.get(kind());
    const fromForm = !form.hidden && !get('.accountServer').hidden;
    const host = (fromForm ? form.elements.server.value : profile?.host || '').trim();
    if (!profile?.applicationsPath || !/^https:\/\/[^/]/i.test(host) || /[\s\\?#]/.test(host)
        || host.split('/')[2].includes('@')) return '';
    try {
      const url = new URL(host);
      if (!url.hostname || url.username || url.password) return '';
      return url.href.replace(/\/+$/, '');
    } catch { return ''; }
  }
  function updateLink() {
    const server = settingsServer();
    const profile = profiles.get(provider) || profiles.get(kind());
    settings.hidden = !server;
    get('.applicationLink bdi').textContent = server ? server + profile.applicationsPath : '';
  }
  function fieldIssue(key) {
    const value = form.elements[key].value.trim();
    if (key === 'server') return settingsServer() ? '' : t('account.badServer');
    if (key === 'client') return /^[a-zA-Z0-9._-]{1,256}$/.test(value) ? '' : t('account.badClient');
    if (!value) return t('account.noName');
    if (/\s/.test(value)) return t('account.spaces');
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(value)) return t('account.alias');
    return profiles.has(kind()+':'+value.toLowerCase()) ? t('account.duplicate') : '';
  }
  function showIssue(key, message) {
    const input = form.elements[key];
    input.setAttribute('aria-invalid', String(!!message));
    get('#'+key+'Error').textContent = message;
    if (key !== 'alias') return;
    get('#aliasHint').hidden = !!message;
    const value = input.value.trim(), fix = value.replace(/\s+/g,'-');
    const offer = message && fix !== value && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(fix)
      && !profiles.has(kind()+':'+fix.toLowerCase());
    get('.fixAlias').hidden = !offer;
    control('fix-alias').textContent = offer ? t('account.useName',{name:fix}) : '';
  }
  for (const key of ['alias','server','client']) {
    const input = form.elements[key];
    input.oninput = () => {
      if (key === 'server') updateLink();
      if (get('#'+key+'Error').textContent || (key === 'alias' && /\s/.test(input.value.trim())))
        showIssue(key,fieldIssue(key));
    };
    input.onblur = () => { if (input.value.trim()) showIssue(key,fieldIssue(key)); };
  }
  settings.onclick = async () => {
    const server = settingsServer();
    if (!server || settings.hidden || settings.disabled) return;
    try { await api('open-applications', server); }
    catch (e) { if (visible() && server === settingsServer()) status.textContent = String(e); }
  };
  function guide(custom) {
    const service = kind();
    const prefix = custom ? 'setup' : 'login';
    get('.accountGuide strong').textContent = t(custom ? 'account.setupTitle' : 'account.loginTitle', {service:services[service][0]});
    const steps = t(`account.${prefix}.${service}`).split('\n');
    get('.accountGuide ol').innerHTML = steps.map((step,i) => {
      const redirect = custom && i === 1 && service !== 'github'
        ? `<div class="accountRedirect"><code dir="ltr">${callback}</code>${copyIcon('copy',t('account.copy'))}</div>` : '';
      return `<li>${esc(step)}${redirect}</li>`;
    }).join('');
    get('.scope').textContent = services[service][1];
    updateLink();
    get('.accountBody').scrollTop = 0;
  }
  function showForm(mode) {
    adding = mode !== 'edit';
    const p = mode === 'add' ? profiles.get(kind()) : profiles.get(provider);
    const custom = mode !== 'add' || p.custom || p.managed;
    status.textContent = '';
    commands.hidden = list.hidden = true;
    form.hidden = false;
    form.reset();
    for (const key of ['alias','server','client']) showIssue(key,'');
    get('form strong').textContent = adding ? t(custom?'ops.customServer':'ops.addAccount') : t('account.edit');
    get('#newAlias').hidden = !adding;
    const {alias,server,client} = form.elements;
    alias.required = adding;
    get('.accountServer').hidden = !custom;
    server.required = client.required = custom;
    server.value = !custom ? '' : mode==='custom' ? 'https://' : p.host;
    if (!custom) get('form strong').textContent += ' ('+p.host+')';
    guide(custom);
    control('reset-profile').hidden = adding || !p.custom;
    control('reset-profile').textContent = t(provider.includes(':')?'ops.removeAccount':'ops.resetServer');
    get('form .primary').textContent = t(adding?'ops.login':'ops.save');
    (adding ? alias : server).focus();
  }
  async function load(note='',restore=false) {
    const version=++sequence;
    active=false;
    adding=false;
    profiles.clear();
    list.innerHTML='';
    form.hidden=commands.hidden=true;
    list.hidden=false;
    status.textContent=t('ops.checkingProfile');
    busy(true);
    try {
      if (path) {
        [bound,origin]=await Promise.all([
          invoke('repo_profile',{path}).catch(()=>null), action('origin','',path).catch(()=>'')
        ]);
        if(version!==sequence || !visible())return;
        if(restore && bound?.provider)provider=bound.provider;
      }
      const selected=kind();
      for (const button of root.querySelectorAll('[data-service]')) {
        button.setAttribute('aria-pressed',String(button.dataset.service === selected));
      }
      get('#apiBinding').hidden=!path;
      get('#apiBinding').textContent=bound?.project || path || '';
      guide(false);
      const accounts=await window.accountList(selected);
      if(version!==sequence || !visible())return;
      const entries=await Promise.all(accounts.map(async ({provider:id}) =>
        [id, JSON.parse(await api('profile','','',id))]));
      if(version!==sequence || !visible())return;
      for(const [id,p] of entries)profiles.set(id,p);
      if(!profiles.has(provider))provider=selected;
      list.innerHTML=entries.map(card).join('');
      commands.hidden=false;
      const p=profiles.get(provider);
      control('add').hidden=selected==='forgejo' && !profiles.get(selected)?.configured;
      guide(!p?.configured && !p?.managed);
      status.textContent=note || (p?.managed && !p.configured?t('ops.envProfile'):'');
    } catch (e) { status.textContent=String(e); }
    finally {
      if(version===sequence && visible()){
        busy(false);
        get('[aria-pressed=true]')?.focus({preventScroll:true});
      }
    }
  }
  function cancel() {
    if (!active || cancellation) return cancellation;
    control('cancel').hidden = true;
    clearDevice();
    status.textContent = t('ops.cancelling');
    cancellation = api('oauth-cancel').catch(e => {
      cancellation = undefined;
      if (visible() && active) {
        control('cancel').hidden = false;
        status.textContent = String(e);
      }
    });
    return cancellation;
  }
  // The palette and the account panel share one dialog. Its previous close
  // event can arrive after this panel has already replaced the palette.
  function closed() {
    if (visible()) return;
    box.removeEventListener('close',closed);
    box.removeEventListener('cancel',backToList);
    cancel();
    if(changed)document.dispatchEvent(new CustomEvent('egit:accounts-changed',{detail:{path}}));
  }
  function backToList(event){
    if(visible() && !form.hidden && !active && !control('back').disabled) {
      event.preventDefault();
      load();
    }
  }
  box.addEventListener('cancel',backToList);
  box.addEventListener('close',closed);

  async function run(op, ...args) {
    active = op === 'login';
    cancellation = undefined;
    busy(true);
    if (active) {
      guide(false);
      control('cancel').focus();
    }
    status.textContent = active ? t('ops.browser') : t('ops.waiting');
    let note;
    try {
      if(op==='bind'){
        await invoke('bind_account',{path,provider:bound?.explicit && bound.provider===provider?'':provider});
        changed=true;
        if(visible())box.close();
        return;
      }
      const loginOp = kind() === 'github' ? 'device-login' : 'login';
      note = await api(active ? loginOp : op,...args);
      if(op==='configure' && adding && visible()){
        changed=true;
        form.hidden=true;
        op='login';
        active=true;
        guide(false);
        busy(true);
        control('cancel').focus();
        status.textContent=t('ops.browser');
        note=await api(loginOp);
      }
      if (active && kind() === 'github') {
        if (cancellation) await cancellation;
        if (!visible()) return cancel();
        if (cancellation) note = t('ops.cancelled');
        else {
          const data = JSON.parse(note);
          code.textContent = data.userCode;
          url.textContent = data.url;
          status.textContent = '';
          device.hidden = false;
          control('copy-code').disabled = control('copy-url').disabled = false;
          device.scrollIntoView?.({block:'nearest'});
          note = await api('oauth-wait');
        }
      }
      if(op==='whoami')names.set(provider,note);
      else {
        changed=true;
        names.delete(provider);
      }
    } catch (e) {
      if (op === 'configure') {
        if(adding)provider=kind();
        busy(false);
        status.textContent = String(e);
        return;
      }
      note = String(e);
    } finally {
      clearDevice();
      if (cancellation) await cancellation;
      active = false;
    }
    if (visible()) await load(note);
  }
  form.onsubmit = e => {
    e.preventDefault();
    const {alias,server,client}=form.elements;
    const fields = [...(adding ? ['alias'] : []), ...(server.required ? ['server','client'] : [])];
    let first;
    for (const key of fields) {
      const error = fieldIssue(key);
      showIssue(key,error);
      if (error) first ??= form.elements[key];
    }
    if (first) return first.focus();
    if (adding) provider=kind()+':'+alias.value.trim().toLowerCase();
    run('configure',server.value,client.value);
  };
  root.onclick = async e => {
    const button=e.target.closest?.('button') || e.target;
    const {service,op}=button.dataset;
    const id=button.closest?.('[data-profile]')?.dataset.profile;
    if(button===settings)return;
    if(op==='fix-alias'){
      const input=form.elements.alias;
      input.value=input.value.trim().replace(/\s+/g,'-');
      input.oninput();
      return input.focus();
    }
    if(op==='copy-code')return copyDevice(code);
    if(op==='copy-url')return copyDevice(url);
    if(id)provider=id;
    if(service){
      provider=service;
      load();
    } else if(op==='add'||op==='custom'||op==='edit'){
      showForm(op);
    } else if(op==='back'){
      load();
    } else if(op==='copy'){
      try {
        await navigator.clipboard.writeText(callback);
        status.textContent=t('ops.done');
      } catch { status.textContent=callback; }
    } else if(op==='cancel')cancel();
    else if(op)run(op);
  };
  await load('',!initial || initial===state.profile?.provider);
};
