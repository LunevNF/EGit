'use strict';

// Isolated interaction study. Every path and activity time here is fictional.
(() => {
  catalogMessages['batch.untracked']='Не связан';
  const base = '~/Demo';
  const home = base+'/Northstar';
  demoSync.set(home+'/dashboard',{ahead:0,behind:4});
  demoSync.set(home+'/gateway',{ahead:3,behind:1});
  demoSync.set(home+'/mobile/android',{ahead:2,behind:0});
  const storeKey='egit.demo.projectExplorer.v1';
  let saved;
  try { saved=JSON.parse(localStorage.getItem(storeKey)); } catch {}
  const roots=new Set(saved?.roots ?? [home,home+'/reports',base+'/Cinema',base+'/Studio']);
  const stars=new Set(saved?.stars ?? [home,base+'/Cinema']);
  const folded=new Set(saved?.folded ?? [base+'/Atlas',base+'/Cinema',base+'/Sandbox',base+'/Studio']);
  const closed=new Set(saved?.closed ?? []);
  let order=saved?.order || 'name', mode='folders';
  const persist=()=>{
    try {
      localStorage.setItem(storeKey,JSON.stringify({roots:[...roots],stars:[...stars],folded:[...folded],closed:[...closed],order}));
    } catch { /* In a private session, retain the current choices in memory. */ }
  };
  const time = minutes => minutes<60 ? minutes+' мин' : minutes<1440 ? Math.floor(minutes/60)+' ч' : Math.floor(minutes/1440)+' дн';
  const times = new Map(projects.map((p,i)=>[p.path,p.minutes || (i*83+21)%979+9]));
  const recent = node => Math.min(...node.items.map(p=>times.get(p.path) ?? 0));
  const names = new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
  const compare = (a,b) => (order==='name' ? 0 : recent(a)-recent(b)) || names.compare(a.name,b.name);
  const mark = (name,size=16) => icon(name,size);
  const toggle = (set,path) => {if(!set.delete(path)) set.add(path);persist();};
  const action = (id,name,text,active=false) =>
    `<button data-act="${id}" ${id==='menu'?'aria-haspopup="menu" aria-expanded="false"':''} data-tip="${text}" aria-label="${text}" class="mini ${active?'marked':''}">${mark(name)}</button>`;
  const previousToolbar = window.catalogToolbar;
  window.catalogToolbar = (root,actions) => {
    const tpl=document.createElement('template');
    tpl.innerHTML=previousToolbar(root,actions);
    const tools=tpl.content;
    tools.querySelector('.catalogActions').insertAdjacentHTML('afterbegin',`
      <label class="arrange" data-tip="По дате последней локальной правки или коммита. Для папки учитывается самый свежий репозиторий.">
      ${mark('arrange')}<select id="sortProjects" aria-label="Сортировка проектов и репозиториев">
      <option value="name">По имени</option><option value="recent">Сначала свежие</option>
      <option value="feed">Лента изменений</option></select></label>`);
    return tpl.innerHTML;
  };

  window.mountCatalog=(container,model)=>{
    const tree=window.projectTree(model.root,model.items);
    const nodes=[];
    function register(n) {
      n.id=nodes.push(n)-1;
      n.children.forEach(register);
      n.direct=n.items.filter(p=>!n.children.some(c=>c.items.includes(p)));
      n.own=n.direct.find(p=>window.projectKey(p.path)===window.projectKey(n.path));
    }
    register(tree);
    const byPath=new Map(nodes.map(n=>[n.path,n]));
    let current=byPath.get(model.selected) || tree, rows=[];
    if(!['folders','roots','stars'].includes(mode)) mode='folders';
    const query=$('#query'), sort=$('#sortProjects');
    query.value=model.query;
    sort.value=order;
    container.classList.add('catalogView','explorer');
    container.innerHTML=`
      <aside class="catalogFolders">
        <div class="explorerTabs" aria-label="Показать папки">
          <button data-tab="folders">${mark('folder')}Папки</button>
          <button data-tab="roots">${mark('project')}Проекты</button>
          <button data-tab="stars">${mark('star')}Избранное</button>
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
    const sync=window.catalogSync(container,model,draw);
    const isRoot=n=>roots.has(n.path),isStar=n=>stars.has(n.path);
    const kind=n=>isRoot(n)?'project':n===tree?'layers':'folder';
    const name=n=>n===tree?(n.path.split('/').pop() || 'Все папки'):n.name;
    function refreshMarks() {
      if(mode!=='folders' && !(mode==='stars'?isStar:isRoot)(current)){
        const next=nodes.filter(mode==='stars'?isStar:isRoot).sort(compare)[0];
        if(next)return choose(next);
        mode='folders';
      }
      draw();
    }
    const toggleRoot=n=>{
      toggle(roots,n.path);
      toast(isRoot(n)?'Корень проекта назначен: '+name(n):'Отметка проекта снята. Файлы на диске сохранены.');
      refreshMarks();
    };
    function choose(n) {
      if((mode==='stars'&&!isStar(n)) || (mode==='roots'&&!isRoot(n)))mode='folders';
      for(const parent of nodes)if(n.path.startsWith(parent.path+'/'))folded.delete(parent.path);
      sync.stop();
      current=n;
      model.onSelect(n.path);
      list.scrollTop=0;
      draw();
      sync.select();
    }
    function leftRow(n,depth,flat=false) {
      const open=!folded.has(n.path), arrow=n.children.length&&!flat;
      const path=flat?n.path.slice(0,n.path.lastIndexOf('/')):'';
      return `<div data-node="${n.id}" style="--level:${depth}" class="treeLine ${current===n?'chosen':''} ${kind(n)}Line">
        ${arrow?`<button class="twisty" data-act="fold" aria-expanded="${open}" aria-label="${open?'Свернуть':'Развернуть'} ${esc(name(n))}">${mark('down',14)}</button>`:'<span></span>'}
        <button data-act="choose" class="treeName" aria-pressed="${current===n}" data-tip="${esc(n.path)}">
          ${mark(kind(n),17)}<span class="ell">${esc(n===tree&&!flat?'Все папки':name(n))}${path?`<small class="ell">${esc(path)}</small>`:''}</span>
          <small>${order==='name'?n.items.length:time(recent(n))}</small></button>
        ${action('star','star',isStar(n)?'Убрать из избранного':'В избранное',isStar(n))}
        ${action('menu','more','Действия с папкой')}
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
    const groups=()=>nodes.filter(n=>n.path.startsWith(current.path+'/')&&!n.leaf&&n.items.length);
    const groupState=()=>query.value.trim()?searchClosed:closed;
    const treeBranches=()=>nodes.filter(n=>n.children.length);
    const canExpand=branches=>branches.some(n=>folded.has(n.path));
    function drawLeft() {
      const tools=container.querySelector('.treeTools');
      tools.hidden=mode!=='folders';
      const button=tools.querySelector('[data-act=treeFoldAll]');
      const branches=treeBranches();
      const expand=canExpand(branches);
      const label=expand?'Развернуть всё':'Свернуть всё';
      button.disabled=!branches.length;
      button.setAttribute('aria-label',label);
      button.setAttribute('data-tip',label);
      button.innerHTML=mark(expand?'unfold':'fold');
      container.querySelectorAll('[data-tab]').forEach(b=>{
        b.setAttribute('aria-pressed',String(b.dataset.tab===mode));
        b.setAttribute('aria-label',b.textContent.trim());
      });
      const filtered=nodes.filter(mode==='stars'?isStar:isRoot).sort(compare);
      left.innerHTML=mode==='folders'?leftRow(tree,0):filtered.map(n=>leftRow(n,0,true)).join('') ||
        `<div class="empty">${mode==='stars'?'Добавьте папку в избранное звёздочкой.':'Выберите папку и нажмите «Сделать проектом».'}<button data-act="folders">К папкам</button></div>`;
      connectRows(left);
    }
    function drawBar() {
      const chain=nodes.filter(n=>current===n||current.path.startsWith(n.path+'/'));
      const crumb=chain.map(n=>`<button data-node="${n.id}" data-act="choose" data-tip="${esc(n.path)}">${esc(name(n))}</button>`).join(mark('right',12));
      const root=isRoot(current);
      const hasClosed=nodes.some(n=>n.path.startsWith(current.path+'/')&&groupState().has(n.path));
      bar.innerHTML=`<div class="crumb">${mark(kind(current))}${crumb}</div>
        <button data-act="root" class="projectToggle" aria-pressed="${root}" data-tip="${root?'Снять отметку корня проекта':'Назначить эту папку корнем проекта'}">
        ${mark(root?'check':'project')}${root?'Корень проекта':'Сделать проектом'}</button>
        ${action('star','star',isStar(current)?'Убрать из избранного':'В избранное',isStar(current))}
        ${action('foldAll',hasClosed?'unfold':'fold',hasClosed?'Развернуть группы':'Свернуть группы')}`;
      bar.querySelector('[data-act=foldAll]').disabled=order==='feed'||!groups().length;
    }

    function repoRow(p,level,group,count) {
      const i=rows.push(p)-1;
      const parent=p.path.slice(0,p.path.lastIndexOf('/'));
      const age=times.get(p.path) ?? 0;
      const converted=new Date(Date.now()-age*60000).toLocaleString('ru');
      const open=group && !groupState().has(group.path);
      const tip=count ? esc((open?'Свернуть ':'Развернуть ')+p.name+' ('+count+')') : '';
      return `<div class="repoLine ${order==='feed'?'inFeed':''}" data-row="${i}" style="--level:${level}">
        <div class="repoSelect">
          ${count?`<button class="twisty" data-act="group" data-group="${group.id}" aria-expanded="${open}" aria-label="${tip}" data-tip="${tip}">${mark('down',14)}</button>`:''}
          <label><input type="checkbox" aria-label="Выбрать ${esc(p.path)}" ${sync.checked(p)?'checked':''}></label>
        </div>
        <button data-act="history" class="repoTitle" data-tip="${esc(p.path)}">
          ${mark(window.repoGlyph(p.provider),16)}<span class="ell">${esc(p.name)}${order==='feed'?`<small class="ell">${esc(parent)}</small>`:''}</span>
          <span class="catalogBranch" data-tip="${esc(sync.branch(p))}">${mark('branch',14)}<bdi class="ell">${esc(sync.branch(p))}</bdi></span>
        </button>
        ${sync.row(p)}
        <time data-tip="Последнее изменение: ${converted}">${time(age)}</time>
        ${action('history','clock','История')}${action('changes','file','Изменения')}
      </div>`;
    }
    function draw() {
      const words=query.value.trim().toLowerCase().replaceAll('\\','/').split(/\s+/).filter(Boolean);
      const matches=current.items.filter(p=>words.every(w=>(p.path+' '+sync.branch(p)).toLowerCase().includes(w)));
      sync.paint(current,matches);
      const visible=new Set(matches.filter(sync.match));
      drawLeft();drawBar();
      rows=[];
      const byRepo=(a,b)=> (order==='name'?0:(times.get(a.path)??0)-(times.get(b.path)??0)) || names.compare(a.name,b.name);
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
          if (!count) continue;
          const open=!groupState().has(child.path);
          result+=`<div class="groupLine ${kind(child)}Line" data-node="${child.id}" style="--level:${level}">
            <button data-act="group" aria-expanded="${open}" class="groupTitle">
              ${mark('down',14)}${mark(kind(child),17)}<bdi class="ell">${esc(child.name)}</bdi>
              <small>${count}</small>
            </button>
            ${action('choose','folder-open','Открыть папку')}${action('menu','more','Действия с папкой')}
          </div>`;
          if(open) result+=section(child,level+1);
        }
        return result;
      }
      const html=order==='feed'?[...visible].sort(byRepo).map(p=>repoRow(p,0)).join(''):section(current,0);
      sync.visible(rows.length===visible.size ? rows : [...visible]);
      list.innerHTML=html || '<div class="empty">Нет подходящих репозиториев</div>';
      connectRows(list);
      for(const svg of container.querySelectorAll(':is(.ahead,.behind)>svg:not(.lucide)')){
        svg.outerHTML=mark(svg.parentElement.matches('.ahead')?'ahead':'behind',14);
      }
    }
    function menu(n,anchor,point) {
      const popup=document.createElement('div');
      popup.className='projectMenu';
      popup.popover='auto';
      popup.setAttribute('role','menu');
      popup.setAttribute('aria-label',name(n));
      popup.innerHTML=`
        <button role="menuitem" data-menu="choose">${mark('folder-open')}Открыть папку</button>
        <button role="menuitem" data-menu="root">${mark('project')}${isRoot(n)?'Снять отметку корня проекта':'Сделать корнем проекта'}</button>
        <button role="menuitem" data-menu="star">${mark('star')}${isStar(n)?'Убрать из избранного':'Добавить в избранное'}</button>`;
      const rect=anchor.getBoundingClientRect();
      const host=anchor.closest('[data-node]');
      const parent=host.parentElement;
      const selector='[data-node="'+n.id+'"] [data-act="menu"]';
      container.append(popup);
      const close=()=>popup.hidePopover();
      const scrollArea=anchor.closest('.catalogNodes,.catalogRows,.crumb');
      const escapeMenu=e=>{
        if(e.key!=='Escape')return;
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
        anchor.focus({preventScroll:true});
      };
      popup.onbeforetoggle=event=>{
        if(event.newState==='open')return;
        anchor.setAttribute('aria-expanded','false');
        scrollArea?.removeEventListener('scroll',close);
        window.removeEventListener('resize',close);
        window.removeEventListener('keydown',escapeMenu,true);
        queueMicrotask(()=>popup.remove());
      };
      popup.showPopover();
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
        handle(item.dataset.menu,n);
        (parent.querySelector(selector)||bar.querySelector('.projectToggle')).focus({preventScroll:true});
      };
    }
    function handle(act,n) {
      switch(act) {
        case 'fold': toggle(folded,n.path);drawLeft();break;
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
          persist();drawLeft();
          if(expand)left.querySelector('.chosen')?.scrollIntoView({block:'nearest'});
          break;
        }
        case 'group': toggle(groupState(),n.path);draw();break;
        case 'foldAll': {
          const sub=groups();
          if(sub.some(c=>groupState().has(c.path))) sub.forEach(c=>groupState().delete(c.path));
          else sub.forEach(c=>groupState().add(c.path));
          persist();draw();break;
        }
        case 'folders': mode='folders';drawLeft();break;
      }
    }
    let dismissTrigger;
    container.onpointerdown=e=>{
      dismissTrigger=e.target.closest('[data-act=menu][aria-expanded=true]');
    };
    container.oncontextmenu=e=>{
      const target=e.target.closest('[data-node]');
      if(target){
        e.preventDefault();
        const anchor=target.querySelector('[data-act=menu]') || target;
        menu(nodes[target.dataset.node],anchor,e.clientX||e.clientY?e:null);
      }
    };
    container.onclick=e=>{
      const tab=e.target.closest('[data-tab]');
      if(tab){
        mode=tab.dataset.tab;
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
        if(b?.dataset.act==='group')return handle('group',nodes[b.dataset.group]);
        if(!e.target.closest('label,input')) model.onOpen(rows[line.dataset.row],b?.dataset.act||'history');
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
    sort.onchange=()=>{order=sort.value;persist();draw();list.scrollTop=left.scrollTop=0;};
    container.onkeydown=e=>{
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      const group=['.treeName','.repoTitle','.repoLine input'].find(sel=>e.target.matches(sel));
      if(!group)return;
      const options=[...container.querySelectorAll(group)];
      e.preventDefault();
      options[options.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)]?.focus();
    };
    draw();sync.auto();
    return {stop:sync.stop,update:draw};
  };
  if(requestedPath && sampleProjects[initialProject][0]===requestedPath){
    const path=projects[initialProject].path;
    const root=[...roots].filter(r=>path.startsWith(r+'/')).sort((a,b)=>b.length-a.length)[0];
    resetCatalog(path.startsWith(base+'/')?base:'~',root||path.slice(0,path.lastIndexOf('/')));
    return;
  }
  resetCatalog(base,home);
  activate(projects.findIndex(p=>p.path===home+'/api'));
  dispatch('catalog');
})();

(() => {
  const panel=document.createElement('div');
  panel.id='branchPicker';
  panel.popover='auto';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label','Локальные ветки');
  document.body.append(panel);
  let anchor, closeOnClick=false;
  document.addEventListener('pointerdown',e=>{
    closeOnClick=panel.matches(':popover-open') && anchor?.contains(e.target);
  },true);
  panel.ontoggle=()=>anchor?.setAttribute('aria-expanded',String(panel.matches(':popover-open')));
  document.addEventListener('click',e=>{
    const trigger=e.target.closest('[data-do="branches"]');
    if(!trigger)return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if(closeOnClick || (trigger===anchor && panel.matches(':popover-open'))){
      closeOnClick=false;
      panel.hidePopover();
      trigger.focus();
      return;
    }
    if(dialog.open)dialog.close();
    anchor=trigger.isConnected && trigger.getClientRects().length ? trigger : $('#context [data-do=branches]');
    const rect=anchor.getBoundingClientRect();
    const names=refs();
    panel.innerHTML='<input aria-label="Поиск ветки" placeholder="Найти ветку"><div class="branchOptions"></div><button class="branchAdd">'+icon('plus')+'Новая ветка</button>';
    const input=panel.querySelector('input');
    const options=panel.querySelector('.branchOptions');
    function filter(){
      options.innerHTML=names.map((name,i)=>name.toLowerCase().includes(input.value.trim().toLowerCase())?
        '<button data-ref="'+i+'" aria-current="'+(i===0)+'">'+icon('branch')+'<span class="ell">'+esc(name)+'</span>'+(i?'':'<small>Текущая</small>')+'</button>':'').join('')||'<p>Ветка не найдена</p>';
    }
    input.oninput=filter;
    filter();
    panel.showPopover();
    panel.style.left=Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,rect.left))+'px';
    panel.style.top=Math.max(8,Math.min(innerHeight-panel.offsetHeight-8,rect.bottom+6))+'px';
    input.focus();
    panel.onkeydown=ev=>{
      ev.stopPropagation();
      if(ev.key==='Escape'){panel.hidePopover();anchor.focus();return;}
      if(ev.key==='Enter'&&ev.target===input)options.querySelector('button')?.click();
      if(!['ArrowDown','ArrowUp'].includes(ev.key))return;
      ev.preventDefault();
      const items=[input,...panel.querySelectorAll('button')];
      items[(items.indexOf(ev.target)+(ev.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
    };
    panel.onclick=ev=>{
      const button=ev.target.closest('button');
      if(!button)return;
      panel.hidePopover();
      anchor.focus();
      const index=button.dataset.ref;
      if(index!=='0')dispatch(index?'switch:'+index:'new');
    };
  },true);
})();
