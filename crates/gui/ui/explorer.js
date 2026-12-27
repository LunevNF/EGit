'use strict';

(() => {
  const key = window.projectKey;
  const parentPath = path => path.slice(0, Math.max(0, path.lastIndexOf('/'), path.lastIndexOf('\\')));
  const names = new Intl.Collator(uiLanguage(), {numeric:true, sensitivity:'base'});
  const columns = ['type','branch','changed','behind','ahead'];
  const descending = key => ['recent','feed','changed','ahead','behind'].includes(key);
  const dates = new Intl.DateTimeFormat(uiLanguage(),{dateStyle:'short',timeStyle:'medium'});
  const age = timestamp => {
    if (!timestamp) return '';
    const minutes = Math.max(0, Math.floor((Date.now() / 1000 - timestamp) / 60));
    if (minutes < 60) return t('explorer.minutes', {n:minutes});
    if (minutes < 1440) return t('explorer.hours', {n:Math.floor(minutes / 60)});
    return t('explorer.days', {n:Math.floor(minutes / 1440)});
  };

  // Compare canonical paths but store the original spelling, including UNC prefixes.
  function pathIndex(values) {
    const paths = new Map();
    if (Array.isArray(values)) for (const path of values) {
      if (typeof path === 'string' && path) paths.set(key(path),path);
    }
    return {
      add:path => paths.set(key(path),path),
      has:path => paths.has(key(path)),
      delete:path => paths.delete(key(path)),
      paths:() => [...paths.values()],
    };
  }
  let settingsVersion = 0;
  let writes = Promise.resolve();
  // The scoped switcher can be opened from history before the first catalog visit.
  let firstProfile = window.__TAURI__ && window.invoke('explorer_load').then(settings=>{
    if (settings && settingsVersion===0) prefs.projectExplorer=JSON.stringify(settings);
    return settings;
  }).catch(()=>null);
  function persist(settings) {
    settingsVersion++;
    prefs.projectExplorer = JSON.stringify(settings);
    if (window.__TAURI__) {
      writes = writes.then(() => window.invoke('explorer_save',{settings})).catch(failure);
    }
  }

  const mark = (name,size=16) => icon(name,size);
  const action = (id,name,text,active=false) =>
    `<button data-act="${id}" ${id==='menu'?'aria-haspopup="menu" aria-expanded="false"':''} data-tip="${text}" aria-label="${text}" class="mini ${active?'marked':''}">${mark(name)}</button>`;
  const previousToolbar = window.catalogToolbar;
  window.catalogToolbar = (root,actions) => {
    const tpl=document.createElement('template');
    tpl.innerHTML=previousToolbar(root,actions);
    const tools=tpl.content;
    tools.querySelector('.catalogActions').insertAdjacentHTML('afterbegin',`
      <label class="arrange" data-tip="${t('explorer.sortTip')}">
      ${mark('arrange')}<select id="sortProjects" aria-label="${t('explorer.sort')}">
      <option value="name">${t('explorer.byName')}</option><option value="recent">${t('explorer.recent')}</option>
      ${columns.map(id=>`<option value="${id}">${t(`sort.${id}`)}</option>`).join('')}
      <option value="feed">${t('explorer.feed')}</option></select></label>`);
    return tpl.innerHTML;
  };

  window.mountCatalog=(container,model)=>{
    const query=$('#query'), sort=$('#sortProjects');
    let tree, nodes, current, rows=[], outside, roots, stars, folded, closed, order, mode;
    let desc;
    function load(saved) {
      roots=pathIndex(saved?.roots);
      stars=pathIndex(saved?.stars);
      folded=pathIndex(saved?.folded);
      closed=pathIndex(saved?.closed);
      order=['recent','feed'].includes(saved?.order) ? saved.order : 'name';
      if (order==='name' && columns.includes(prefs.catalogColumn)) order=prefs.catalogColumn;
      desc=prefs.catalogDirection === order ? !descending(order) : descending(order);
      mode=['roots','stars'].includes(saved?.mode) ? saved.mode : 'folders';
      sort.value=order;
      // The dropdown may already be mounted when the shared profile arrives.
      if(sort.hidden) for(const option of sort.options) option.defaultSelected=option.selected;
    }
    let saved;
    try { saved=JSON.parse(prefs.projectExplorer); } catch { /* No local preferences yet. */ }
    load(saved);
    // GUI-only columns must not introduce unsupported enum values in shared settings.
    const sharedOrder=()=>columns.includes(order)?'name':order;
    const save=()=>persist({roots:roots.paths(),stars:stars.paths(),folded:folded.paths(),closed:closed.paths(),order:sharedOrder(),mode});
    const toggle=(set,path)=>{ if(!set.delete(path)) set.add(path); save(); };
    const recent = new Map();
    const direction = value => desc ? -value : value;
    const compare = (a,b) => {
      if (order==='type') return direction(names.compare(kind(a),kind(b))) || names.compare(a.name,b.name);
      if (order==='recent'||order==='feed') return direction(recent.get(a)-recent.get(b)) || names.compare(a.name,b.name);
      return (order==='name' ? direction(1) : 1)*names.compare(a.name,b.name);
    };
    const activity=p=>{
      const stamp=sync.activity?.(p) || p.activity;
      return Number.isSafeInteger(stamp) && stamp>0 && stamp<=8640000000000 ? stamp : 0;
    };
    const contains=(parent,child)=>child.id>parent.id && child.id<parent.end;
    const disk = window.__TAURI__ && window.folderBrowser?.(model.root,path=>{
      if(!container.isConnected)return;
      const wasEmpty=!current.items.length;
      rebuild();
      const added=path && nodes.find(n=>key(n.path)===key(path));
      if(added){
        query.value='';
        model.onQuery('');
        choose(added);
        left.querySelector('.chosen')?.scrollIntoView({block:'nearest'});
      } else {
        draw();
        if(wasEmpty && current.items.length)sync.auto();
      }
    },found=>container.isConnected && !model.busy && !model.dirtyOnly && window.mergeDiscovered(model.items,found));
    function rebuild() {
      tree=window.projectTree(model.root,model.items,disk?.paths(),[...roots.paths(),model.selected].filter(Boolean));
      nodes=[];
      function register(n,parent) {
        n.id=nodes.push(n)-1;
        n.parent=parent;
        const nested=new Set();
        for(const child of n.children) {
          register(child,n);
          for(const project of child.items) nested.add(project);
        }
        n.direct=n.items.filter(p=>!nested.has(p));
        n.own=n.direct.find(p=>key(p.path)===key(n.path));
        // Both terminals can bookmark a repository with no subfolders.
        // Keep these entries in the flat tabs without duplicating ordinary rows.
        for (const p of n.direct) {
          if (key(p.path)===key(n.path) || !(stars.has(p.path)||roots.has(p.path))) continue;
          const id=nodes.length;
          nodes.push({id,end:id+1,parent:n,path:p.path,name:p.name,items:[p],direct:[p],own:p,children:[],leaf:true});
        }
        n.end=nodes.length;
      }
      register(tree,null);
      outside=null;
      if(tree.outside.length) {
        outside={name:t('catalog.other'),path:'@outside',children:[],items:tree.outside};
        register(outside,null);
      }
      current=nodes.find(n=>key(n.path)===key(model.selected || model.root)) || tree;
    }
    rebuild();
    query.value=model.query;
    container.classList.add('catalogView','explorer');
    container.innerHTML=`
      <aside class="catalogFolders">
        <div class="explorerTabs" aria-label="${t('explorer.show')}">
          <button data-tab="folders">${mark('folder')}${t('explorer.folders')}</button>
          <button data-tab="roots">${mark('project')}${t('ui.projects')}</button>
          <button data-tab="stars">${mark('star')}${t('explorer.stars')}</button>
          <div class="treeTools"><button type="button" class="mini" data-act="treeFoldAll"></button></div>
        </div>
        <div class="catalogNodes"></div>
      </aside>
      <section class="catalogRepos">
        <div class="catalogSync"></div>
        <div class="rightBody">
          <div class="locationBar"></div>
          <div class="catalogRows"></div>
        </div>
      </section>`;
    const left=container.querySelector('.catalogNodes'), list=container.querySelector('.catalogRows');
    const bar=container.querySelector('.locationBar');
    // Keep the original click target alive while scan and status updates arrive.
    let pressed=null, deferred=false, releaseTimer;
    function release(e) {
      if(pressed===null || (e.pointerId!=null && pressed!==e.pointerId))return;
      clearTimeout(releaseTimer);
      releaseTimer=setTimeout(()=>{
        pressed=null;
        if(deferred && container.isConnected) draw();
      },0);
    }
    const ends=['pointerup','pointercancel','blur'];
    for(const type of ends) window.addEventListener?.(type,release);
    const sync=window.catalogSync(container,model,draw);
    const markable=n=>n!==outside && !!n.path;
    const isRoot=n=>markable(n)&&roots.has(n.path),isStar=n=>markable(n)&&stars.has(n.path);
    const kind=n=>isRoot(n)?'project':n===tree?'layers':'folder';
    const name=n=>n.name || t('explorer.all');
    function refreshMarks() {
      if(mode!=='folders' && !(mode==='stars'?isStar:isRoot)(current)){
        const next=nodes.filter(mode==='stars'?isStar:isRoot).sort(compare)[0];
        if(next)return choose(next);
        mode='folders';
        save();
        if(current.leaf) return choose(current.parent);
      }
      draw();
    }
    const toggleRoot=n=>{
      toggle(roots,n.path);
      message(isRoot(n)?t('explorer.marked',{name:name(n)}):t('explorer.unmarked'));
      refreshMarks();
    };
    function choose(n) {
      if((mode==='stars'&&!isStar(n)) || (mode==='roots'&&!isRoot(n)))mode='folders';
      for(let parent=n.parent;parent;parent=parent.parent) folded.delete(parent.path);
      model.selected=n.path;
      save();
      sync.stop();
      current=n;
      model.onSelect(n.path);
      list.scrollTop=0;
      draw();
      sync.select();
      disk?.read(n.path);
    }
    function leftRow(n,depth,flat=false) {
      const lazy=disk && !n.own && markable(n) && !n.children.length && !disk.loaded(n.path);
      const open=!folded.has(n.path) && !lazy, arrow=(n.children.length||lazy)&&!flat;
      const path=flat?parentPath(n.path):'';
      return `<div data-node="${n.id}" style="--level:${depth}" class="treeLine ${current===n?'chosen':''} ${kind(n)}Line">
        ${arrow?`<button class="twisty" data-act="fold" aria-expanded="${open}" aria-label="${open?t('explorer.collapse'):t('explorer.expand')} ${esc(name(n))}">${mark('down',14)}</button>`:'<span></span>'}
        <button data-act="choose" class="treeName" aria-pressed="${current===n}" data-tip="${esc(n.path)}">
          ${mark(flat && n.own && !isRoot(n)?window.repoGlyph(n.own.provider):kind(n),17)}<span class="ell">${esc(n===tree&&!flat?t('explorer.all'):name(n))}${path?`<small class="ell">${esc(path)}</small>`:''}</span>
          <small>${order==='name'?n.items.length:age(recent.get(n))}</small></button>
        ${action('star','star',isStar(n)?t('explorer.unstar'):t('explorer.star'),isStar(n))}
        ${action('menu','more',t('explorer.actions'))}
      </div>`+(arrow&&open?[...n.children].sort(compare).map(child=>leftRow(child,depth+1)).join(''):'');
    }
    // Walk the visible rows backwards. A pending sibling keeps its parent's
    // vertical connector alive across the whole intervening subtree.
    function connectRows(area) {
      const stack=[];
      for(const row of [...area.children].reverse()){
        const depth=Number(row.style.getPropertyValue('--level'));
        if(!Number.isInteger(depth))continue;
        while(stack.length>depth+1)stack.pop();
        const sibling=stack[depth];
        if(depth){
          row.classList.add('childRow');
          if(!sibling)row.classList.add('lastChild');
          for(let level=1;level<depth;level++){
            if(stack[level])row.insertAdjacentHTML('beforeend',
              `<i aria-hidden="true" class="trunk" style="--column:${level-1}"></i>`);
          }
        }
        if(row.nextElementSibling?.style.getPropertyValue('--level')===String(depth+1)){
          row.insertAdjacentHTML('beforeend','<i aria-hidden="true" class="stem"></i>');
        }
        stack[depth]=row;
      }
    }
    const searchClosed=new Set();
    const single=n=>n.own && n.items.length===1 && !n.children.length;
    const groups=()=>nodes.filter(n=>contains(current,n)&&!n.leaf&&n.items.length&&!single(n));
    const groupState=()=>query.value.trim()?searchClosed:closed;
    const treeBranches=()=>nodes.filter(n=>n.children.length);
    const canExpand=branches=>branches.some(n=>folded.has(n.path));
    function drawLeft() {
      const tools=container.querySelector('.treeTools');
      tools.hidden=mode!=='folders';
      const button=tools.querySelector('[data-act=treeFoldAll]');
      const branches=treeBranches();
      const expand=canExpand(branches);
      const label=expand?t('term.unfoldAll'):t('term.foldAll');
      button.disabled=!branches.length;
      button.setAttribute('aria-label',label);
      button.setAttribute('data-tip',label);
      button.innerHTML=mark(expand?'unfold':'fold');
      container.querySelectorAll('[data-tab]').forEach(b=>{
        b.setAttribute('aria-pressed',String(b.dataset.tab===mode));
        b.setAttribute('aria-label',b.textContent.trim());
      });
      const filtered=nodes.filter(mode==='stars'?isStar:isRoot).sort(compare);
      left.innerHTML=mode==='folders'?leftRow(tree,0)+(outside?leftRow(outside,0):''):filtered.map(n=>leftRow(n,0,true)).join('') ||
        `<div class="empty">${mode==='stars'?t('explorer.noStars'):t('explorer.noRoots')}<button data-act="folders">${t('explorer.back')}</button></div>`;
      connectRows(left);
      for(const row of left.querySelectorAll('[data-node]')) if(!markable(nodes[row.dataset.node])) {
        for(const button of row.querySelectorAll('.mini')) button.disabled=true;
      }
    }
    function drawBar() {
      const chain=nodes.filter(n=>current===n||contains(n,current));
      const crumb=chain.map(n=>`<button data-node="${n.id}" data-act="choose" data-tip="${esc(n.path)}">${esc(name(n))}</button>`).join(mark('right',12));
      const root=isRoot(current);
      const hasClosed=groups().some(n=>groupState().has(n.path));
      bar.innerHTML=`<div class="crumb">${mark(kind(current))}${crumb}</div>
        <button data-act="root" class="projectToggle" aria-pressed="${root}" data-tip="${root?t('explorer.unmark'):t('explorer.mark')}">
        ${mark(root?'check':'project')}${root?t('explorer.root'):t('explorer.make')}</button>
        ${action('star','star',isStar(current)?t('explorer.unstar'):t('explorer.star'),isStar(current))}
        ${action('foldAll',hasClosed?'unfold':'fold',hasClosed?t('explorer.unfold'):t('explorer.fold'))}`;
      if(!markable(current)) for(const b of bar.querySelectorAll('[data-act=root],[data-act=star]')) b.disabled=true;
      const trail=bar.querySelector('.crumb');
      trail.scrollLeft=document.dir==='rtl'?-trail.scrollWidth:trail.scrollWidth;
      bar.querySelector('[data-act=foldAll]').disabled=order==='feed'||!groups().length;
    }

    function repoHeader() {
      const field = (id,glyph='') => {
        const label = t(id==='recent'?'ui.date':'sort.'+id);
        const active = id===order || (order==='feed' && id==='recent');
        const tip = label + (active ? ' (' + t(desc?'sort.desc':'sort.asc') + ')' : '');
        return `<button class="sortColumn" data-column="${id}" aria-pressed="${active}" aria-label="${tip}" data-tip="${tip}">
          ${glyph?mark(glyph,14):'<bdi class="ell">'+label+'</bdi>'}${active?mark(desc?'next':'prev',12):''}</button>`;
      };
      return `<div class="repoLine repoHeader" style="--level:0">
        ${field('type','layers')}<div class="repoNames">${field('name')}${field('branch')}</div>
        <div class="repoFacts">${field('changed')}${field('behind','behind')}${field('ahead','ahead')}</div>
        ${field('recent')}</div>`;
    }
    function repoRow(p,level,group,count) {
      const i=rows.push(p)-1;
      const parent=parentPath(p.path);
      const stamp=activity(p);
      const others=sync.branches?.(p) || [];
      const paired=others.filter(b=>b.behind!=null).length;
      const incoming=others.some(b=>b.behind), outgoing=others.some(b=>b.ahead);
      const tone=others.some(b=>b.ahead && b.behind)?'both':incoming?'incoming':outgoing?'outgoing':'remote';
      const preview=others.length ? `<button class="branchSignal" data-act="activity" data-tone="${tone}"
        aria-expanded="false" aria-label="${t('batch.other')} (${paired}), ${t('branch.remoteOnly')} (${others.length-paired})">${paired?mark('branch',14)+paired:''}${others.length>paired?`<span class="remoteOnly">${mark('server',13)}${others.length-paired}</span>`:''}</button>` : '';
      const converted=stamp ? dates.format(stamp*1000) : '';
      const open=group && !groupState().has(group.path);
      const tip=count ? esc(t(open?'explorer.collapse':'explorer.expand')+' '+p.name+' ('+count+')') : '';
      const hidden=window.catalogExclusions?.hidden(p.path);
      return `<div class="repoLine ${model.active&&key(p.path)===key(model.active)?'active':''} ${order==='feed'?'inFeed':''}" data-row="${i}" style="--level:${level}">
        <div class="repoSelect">
          ${count?`<button class="twisty" data-act="group" data-group="${group.id}" aria-expanded="${open}" aria-label="${tip}" data-tip="${tip}">${mark('down',14)}</button>`:''}
          <label><input type="checkbox" aria-label="${esc(t('explorer.select',{path:p.path}))}" ${sync.checked(p)?'checked':''}></label>
        </div>
        <div class="repoIdentity"><button data-act="history" class="repoTitle" data-tip="${esc(p.path)}">
          ${mark(window.repoGlyph(p.provider),16)}<span class="ell">${hidden?`<i class="excludedRepo" data-tip="${esc(window.catalogExclusions.action(p.path))}">${mark('minus',14)}</i>`:''}${esc(p.name)}${order==='feed'?`<small class="ell">${esc(parent)}</small>`:''}</span>
        </button>
          <span class="catalogBranch">${mark('branch',14)}<bdi class="ell" data-tip="${esc(sync.branch(p))}">${esc(sync.branch(p))}</bdi>${preview}</span>
        </div>
        ${sync.row(p)}
        <time data-tip="${stamp?esc(t('explorer.last',{date:converted})):''}">${age(stamp)}</time>
        ${action('repoStar','star',stars.has(p.path)?t('explorer.unstar'):t('explorer.star'),stars.has(p.path))}
        ${action('history','clock',t('ui.history'))}${action('changes','file',t('ui.changes'))}
      </div>`;
    }
    function branchPopup(anchor) {
      if(anchor.getAttribute('aria-expanded')==='true')return;
      const project=rows[anchor.closest('[data-row]').dataset.row];
      const branches=sync.branches(project).slice().sort((a,b)=>
        Number(a.behind==null)-Number(b.behind==null) || b.time-a.time);
      closeMenu?.();
      const popup=document.createElement('section');
      popup.className='branchPopup';
      popup.popover='auto';
      popup.tabIndex=0;
      popup.setAttribute('aria-label',t('batch.other'));
      const paired=branches.filter(b=>b.behind!=null).length;
      popup.innerHTML=`<section class="branchCaption">${mark('branch',15)}${t('batch.other')} (${paired})<bdi class="ell">${esc(project.name)}</bdi></section>`+
        branches.map((b,index)=>{
          const delta=branchDelta(b);
          const tone=b.behind==null?'remote':b.ahead&&b.behind?'both':b.behind?'incoming':'outgoing';
          const pair=b.local && !b.name.endsWith('/'+b.local)?esc(b.local)+' <span class="refDirection">'+mark('back',14)+'</span> '+esc(b.name):esc(b.name);
          const divider=index===paired?`<section class="branchCaption remoteOnly">${mark('server',14)}${t('branch.remoteOnly')} (${branches.length-paired})</section>`:'';
          return `${divider}<div data-tone="${tone}">${mark('branch',14)}<bdi>${pair}</bdi><strong>${delta}</strong>
            <small>${esc(b.author)}</small><time>${esc(dates.format(b.time*1000))}</time></div>`;
        }).join('');
      container.append(popup);
      const events=new AbortController();
      const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:events.signal});
      let timer;
      function close(){
        clearTimeout(timer);
        events.abort();
        anchor.setAttribute('aria-expanded','false');
        popup.remove();
        if(closeMenu===close)closeMenu=null;
      }
      closeMenu=close;
      const delay=()=>{clearTimeout(timer);timer=setTimeout(close,220);};
      for(const node of [anchor,popup]){
        listen(node,'pointerenter',()=>clearTimeout(timer));
        listen(node,'pointerleave',delay);
      }
      listen(window,'keydown',e=>{
        if(e.key==='Escape'){ e.preventDefault(); close(); anchor.focus({preventScroll:true}); }
      });
      const outside=e=>{if(!popup.contains(e.target)&&!anchor.contains(e.target))close();};
      listen(window,'pointerdown',outside);
      listen(window,'focusin',outside);
      listen(list,'scroll',close);
      listen(window,'resize',close);
      listen(popup,'toggle',e=>{if(e.newState==='closed')close();});
      anchor.setAttribute('aria-expanded','true');
      popup.showPopover?.();
      const r=anchor.getBoundingClientRect(), gap=6;
      popup.style.left=Math.max(gap,Math.min(r.left,innerWidth-popup.offsetWidth-gap))+'px';
      const below=innerHeight-r.bottom;
      const down=below>=popup.offsetHeight+gap || below>=r.top;
      popup.style.maxHeight=Math.min(360,(down?below:r.top)-2*gap)+'px';
      popup.style.top=(down?r.bottom+gap:r.top-gap-popup.offsetHeight)+'px';
    }
    list.onpointerover=e=>{
      const anchor=e.target.closest('.branchSignal');
      if(anchor&&e.pointerType!=='touch')branchPopup(anchor);
    };
    function draw() {
      if(pressed!==null){deferred=true;return;}
      deferred=false;
      const focused=document.activeElement;
      const focusLine=focused?.closest?.('[data-row]');
      const focusedProject=focusLine && list.contains(focusLine) ? rows[focusLine.dataset.row] : null;
      const focusNode=focused?.closest?.('[data-node]');
      const focusArea=focused?.closest?.('.catalogNodes,.catalogRows,.locationBar');
      const leftTop=left.scrollTop, listTop=list.scrollTop;
      recent.clear();
      if(order!=='name') for(const n of nodes) recent.set(n,n.items.reduce((max,p)=>Math.max(max,activity(p)),0));
      const words=query.value.trim().toLowerCase().replaceAll('\\','/').split(/\s+/).filter(Boolean);
      const matches=!words.length ? current.items : current.items.filter(p=>{
        const search=[p.name,p.path,sync.branch(p),...(sync.branches?.(p)||[]).flatMap(b=>[b.name,b.author]),p.kind,p.provider].join(' ').toLowerCase().replaceAll('\\','/');
        return words.every(w=>search.includes(w));
      });
      sync.paint(current,matches);
      const visible=new Set(matches.filter(sync.match));
      drawLeft();drawBar();
      rows=[];
      const byRepo=(a,b)=>{
        const tie=names.compare(a.name,b.name);
        if(order==='name') return direction(tie);
        if(order==='type') return direction(names.compare(a.provider||a.kind||'',b.provider||b.kind||'')) || tie;
        if(order==='branch') return direction(names.compare(sync.branch(a)||'',sync.branch(b)||'')) || tie;
        const value = order==='recent'||order==='feed' ? activity : p=>sync.metric(p,order);
        const x=value(a), y=value(b);
        if(x==null || y==null) return Number(x==null)-Number(y==null) || tie;
        return direction(x-y) || tie;
      };
      function section(n,level) {
        const children=[...n.children].sort(compare);
        const direct=n.direct.filter(p=>visible.has(p) && (n===current || p!==n.own));
        const parents=new Map();
        for(const child of children) if(visible.has(child.own)) {
          parents.set(child.own,child);
          direct.push(child.own);
        }
        let result='';
        for(const p of direct.sort((a,b)=>Number(b===n.own)-Number(a===n.own)||byRepo(a,b))) {
          const child=parents.get(p);
          const count=child ? child.items.filter(r=>r!==p && visible.has(r)).length : 0;
          result+=repoRow(p,level,child,count);
          if(count && !groupState().has(child.path))result+=section(child,level+1);
        }
        for(const child of children) {
          if(parents.has(child.own)) continue;
          const count=child.items.filter(p=>visible.has(p)).length;
          if (!count) {
            if(disk && level===0 && !child.items.length && !sync.filtered() && words.every(w=>child.path.toLowerCase().replaceAll('\\','/').includes(w))) {
              result+=`<div class="groupLine ${kind(child)}Line" data-node="${child.id}" style="--level:0">
                <button data-act="choose" class="groupTitle"><span class="twistySpace"></span>${mark(kind(child),17)}<bdi class="ell">${esc(child.name)}</bdi></button>
                ${action('choose','folder-open',t('explorer.open'))}${action('menu','more',t('explorer.actions'))}
              </div>`;
            }
            continue;
          }
          const open=!groupState().has(child.path);
          result+=`<div class="groupLine ${kind(child)}Line" data-node="${child.id}" style="--level:${level}">
            <button data-act="group" aria-expanded="${open}" class="groupTitle">
              ${mark('down',14)}${mark(kind(child),17)}<bdi class="ell">${esc(child.name)}</bdi>
              <small>${count}</small>
            </button>
            ${action('choose','folder-open',t('explorer.open'))}${action('menu','more',t('explorer.actions'))}
          </div>`;
          if(open) result+=section(child,level+1);
        }
        return result;
      }
      const html=order==='feed'?[...visible].sort(byRepo).map(p=>repoRow(p,0)).join(''):section(current,0);
      // Collapsing a group affects presentation only, never the scope of batch actions.
      sync.visible(rows.length===visible.size ? rows : [...visible]);
      const empty=model.busy?'ui.findingProjects':words.length||current.items.length?'ui.noResultsTryPartOf':model.scanned?'catalog.none':'catalog.empty';
      if(list.querySelector('.branchSignal[aria-expanded=true]'))closeMenu?.();
      const draft = list.querySelector('#newFolder');
      const editing = draft?.contains(document.activeElement);
      const keepDraft = draft && list.dataset.folder===current.path;
      list.dataset.folder = current.path;
      list.innerHTML=html ? repoHeader()+html : (disk && markable(current) && !words.length && !current.items.length && !model.busy
        ? `<div class="empty"><div class="nextSteps"><button data-act="mkdir">${mark('folder')}${t('explorer.newFolder')}</button>
          <button data-act="init">${mark('plus')}${t('ui.initGit')}</button>
          <button data-act="clone">${mark('pull')}${t('ui.clone')}</button></div></div>`
        : `<div class="empty">${t(empty)}</div>`);
      if (keepDraft) {
        list.prepend(draft);
        if (editing) draft.elements.name.focus({preventScroll:true});
      }
      connectRows(list);
      if (focused?.dataset?.column) list.querySelector('[data-column="'+focused.dataset.column+'"]')?.focus({preventScroll:true});
      left.scrollTop=leftTop;
      list.scrollTop=listTop;
      if(focusedProject) {
        const index=rows.findIndex(p=>p.path===focusedProject.path);
        const selector=focused.matches('input')?'input':focused.matches('.repoTitle')?'.repoTitle':'[data-act="'+focused.dataset.act+'"]';
        list.querySelector('[data-row="'+index+'"] '+selector)?.focus({preventScroll:true});
      } else if(focusArea && focused.dataset.act) {
        const which=focusNode?'[data-node="'+focusNode.dataset.node+'"] ':'';
        focusArea.querySelector(which+'[data-act="'+focused.dataset.act+'"]')?.focus({preventScroll:true});
      }
    }
    let closeMenu;
    function menu(n,anchor,point,repo) {
      if(!markable(n)) return;
      closeMenu?.();
      const popup=document.createElement('div');
      popup.className='projectMenu';
      popup.popover='auto';
      popup.setAttribute('role','menu');
      popup.setAttribute('aria-label',name(n));
      const exclusions=(repo || n.own) && window.catalogExclusions;
      popup.innerHTML=`
        ${repo?`<button role="menuitem" data-menu="history">${mark('clock')}${t('ui.history')}</button>
        <button role="menuitem" data-menu="changes">${mark('file')}${t('ui.changes')}</button>`:''}
        ${n.id!=null?`<button role="menuitem" data-menu="choose">${mark('folder-open')}${t('explorer.open')}</button>`:''}
        <button role="menuitem" data-menu="audit" aria-haspopup="dialog">${mark('scan')}${t('projectAudit.title')}</button>
        ${disk && !repo?`<button role="menuitem" data-menu="mkdir">${mark('folder')}${t('explorer.newFolder')}</button>
        <button role="menuitem" data-menu="init">${mark('plus')}${t('ui.initGit')}</button>
        <button role="menuitem" data-menu="clone">${mark('pull')}${t('ui.clone')}</button>`:''}
        ${n.id!=null?`<button role="menuitem" data-menu="root">${mark('project')}${isRoot(n)?t('explorer.unmark'):t('explorer.makeRoot')}</button>`:''}
        <button role="menuitem" data-menu="star">${mark('star')}${isStar(n)?t('explorer.unstar'):t('explorer.add')}</button>
        ${exclusions?`<button role="menuitem" data-menu="exclude">${mark(exclusions.hidden(n.path)?'plus':'minus')}${esc(exclusions.action(n.path))}</button>`:''}`;
      const rect=anchor.getBoundingClientRect();
      const host=anchor.closest('[data-node],[data-row]');
      const parent=host.parentElement;
      const selector='[data-node="'+n.id+'"] [data-act="menu"]';
      container.append(popup);
      const close=()=>popup.hidePopover ? popup.hidePopover() : cleanup();
      const clickOutside=e=>{ if(!popup.contains(e.target))close(); };
      closeMenu=close;
      const scrollArea=anchor.closest('.catalogNodes,.catalogRows,.crumb');
      const escapeMenu=e=>{
        if(e.key!=='Escape')return;
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
        anchor.focus({preventScroll:true});
      };
      function cleanup() {
        closeMenu=null;
        anchor.setAttribute('aria-expanded','false');
        scrollArea?.removeEventListener('scroll',close);
        window.removeEventListener('resize',close);
        window.removeEventListener('keydown',escapeMenu,true);
        window.removeEventListener('pointerdown',clickOutside,true);
        queueMicrotask(()=>popup.remove());
      }
      if(popup.showPopover) {
        popup.onbeforetoggle=event=>{ if(event.newState==='closed')cleanup(); };
        popup.showPopover();
      } else {
        // Older WebKitGTK versions do not provide the native popover API.
        popup.style.zIndex='1000';
        window.addEventListener('pointerdown',clickOutside,true);
      }
      anchor.setAttribute('aria-expanded','true');
      scrollArea?.addEventListener('scroll',close);
      window.addEventListener('resize',close);
      window.addEventListener('keydown',escapeMenu,true);
      const gap=6;
      const maxX=innerWidth-popup.offsetWidth-gap;
      const maxY=innerHeight-popup.offsetHeight-gap;
      const right=point?.clientX ?? rect.right+gap;
      const left=(point?.clientX ?? rect.left)-popup.offsetWidth-gap;
      const x=right<=maxX ? right : left;
      const y=point ? (point.clientY<=maxY ? point.clientY : point.clientY-popup.offsetHeight-gap)
        : host.getBoundingClientRect().top;
      popup.style.left=Math.max(gap,Math.min(x,maxX))+'px';
      popup.style.top=Math.max(gap,Math.min(y,maxY))+'px';
      const items=[...popup.children];
      items[0].focus({preventScroll:true});
      popup.onkeydown=e=>{
        e.stopPropagation();
        const i=items.indexOf(e.target);
        const next={ArrowDown:(i+1)%items.length,ArrowUp:(i+items.length-1)%items.length,Home:0,End:items.length-1};
        if(e.key==='Tab'){
          close();
          anchor.focus({preventScroll:true});
        }else if(Object.hasOwn(next,e.key)){
          e.preventDefault();
          items[next[e.key]].focus();
        }
      };
      popup.onclick=e=>{
        const item=e.target.closest('button');
        if(!item)return;
        e.stopPropagation();
        close();
        // A scan can rebuild the tree while the menu is open.
        const act=item.dataset.menu;
        if(act==='audit'){
          anchor.focus({preventScroll:true});
          return window.openProjectAudit(n.path);
        }
        if(act==='exclude')return exclusions.toggle(n.path).catch(failure);
        if(repo){
          const currentRepo=rows.find(p=>key(p.path)===key(repo.path));
          if(!currentRepo)return;
          if(act==='history'||act==='changes')return model.onOpen(currentRepo,act);
          if(act==='star')return toggleRepoStar(currentRepo);
        }
        const target=nodes.find(node=>key(node.path)===key(n.path));
        if(!target)return;
        handle(item.dataset.menu,target);
        if(!document.querySelector("dialog[open]")) (parent.querySelector(selector)||bar.querySelector('.projectToggle')).focus({preventScroll:true});
      };
    }
    function handle(act,n) {
      if(!markable(n) && ['root','star'].includes(act))return;
      switch(act) {
        case 'mkdir': return disk.create(n.path);
        case 'init': return window.startSetup(false,{path:n.path,paths:model.items.map(p=>p.path)});
        case 'clone': return window.openClone(n.path);
        case 'fold':
          if(!n.children.length && disk && !disk.loaded(n.path)) folded.delete(n.path);
          else toggle(folded,n.path);
          if(!folded.has(n.path))disk?.read(n.path);
          draw();break;
        case 'choose': choose(n);break;
        case 'root': toggleRoot(n);break;
        case 'star': toggle(stars,n.path);refreshMarks();break;
        case 'treeFoldAll': {
          const branches=treeBranches();
          const expand=canExpand(branches);
          for(const node of branches) {
            // Keep top-level folders visible when collapsing a deeper tree.
            if(expand || (node===tree && branches.length>1))folded.delete(node.path);
            else folded.add(node.path);
          }
          save();drawLeft();
          if(expand)left.querySelector('.chosen')?.scrollIntoView({block:'nearest'});
          break;
        }
        case 'group': toggle(groupState(),n.path);draw();break;
        case 'foldAll': {
          const sub=groups();
          if(sub.some(c=>groupState().has(c.path))) sub.forEach(c=>groupState().delete(c.path));
          else sub.forEach(c=>groupState().add(c.path));
          save();draw();break;
        }
        case 'folders': mode='folders';save();drawLeft();break;
      }
    }
    function toggleRepoStar(repo) {
      toggle(stars,repo.path);
      if(stars.has(repo.path)) rebuild();
      refreshMarks();
    }
    let dismissTrigger;
    container.onpointerdown=e=>{
      if(e.button===0 && e.isPrimary!==false && e.target.closest('[data-row]')) {
        clearTimeout(releaseTimer);
        pressed=e.pointerId;
      }
      dismissTrigger=e.target.closest('[data-act=menu][aria-expanded=true]');
    };
    container.oncontextmenu=e=>{
      const row=e.target.closest('[data-row]');
      if(row){
        e.preventDefault();
        const repo=rows[row.dataset.row];
        const node=nodes.find(n=>n.own===repo);
        menu(node||repo,row.querySelector('.repoTitle'),e.clientX||e.clientY?e:null,repo);
        return;
      }
      const target=e.target.closest('[data-node]');
      if(target){
        e.preventDefault();
        const anchor=target.querySelector('[data-act=menu]') || target;
        menu(nodes[target.dataset.node],anchor,e.clientX||e.clientY?e:null);
      }
    };
    container.onclick=e=>{
      const column=e.target.closest('[data-column]')?.dataset?.column;
      if(column) {
        const next=column==='recent' && order==='feed' ? 'feed' : column;
        if(next===order) {
          desc=!desc;
          rememberSort();
        } else {
          sort.value=next;
          sort.dispatchEvent(new Event('change',{bubbles:true}));
        }
        return;
      }
      const tab=e.target.closest('[data-tab]');
      if(tab){
        mode=tab.dataset.tab;save();
        if (mode==='folders' && current.leaf) return choose(current.parent);
        drawLeft();left.scrollTop=0;
        if(mode!=='folders'){
          const choices=nodes.filter(mode==='stars'?isStar:isRoot).sort(compare);
          if(choices.length&&!choices.includes(current)) choose(choices[0]);
        }
        return;
      }
      const b=e.target.closest('[data-act]');
      const line=e.target.closest('[data-row]');
      if(line){
        const repo=rows[line.dataset.row];
        if(b?.dataset.act==='group')return handle('group',nodes[b.dataset.group]);
        if(b?.dataset.act==='activity'){
          branchPopup(b);
          container.querySelector('.branchPopup')?.focus({preventScroll:true});
          return;
        }
        if(b?.dataset.act==='repoStar')return toggleRepoStar(repo);
        if(!e.target.closest('label,input')) model.onOpen(repo,b?.dataset.act||'history',!b || b.matches?.('.repoTitle'));
        return;
      }
      if(!b){
        const node=e.target.closest('.treeLine,.groupLine');
        if(node)handle(node.matches('.treeLine')?'choose':'group',nodes[node.dataset.node]);
        return;
      }
      const target=b.closest('[data-node]');
      const node=target?nodes[target.dataset.node]:current;
      if(b.dataset.act==='menu'){
        if(!e.detail || dismissTrigger!==b)menu(node,b);
        dismissTrigger=null;
      }
      else handle(b.dataset.act,node);
    };
    list.onchange=e=>{
      const line=e.target.closest('[data-row]');
      if(line)sync.toggle(rows[line.dataset.row],e.target.checked);
    };
    query.oninput=()=>{
      model.onQuery(query.value);
      searchClosed.clear();
      draw();
      list.scrollTop=0;
    };
    query.onkeydown=e=>{
      if(e.key==='Enter'||e.key==='ArrowDown'){
        e.preventDefault();
        const first=list.querySelector('.repoTitle');
        if(e.key==='Enter')first?.click();else first?.focus();
      }
    };
    function rememberSort() {
      prefs.catalogColumn=order;
      prefs.catalogDirection=desc!==descending(order)?order:'';
      save();
      draw();
      list.scrollTop=left.scrollTop=0;
    }
    sort.onchange=()=>{order=sort.value;desc=descending(order);rememberSort();};
    container.onkeydown=e=>{
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      const group=['.treeName','.repoTitle','.repoLine input'].find(sel=>e.target.matches(sel));
      if(!group)return;
      const options=[...container.querySelectorAll(group)];
      e.preventDefault();
      options[options.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)]?.focus();
    };
    function update(data) {
      const completed=model.busy && data.busy===false && !data.cancelled;
      const restored=(data.restored || !model.items.length) && data.items?.length && !data.busy;
      Object.assign(model,data);
      rebuild();
      draw();
      if(completed || restored)sync.auto();
    }
    draw();
    if(model.items.length && !model.busy) sync.auto();
    window.setupSyncButtons?.(container);
    if(model.leftScroll!=null) left.scrollTop=model.leftScroll;
    else left.querySelector('.chosen')?.scrollIntoView({block:'nearest'});
    disk?.restore(model.selected);
    const version=settingsVersion;
    const profile=firstProfile || (window.__TAURI__ && writes.then(()=>window.invoke('explorer_load')));
    firstProfile=null;
    if(profile) profile.then(settings=>{
      if(!settings || !container.isConnected || version!==settingsVersion) return;
      const encoded=JSON.stringify(settings);
      if(JSON.stringify(saved)===encoded) return;
      prefs.projectExplorer=encoded;
      load(settings);
      rebuild();
      draw();
    }).catch(()=>{});
    async function reloadRoots() {
      const expected=settingsVersion;
      const profile=await writes.then(()=>window.invoke('explorer_load')).catch(()=>null);
      if(container.isConnected)disk?.read(current.path,true);
      if(!container.isConnected || expected!==settingsVersion || !Array.isArray(profile?.roots))return;
      if(JSON.stringify(profile.roots)===JSON.stringify(roots.paths()))return;
      roots=pathIndex(profile.roots);
      prefs.projectExplorer=JSON.stringify({...profile,stars:stars.paths(),folded:folded.paths(),closed:closed.paths(),order:sharedOrder(),mode});
      closeMenu?.();
      rebuild();
      refreshMarks();
    }
    if(window.__TAURI__)window.addEventListener?.('focus',reloadRoots);
    return {
      selectedPath:()=>markable(current)?current.path:model.root,
      update,
      stop() {
        clearTimeout(releaseTimer);
        for(const type of ends) window.removeEventListener?.(type,release);
        window.removeEventListener?.('focus',reloadRoots);
        closeMenu?.();
        model.onScroll?.(left.scrollTop);
        sync.stop();
      },
    };
  };
})();
