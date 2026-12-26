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
    const rows=document.querySelector('.remoteHub .libRows');
    if(rows && list.scroll)rows.scrollTop=list.scroll;
    if (caret !== null) focusSearch(caret);
  }

  function detail(item, pr, gl) {
    const title = pr ? (gl ? 'MR ' : 'PR ') + number(item, gl) : item.tag;
    const route = pr ? `<span class="route"><code dir="auto">${esc(item.from || '')}</code>${icon('arrow-right')}<code dir="auto">${esc(item.to || '')}</code></span>` : '';
    const actions = pr ? `<div class="flex wrap">${button('diff', t('ops.changes'), 'file')}
      ${button('discussion',t('ops.discussion'),'pr')}
      ${item.sha ? button('checks', t('ops.ci'), 'check') : ''}</div><pre hidden class="libChecks" role="status"></pre><div class="libDiscussion"></div>` : '';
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
      return pane(heading, button('accounts', t('ops.accounts'), 'user-round')+(pr?button('create',t('ops.createRequest'),'plus'):''), '<p>'+esc(t('lib.bind'))+'</p>');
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
  async function compose(profile, release = false, profiles = null) {
    const path = state.path, id = revision;
    const bound = Boolean(profile?.provider && profile.project);
    if (!profiles) profiles = (await repositoryProfiles(path)).profiles;
    if (path !== state.path || id !== revision || box.open) return;
    if (!profiles.some(p=>p.provider===profile?.provider) && bound) profiles.push(profile);
    if (!profiles.length) return window.openAccounts();
    const prefix = 'host:'+path;
    const target = /^(release|hotfix)\//.test(state.branch) ? 'main' : 'develop';
    const title = release ? t('lib.new') : t('ops.newRequest');
    const choice = profiles.find(p=>p.provider===(profile?.provider || prefs[prefix])) || profiles[0];
    const account = bound ? '<small class="libAccount">'+icon(choice.provider.split(':')[0])+'<bdi>'+esc(serverLabel(choice,profile.project))+'</bdi></small>' :
      '<label>'+t('ops.platform')+'<select name="provider">'+profiles.map(p=>'<option value="'+esc(p.provider)+'"'+(choice===p?' selected':'')+'>'+esc(serverLabel(p))+'</option>').join('')+'</select></label>'+
      field('project','ops.project',prefs[prefix+':'+choice.provider] || '');
    modal(title, '<form id="hubCompose" class="hubForm">'+account+
      (release ? field('head','ops.tagLabel') :
        '<div class="libRoute">'+field('head','lib.from',state.branch)+field('base','lib.to',target)+'</div>')+
      field('subject','ops.title',release?'':state.branch)+
      '<label>'+esc(t('lib.body'))+'<textarea name="body"></textarea></label>'+
      (release && !isGitLab(choice)?'<label class="libDraft"><input type="checkbox" name="draft" checked>'+t('lib.draft')+'</label>':'')+
      '<small role="status"></small><span role="alert"></span><div class="libActions">'+
      button('cancel',t('ui.cancel'))+'<button class="primary" type="submit"></button></div></form>');
    const form = box.querySelector('#hubCompose');
    const submit = form.querySelector('[type=submit]');
    const status = form.querySelector('[role=status]'), error = form.querySelector('[role=alert]');
    const fields = form.elements;
    const getProfile = () => bound ? profile : {provider:fields.provider.value,project:fields.project.value.trim()};
    let generation=0,timer;
    const refresh = () => {
      clearTimeout(timer);
      error.textContent='';
      const token=++generation;
      const selected=getProfile();
      const head=fields.head.value.trim();
      if (release) {
        const draft=fields.draft?.checked;
        submit.textContent=draft?t('ops.save'):t('ops.publishRelease');
        status.textContent=draft?'':t('audit.publish',{tag:head || t('ops.tagLabel')});
        return;
      }
      submit.textContent=createLabel(selected);
      const base=fields.base.value.trim();
      status.textContent='';
      if (!bound) {status.textContent=t('ops.pushSource');return;}
      if (!base || !head || base===head) return;
      status.textContent=t('ops.loading');
      timer=setTimeout(async()=>{
        if (!form.isConnected || !box.open || state.path!==path) return;
        const report=await previewRequest(path,{op:'create',head,base});
        if (token===generation)status.textContent=report.text;
      },300);
    };
    if (!bound) fields.provider.onchange=()=>{
      fields.project.value=prefs[prefix+':'+fields.provider.value] || '';
      refresh();
    };
    form.oninput=e=>{
      if (['head','base','draft'].includes(e.target.name)) refresh();
    };
    refresh();
    form.onsubmit = async e => {
      e.preventDefault();
      const selected=getProfile(), head=fields.head.value.trim(), base=fields.base?.value.trim() || '';
      const subject=fields.subject.value.trim(),body=fields.body.value,draft=!!fields.draft?.checked;
      if (!selected.project || !head || !subject || (!release && (!base || base===head))) {
        error.textContent=t(!release && base===head ? 'lib.same' : 'ops.missing');
        return;
      }
      if (state.path!==path || id!==revision || pending || form.inert) return;
      const preventClose=event=>event.preventDefault();
      box.addEventListener('cancel',preventClose);
      box.inert=true;
      lock(true);
      try {
        const payload={title:subject,body};
        if (release) payload.draft=draft;
        const result=await api(selected,release?'release-described':'create-described',JSON.stringify(payload),head,base);
        if (state.path!==path || id!==revision) return;
        box.close();
        context=current=null;
        state.log.unshift(submit.textContent+': '+subject);
        prefs[prefix]=selected.provider;
        prefs[prefix+':'+selected.provider]=selected.project;
        if (release) window.refreshHub();
        else await render('reviews');
        message(result || submit.textContent);
      } catch (e) {
        if (box.open && form.isConnected) error.textContent=String(e);
        else failure(e);
      } finally {
        box.removeEventListener('cancel',preventClose);
        box.inert=false;
        lock(false);
      }
    };
  }

  async function pushTag(anchor) {
    const toolbar=anchor.closest('section').querySelector('.hubHead');
    const previous=toolbar.parentElement.querySelector('.libPush');
    if (previous) { previous.remove();return; }
    const form=document.createElement('form');
    form.className='libPush pad stack';
    form.textContent=t('ops.loading');
    toolbar.after(form);
    const path=state.path;
    try {
      const [tags,url]=await Promise.all([action('tags'),action('origin')]);
      if (!form.isConnected || path!==state.path) return;
      const names=tags.split(/\r?\n/).filter(Boolean);
      if (!names.length) { form.textContent=t('ops.noTags');return; }
      form.innerHTML='<small dir="ltr">'+esc(url)+'</small><div class="flex wrap"><label>'+t('ops.tagName')+
        '<select name="tag">'+names.map(tag=>'<option>'+esc(tag)+'</option>').join('')+'</select></label>'+
        '<button class="primary">'+t('ops.pushTag')+'</button></div><small>'+t('audit.tagTrigger')+'</small>';
      form.onsubmit=event=>{
        event.preventDefault();
        if (state.path===path) perform('push-tag',form.elements.tag.value,path).catch(failure);
      };
      form.querySelector('select').focus();
    } catch (e) { form.textContent=String(e); }
  }

  async function choose(target) {
    const key = target.dataset.library;
    const list = current;
    if (key === 'cancel') return box.close();
    if (key === 'accounts') return window.openAccounts(list?.profile.provider);
    if (!list && key==='create' && !pending) return newReview();
    if (!list || pending) return;
    const {profile,choice} = list;
    if (key === 'create' || key === 'publish') return compose(profile,key==='publish');
    if (key === 'tag') return pushTag(target);
    if (key === 'diff') {
      list.scroll=document.querySelector('.remoteHub .libRows')?.scrollTop || 0;
      state.reviews = list.items;
      state.profile = {provider:profile.provider, project:profile.project};
      return showReview(list.items.indexOf(choice));
    }
    if (key === 'discussion') return advanced('review',{...profile,head:String(choice.number),expected:choice.sha,closed:list.op!=='reviews'});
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
    if(key==='item') list.scroll=scroll;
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
