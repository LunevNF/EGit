'use strict';
(() => {
  const terminal = !!document.querySelector('dialog#workspace');
  const svg = window.hubIcon = name => hubIcons[name] || window.explorerIcon(name,16);
  const control = (key,label,glyph='',classes='',hint='') =>
    `<button type="button" class="${classes}" data-hub="${key}" ${hint?'aria-label="'+esc(hint)+'"':''}>${svg(glyph)}${label}</button>`;
  const tab = (key,label,on,glyph) => control(key,label,glyph,'tab').replace('<button',`<button aria-pressed="${on}"`);
  const pane = (title,body,tools='') => `<section><div class="hubHead"><h2>${title}</h2>${tools}</div>${body}</section>`;
  const path = (a,b) => `<span class="route"><code>${esc(a)}</code>${svg('arrow-right')}<code>${esc(b)}</code></span>`;
  const views = ['server','reviews','releases','flow'];
  const names = {github:'GitHub',gitlab:'GitLab',forgejo:'Forgejo'};
  let page, binding, account, address, author, remotes, filter, seq=0;
  const active = () => main.querySelector('.remoteHub');
  const glyph = () => binding?.provider.split(':')[0] || 'repository';

  function flowPanel(){
    const branch=state.branch, types=['feature','release','hotfix'];
    const k=types.findIndex(type=>branch.startsWith(type+'/'));
    const finish=[t('hub.finishFeature'),t('hub.finishRelease'),t('hub.finishHotfix')];
    const titles=[t('ui.newTask'),t('ui.prepareRelease'),t('ui.hotfix')];
    const details=[t('term.featureRoute'),t('term.releaseRoute'),t('term.hotfixRoute')];
    const actions=control('create',binding?t('lib.create',{type:glyph()==='gitlab'?'MR':'PR'}):t('ops.createRequest'), 'pr')+(k<0?'':control('finish',finish[k],'git-merge'));
    const rows=types.map((type,i)=>control(type,`<span>${titles[i]}</span>${path(i===2?'main':'develop',type+'/*')}${svg('right')}`,['branch','rocket','wrench'][i],'row')).join('');
    const service=names[glyph()];
    const ci=service ? service+(glyph()==='gitlab'?' CI/CD':' Actions') : 'CI/CD';
    return `<div class="columns"><div>
      ${pane(t('ui.currentBranch'),`<div class="pad flex wrap"><code class="branch">${svg('branch')}${esc(branch)}</code>${actions}</div>`)}
      ${pane(t('hub.start'),rows)}</div><aside>
      ${pane(t('hub.builds'),`<div class="pad stack"><b>${svg(glyph())}${ci}</b><div>${address?control('build',t('ui.openBuilds'),'external-link'):control('page0',t('ops.setupServer'),'server')}</div></div>`)}
      ${pane(t('hub.destination'),`<p>${k<0?t('hub.choose'):details[k]}</p>`)}</aside></div>`;
  }

  function overview(){
    const s=state.status;
    const tools=syncBar(s).replaceAll('data-do=', 'data-hub=');
    const [name,email]=author.split(/\r?\n/);
    const target=s.upstream_gone?t('ui.remoteBranchRemoved'):s.upstream||t('ui.noTrackingBranch');
    const status=s.files.length?t('ui.changes')+': '+s.files.length:svg('check')+t('term.clean');
    const sync=`<div class="pad flex">${path(state.branch,target)}<span class="end ${s.files.length?'':'ok'}">${status}</span></div>
      <div class="tabs">${tab('filter0',t('ui.history'),filter===0)}
      ${tab('filter1',t('ui.incoming')+' '+(s.behind||0),filter===1,'behind')}
      ${tab('filter2',t('ui.outgoing')+' '+(s.ahead||0),filter===2,'ahead')}</div><div class="hubLog"></div>`;
    const profile=account?.connected?account.provider.split(':')[1]||t('account.default'):t('ops.disconnected');
    const origin=remotes.includes('origin')?
      `<b>${svg(glyph())}${names[glyph()]||'Git'} <small>origin</small></b>
      ${account?.host && !address?'<span>'+esc(account.host)+'</span>':''}
      ${address?`<div class="flex ssh"><code dir="ltr">${esc(address)}</code>${control('copy','','copy','inlineIcon',t('about.copy'))}</div>`:''}`:
      `<div class="flex">${control('publish',t('ops.configureOrigin'),'server','primary')}${control('remote',t('ops.connect'),'plus')}</div>`;
    const connection=`<div class="pad stack">${origin}<div class="flex"><small>API</small>${esc(profile)}
      ${control('accounts',t('ops.accounts'),'user-round','end')}</div></div>`;
    const events=state.log.slice(0,4).map(text=>`<div class="event">${svg('clock')}${esc(text)}</div>`).join('');
    return `<div class="columns"><div>${pane(t('ops.sync'),sync,tools)}</div>
      <aside>${pane(t('ops.connections'),connection)}
      ${pane(t('hub.author'),`<div class="pad stack"><b>${esc(name||t('ops.missing'))}</b><small>${esc(email||'')}</small></div>`,control('identity','','edit','',t('ops.identityHint')))}
      ${events?pane(t('hub.events'),events):''}</aside></div>`;
  }
  async function historyRows(root){
    const list=root.querySelector('.hubLog'), s=state.status;
    list.textContent=t('ops.loading');
    const mode=['','incoming','outgoing'][filter];
    try{
      const read = range=>action('hub-log',range);
      const [data, incoming, outgoing]=await Promise.all([
        mode&&!s.upstream?'':read(mode),
        !mode && s.behind ? read('incoming').catch(()=>'') : '',
        !mode && s.ahead ? read('outgoing').catch(()=>'') : ''
      ]);
      if(!list.isConnected)return;
      const lines=data.split(/\r?\n/).filter(Boolean);
      const direction=new Map();
      for(const [text,iconName] of [[incoming,'behind'],[outgoing,'ahead']]){
        for(const entry of text.split('\n').filter(Boolean))direction.set(entry.split('\0')[0],iconName);
      }
      const combined=mode?lines:[...incoming.split('\n').filter(Boolean),...lines].slice(0,40);
      list.innerHTML=combined.map(line=>{
        const [sha,title,user,time]=line.split('\0');
        const date=new Date(Number(time)*1000);
        const dir=filter===1?'behind':filter===2?'ahead':direction.get(sha)||'git-commit-horizontal';
        return `<div class="commit"><span>${svg(dir)}</span><span>${esc(title)}</span><small>${esc(user)}</small>
        <code>${esc(sha)}</code><small dir="ltr">${esc(shortCommitDate(date.getTime()))}</small></div>`;
      }).join('') || '<p>'+t('term.emptyLog')+'</p>';
      if(combined.length===40)list.insertAdjacentHTML('beforeend','<small>'+t('hub.limit')+'</small>');
    }catch(error){list.textContent=String(error)}
  }

  window.refreshHub=()=>{
    const root=active();
    if(!root)return;
    const labels=[t('ops.server'),t('hub.requests'),t('ops.releases'),'Git Flow'];
    root.innerHTML=`<div class="hubNav">${labels.map((text,i)=>tab('page'+i,(terminal?`<kbd>${i+1}</kbd>`:'')+text,i===page,['server','pr','tag','graph'][i])).join('')}</div>
      <div>${page===0?overview():page===3?flowPanel():window.hubLibrary.render(page,binding)}</div>
      ${terminal?`<div class="hubKeys"><kbd>1-4</kbd>${t('hub.sections')} <kbd>A</kbd>${t('ops.accounts')} <kbd>F</kbd>${t('ops.fetch')} <kbd>J / K</kbd>${t('hub.rows')} <kbd>Enter</kbd>${t('hub.chooseRow')} <kbd>Esc</kbd>${t('ops.back')}</div>`:''}`;
    if(page===0)historyRows(root);
  };
  window.openHub=async view=>{
    const token=++seq,id=revision;
    const next=views.indexOf(view);
    if(page!==next||main.dataset.hubPath!==state.path)filter=0;
    main.dataset.hubPath=state.path;
    page=next;
    window.hubLibrary.invalidate();
    main.innerHTML='<div class="pad">'+t('ops.loading')+'</div>';
    const [profiles,url,identity,servers]=await Promise.all([
      repositoryProfiles(state.path),action('origin').catch(()=>''),action('author'),action('remotes')
    ]);
    if(token!==seq||id!==revision)return;
    binding=profiles.binding?.provider?profiles.binding:null;
    account=profiles.profiles.find(p=>p.provider===binding?.provider);
    address=url;author=identity;remotes=servers.split(/\r?\n/);
    main.innerHTML=`<div class="remoteHub ${terminal?'term':''}"></div>`;
    window.refreshHub();
  };
  function editConnection(op) {
    const identity = op==='identity';
    const trigger = active().querySelector('[data-hub="'+op+'"]');
    const section = trigger.closest('section');
    const body = section.querySelector('.pad');
    if (section.querySelector('form')) return;
    const [name,email] = author.split(/\r?\n/);
    const input = (key,label,value='') => '<label>'+esc(label)+'<input name="'+key+'" value="'+esc(value)+'" required></label>';
    const form = document.createElement('form');
    form.className = 'stack pad hubEdit';
    form.innerHTML = (identity ? input('name',t('ops.author'),name)+input('email',t('ops.email'),email) : input('value',commands.remote[2]))+
      '<span role="alert"></span><div class="flex wrap">'+control('cancelEdit',t('ui.cancel'))+
      '<button class="primary">'+t(identity?'ops.save':'ops.connect')+'</button></div>';
    body.hidden = true;
    trigger.disabled = true;
    section.append(form);
    const close = () => { form.remove(); body.hidden=false; trigger.disabled=false; trigger.focus(); };
    form.querySelector('[data-hub=cancelEdit]').onclick=close;
    form.onkeydown = e => { if(e.key==='Escape'){ e.stopPropagation(); close(); } };
    form.onsubmit = async e => {
      e.preventDefault();
      if (pending) return;
      const data = new FormData(form);
      const value = identity ? data.get('name').trim()+' <'+data.get('email').trim()+'>' : data.get('value').trim();
      const error = form.querySelector('[role=alert]');
      if (identity && (!data.get('name').trim() || !data.get('email').trim())) {error.textContent=t('ops.missing');return;}
      if (!identity && /^https?:\/\/[^/]*@/i.test(value)) {error.textContent=t('ops.credentials');return;}
      if (!value) {error.textContent=t('ops.missing');return;}
      lock(true);
      try {
        await action(op,value);
        if (!form.isConnected) return;
        state.log.unshift(commands[op][0]);
        await openRepo(state.path,false,{view:'server'});
      } catch (e) { error.textContent=String(e); }
      finally { lock(false); }
    };
    form.querySelector('input').focus();
  }
  function edit(op){
    if(op==='identity'||op==='remote')return editConnection(op);
    const input=(key,label,value='')=>`<label>${esc(label)}<input name="${key}" value="${esc(value)}" required></label>`;
    modal(commands[op][0],`<form class="hubForm">
      ${input('value',commands[op][2])}
      <button class="primary">${commands[op][0]}</button></form>`);
    box.querySelector('.hubForm').onsubmit=e=>{
      e.preventDefault();
      const f=new FormData(e.target);
      const value=f.get('value').trim();
      box.close();perform(op,value).catch(failure);
    };
  }
  async function handle(key){
    if(pending)return;
    if(key.startsWith('page'))return render(views[Number(key.at(-1))]);
    if(key.startsWith('filter')){filter=Number(key.at(-1));window.refreshHub();active().querySelector('[data-hub="'+key+'"]').focus();return}
    if(key==='accounts')return window.openAccounts(binding?.provider);
    if(key==='create')return window.hubLibrary.create(binding);
    if(key==='copy')return navigator.clipboard.writeText(address);
    if(key==='refresh')return openRepo(state.path,false,{view:state.view});
    if(['publish','build'].includes(key))return terminal?routeTerminal(key):route(key);
    if(!terminal&&['feature','release','hotfix'].includes(key))return createBranch(['feature','release','hotfix'].indexOf(key));
    if(['feature','release','hotfix','identity','remote'].includes(key))return edit(key);
    if(['fetch','pull','push','finish'].includes(key))return perform(key);
  }
  document.addEventListener('egit:accounts-changed',()=>{if(active())window.openHub(state.view).catch(failure)});
  document.addEventListener('click',e=>{
    const b=e.target.closest('.remoteHub [data-hub]');
    if(b)handle(b.dataset.hub).catch(failure);
  });
  document.addEventListener('keydown',e=>{
    const root=active();
    if(!root||pending||box.open||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable=true]'))return;
    if(document.querySelector('dialog[open]:not(#workspace)'))return;
    const cmd={Digit1:'page0',Digit2:'page1',Digit3:'page2',Digit4:'page3',KeyA:'accounts',KeyF:'fetch'}[e.code];
    if(cmd){e.preventDefault();e.stopImmediatePropagation();handle(cmd).catch(failure);return}
    if(!['KeyJ','KeyK','ArrowDown','ArrowUp'].includes(e.code))return;
    const rows=[...root.querySelectorAll('button.row')];
    if(!rows.length)return;
    e.preventDefault();e.stopImmediatePropagation();
    const n=rows.indexOf(document.activeElement);
    rows[n<0?0:(n+rows.length+(['KeyJ','ArrowDown'].includes(e.code)?1:-1))%rows.length].focus();
  },true);
})();
