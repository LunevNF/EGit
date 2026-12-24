'use strict';
// A single library for the desktop and terminal workspaces. A stale response
// must never replace a different account's list or a more recent search.
window.hubLibrary = (() => {
  let context, current;
  const icon = key => key ? window.hubIcon(key) : '';
  const isGitLab = profile => profile.provider.split(':')[0] === 'gitlab';
  const createLabel = profile => t('lib.create', {type:isGitLab(profile) ? 'MR' : 'PR'});
  const api = ({provider, project}, op, value = '', head = '', base = '') =>
    invoke('hosting', {provider, project, op, head, base, value});
  const button = (key, label, glyph, style = '') =>
    `<button type="button" class="${style}" data-library="${key}"${label ? '' : ' aria-label="'+esc(t('ui.refresh'))+'"'}>${icon(glyph)}${esc(label)}</button>`;
  const pane = (title, tools, content) =>
    `<section><div class="hubHead"><h2>${esc(title)}</h2>${tools}</div>${content}</section>`;
  const number = (item, gl) => (gl ? '!' : '#') + item.number;
  const date = raw => raw && Number.isFinite(Date.parse(raw))
    ? new Date(raw).toLocaleDateString(document.documentElement.lang || undefined) : '';
  const entryKey = item => String(item.number ?? item.tag);

  function invalidate() {
    if (context) {
      // Preserve list position when returning from review or switching tabs.
      for (const list of context.lists.values()) {
        list.items = null;
        list.error = '';
        list.request = null;
      }
    }
  }

  async function load(list) {
    const token = list.request = {};
    const path = state.path;
    let items = [], error = '';
    try {
      items = JSON.parse(await api(list.profile, list.op, String(list.page)));
      if (!Array.isArray(items)) throw Error(t('ops.missingProfile'));
    } catch (e) { error = String(e); items = []; }
    if (token !== list.request || state.path !== path || context !== list.context) return;
    list.request = null;
    list.items = items;
    list.error = error;
    if (list !== current || !document.querySelector('.remoteHub .library')) return;
    const active = document.activeElement;
    const caret = active?.matches('.remoteHub .libFind') ? active.selectionStart : null;
    window.refreshHub();
    if (caret !== null) focusSearch(caret);
  }

  function detail(item, pr, gl) {
    const title = pr ? (gl ? 'MR ' : 'PR ') + number(item, gl) : item.tag;
    const route = pr ? `<span class="route"><code dir="auto">${esc(item.from || '')}</code>${icon('arrow-right')}<code dir="auto">${esc(item.to || '')}</code></span>` : '';
    const actions = pr ? `<div class="flex wrap">${button('diff', t('ops.changes'), 'file')}
      ${button('discussion',t('ops.discussion'),'pr')}
      ${item.sha ? button('checks', t('ops.ci'), 'check') : ''}</div><pre hidden class="libChecks" role="status"></pre>` : '';
    const status = pr
      ? (item.status === 'merged' ? t('lib.mergedState') : item.status === 'closed' ? t('lib.closedState') : '')
      : [date(item.date),item.draft ? t('lib.draft') : '', item.prerelease ? t('lib.preview') : ''].filter(Boolean).join(', ');
    return pane(title, '', `<div class="pad stack"><h3 dir="auto">${esc(item.title)}</h3>${route}
      ${item.body ? '<p class="libBody" dir="auto">'+esc(item.body)+'</p>' : ''}
      ${item.author ? '<b>'+icon('user-round')+esc(item.author)+'</b>' : ''}
      ${status ? '<small>'+esc(status)+'</small>' : ''}${actions}</div>`);
  }

  function renderList(page, binding) {
    const pr = page === 1;
    const heading = pr ? t('lib.requests') : t('ops.releases');
    const key = JSON.stringify([state.path,binding?.provider,binding?.project]);
    if (context?.key !== key) context = {key,lists:new Map(),filter:'reviews'};
    if (!binding?.project || !binding.provider) {
      current = null;
      return pane(heading, button('accounts', t('ops.accounts'), 'user-round'), '<p>'+esc(t('lib.bind'))+'</p>');
    }
    const gl = isGitLab(binding);
    const op = pr ? context.filter : 'release-list';
    if (!context.lists.has(op)) context.lists.set(op, {
      context, profile:binding, op, page:1, query:'', selected:null, items:null, error:'', request:null
    });
    const list = current = context.lists.get(op);
    if (!list.items && !list.request) load(list);
    const query = list.query.toLowerCase().trim();
    const rows = (list.items || []).filter(r => [r.title,r.author,r.tag,r.from,r.to,r.number,r.body]
      .some(v => String(v ?? '').toLowerCase().includes(query)));
    list.choice = rows.find(item => entryKey(item) === list.selected) || rows[0];
    const html = rows.map(r => {
      const meta = pr ? [number(r,gl), r.author] : [r.tag, date(r.date)];
      return `<button type="button" data-library="item" data-entry="${esc(entryKey(r))}" class="row" aria-pressed="${list.choice===r}">
        ${icon(pr?'pr':'tag')}<span dir="auto">${esc(r.title)}<small>${esc(meta.filter(Boolean).join('  '))}</small></span></button>`;
    }).join('');
    const tab = (name, label) => `<button type="button" class="tab" data-library="${name}" aria-pressed="${op===name}">${esc(t(label))}</button>`;
    const tabs = pr ? tab('reviews','lib.open')+tab('reviews-closed','lib.closed')+(gl?tab('reviews-merged','lib.merged'):'') : '';
    const search = `<input class="libFind" aria-label="${esc(t('lib.search'))}" placeholder="${esc(t('ui.search'))}" value="${esc(list.query)}">`;
    const pages = list.page > 1 || list.items?.length >= 30 ? `<div class="pad flex">
      ${list.page>1?button('prev',t('ops.back'),'left'):''}<small>${list.page}</small>
      ${list.items?.length>=30?button('next',t('ops.next'),'right'):''}</div>` : '';
    const tools = (list.error ? button('accounts',t('ops.accounts'),'user-round') : '') +
      button('refresh','','sync') + (pr ? '' : button('tag',t('ops.pushTag'),'up')) +
      button(pr?'create':'publish',pr?createLabel(binding):t('lib.new'),'plus','primary');
    const empty = `<p role="status">${esc(list.error || t(list.items?'lib.empty':'ops.loading'))}</p>`;
    const body = `<div class="pad flex wrap">${tabs}${search}</div><div class="libRows">${html || empty}</div>${pages}`;
    return `<div class="columns library"><div>${pane(heading,tools,body)}</div><aside>${list.choice ? detail(list.choice,pr,gl) : ''}</aside></div>`;
  }

  const field = (name,label,value='') =>
    `<label>${esc(t(label))}<input name="${name}" required value="${esc(value)}"></label>`;
  function compose(profile, release = false, draft = null) {
    if (!profile?.project || !profile.provider) return newReview();
    const path = state.path;
    const target = /^(release|hotfix)\//.test(state.branch) ? 'main' : 'develop';
    const title = release ? t('lib.new') : t('ops.newRequest');
    const submit = release ? t('ops.publish') : createLabel(profile);
    modal(title, `<form id="hubCompose" class="hubForm"><small>${esc(profile.project)}</small>
      ${release ? field('head','ops.tagLabel',draft?.head) : field('head','lib.from',draft?.head ?? state.branch)+field('base','lib.to',draft?.base ?? target)}
      ${field('subject','ops.title',draft?.subject)}<label>${esc(t('lib.body'))}<textarea name="body">${esc(draft?.body ?? '')}</textarea></label>
      <span role="alert"></span><div class="libActions">${button('cancel',t('ui.cancel'))}<button class="primary">${esc(submit)}</button></div></form>`);
    const form = box.querySelector('#hubCompose');
    form.onsubmit = async e => {
      e.preventDefault();
      const values = new FormData(form);
      const head = values.get('head').trim(), base = values.get('base')?.trim() || '';
      const subject = values.get('subject').trim(), body = values.get('body');
      if (!head || !subject || (!release && (!base || base===head))) {
        form.querySelector('[role=alert]').textContent = t(!release && base===head ? 'lib.same' : 'ops.missing');
        return;
      }
      if (state.path !== path || pending) return;
      box.close();
      lock(true);
      try {
        const server = await api(profile,'server');
        const detail = [profile.provider,server,profile.project,release?head:t('ops.route',{from:head,to:base}),subject,body].join('\n');
        const checks = release ? [] : [previewRequest(path,{op:'create',head,base})];
        if (!await confirmMerge(release?t('ops.publishRelease'):t('ops.confirmRequest'),detail,submit,checks)) {
          if (state.path === path) compose(profile, release, {head,base,subject,body});
          return;
        }
        const result = await api(profile,release?'release-described':'create-described',JSON.stringify({title:subject,body}),head,base);
        if (state.path !== path) return;
        state.log.unshift(submit + ': ' + subject);
        context = current = null;
        if (release) window.refreshHub();
        else await render('reviews');
        message(result || submit);
      } catch (error) { failure(error); }
      finally { lock(false); }
    };
  }

  function pushTag() {
    modal(t('ops.pushTag'),`<form id="hubTag" class="hubForm">${field('tag','ops.tagName')}<small>${esc(t('ops.pushTagHint'))}</small>
      <div class="libActions">${button('cancel',t('ui.cancel'))}<button class="primary">${esc(t('ops.pushTag'))}</button></div></form>`);
    box.querySelector('#hubTag').onsubmit = event => {
      event.preventDefault();
      const value = new FormData(event.target).get('tag').trim();
      box.close();
      perform('push-tag',value).catch(failure);
    };
  }

  async function choose(target) {
    const key = target.dataset.library;
    const list = current;
    if (key === 'cancel') return box.close();
    if (key === 'accounts') return window.openAccounts(list?.profile.provider);
    if (!list || pending) return;
    const {profile,choice} = list;
    if (key === 'create' || key === 'publish') return compose(profile,key==='publish');
    if (key === 'tag') return pushTag();
    if (key === 'diff') {
      state.reviews = list.items;
      state.profile = {provider:profile.provider, project:profile.project};
      return showReview(list.items.indexOf(choice));
    }
    if (key === 'discussion') return advanced('review',{...profile,head:String(choice.number)});
    if (key === 'checks') {
      const info = document.querySelector('.remoteHub .libChecks');
      info.hidden = false;
      info.textContent = t('ops.loadingChecks');
      try { info.textContent = await api(profile,'checks','',choice.sha) || t('ops.noChecks'); }
      catch (e) { info.textContent = String(e); }
      return;
    }
    if (key === 'item') list.selected = target.dataset.entry;
    if (key.startsWith('reviews')) context.filter = key;
    if (['prev','next','refresh'].includes(key)) {
      if (key !== 'refresh') list.page += key==='prev' ? -1 : 1;
      list.request = list.items = null;
      list.error = '';
    }
    const scroll = target.closest('.libRows')?.scrollTop || 0;
    window.refreshHub();
    const rows = document.querySelector('.remoteHub .libRows');
    if (rows) rows.scrollTop = scroll;
    const buttons = document.querySelectorAll('.remoteHub [data-library]');
    const next = Array.from(buttons).find(b => b.dataset.library===key && b.dataset.entry===target.dataset.entry);
    next?.focus({preventScroll:true});
    if (key==='item' && innerWidth<=970) document.querySelector('.remoteHub .library aside')?.scrollIntoView({block:'nearest'});
  }

  document.addEventListener('click',e=>{
    const target = e.target.closest('[data-library]');
    if (target) choose(target).catch(failure);
  });
  function focusSearch(position) {
    const input = document.querySelector('.remoteHub .libFind');
    input?.focus({preventScroll:true});
    input?.setSelectionRange(position,position);
  }
  document.addEventListener('input',e=>{
    if (!e.target.matches('.remoteHub .libFind') || !current) return;
    const position = e.target.selectionStart;
    current.query = e.target.value;
    window.refreshHub();
    focusSearch(position);
  });
  return {render:renderList, create:compose, invalidate};
})();
