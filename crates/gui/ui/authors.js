'use strict';
function authorPath() {
  return typeof repo !== 'undefined' ? repo?.path : typeof state !== 'undefined' && state.path;
}

function authorInfoText(c) {
  const lines=[c.original_email || c.email];
  if(c.original_author && c.original_author!==c.author)
    lines.push(t('authors.original')+' — '+c.original_author);
  if(c.linked_emails?.length) lines.push(t('authors.emails'),...c.linked_emails);
  return lines.filter(Boolean).join('\n');
}

// Git shortlog supplies identities after .mailmap. Merge duplicate spellings of
// the same email, keeping the most frequent spelling for new profiles.
function authorDirectory(book) {
  const people = new Map();
  for (const [name,email,count] of book.authors) {
    if (!email || /[<>\s]/.test(email)) continue;
    const key=email.toLowerCase();
    if (!people.has(key)) people.set(key,{name,email,count:0});
    people.get(key).count+=count;
  }
  for (const profile of book.profiles) {
    const key=profile.email.toLowerCase();
    people.set(key,{...profile,count:people.get(key)?.count||0});
    for (const email of profile.aliases)
      if (!people.has(email.toLowerCase())) people.set(email.toLowerCase(),{name:'',email,count:0});
  }
  return people;
}

async function authorProfiles(path,selected='',global=true) {
  if (!path || document.querySelector('.authorBook[open]')) return;
  const panel=document.createElement('dialog');
  panel.className='authorBook';
  panel.setAttribute('aria-labelledby','authors-title');
  panel.innerHTML=`<header><div><h2 id="authors-title">${t('authors.profiles')}</h2><small dir="auto">${esc(path)}</small></div>
    <button class="symbol" aria-label="${t('ui.close')}" data-tip="${t('ui.close')}">${icon('close')}</button></header>
    <div class="authorScope" role="group" aria-label="${t('authors.profiles')}">
    <button aria-pressed="${global}">${t('authors.all')}</button>
    <button aria-pressed="${!global}">${t('authors.local')}</button></div>
    <section>${t('ui.loading')}</section><footer>${global?t('authors.scope'):t('authors.localScope')}</footer>`;
  const find=s=>panel.querySelector(s);
  const section=find('section');
  panel.onkeydown=e=>e.stopPropagation();
  panel.onclose=()=>panel.remove();
  find('header button').onclick=()=>panel.close();
  document.body.append(panel);
  panel.showModal();
  const switchScope=find('.authorScope [aria-pressed=false]');
  switchScope.onclick=()=>{
    panel.close();
    authorProfiles(path,'',!global);
  };
  let book;
  try { book=await invoke('author_book',{path,global}); }
  catch(e) { section.textContent=String(e); return; }
  if (!panel.open) return;
  const people=authorDirectory(book);
  const owner=new Map();
  for (const profile of book.profiles)
    for (const email of profile.aliases) owner.set(email.toLowerCase(),profile.email.toLowerCase());
  let query='';
  const historyRows=authorPath()!==path?[]:(typeof repo!=='undefined'?repo.log:state.commits)||[];
  const byEmail=new Map(historyRows.filter(c=>c.email).map(c=>[(c.original_email||c.email).toLowerCase(),c]));
  const identity=p=>`${avatar(p.name||p.email,byEmail.get(p.email.toLowerCase()))}<span><bdi>${esc(p.name||p.email)}</bdi>${p.name?`<small dir="ltr">${esc(p.email)}</small>`:''}</span>`;
  function search(value) {
    const input=find('[type=search]');
    input.value=value;
    input.oninput=()=>{
      const q=input.value.toLowerCase().trim();
      let count=0;
      for(const row of find('.people').children) {
        row.hidden=!row.dataset.match.includes(q);
        if (!row.hidden) count++;
      }
      find('.noPeople').hidden=!!count;
    };
    input.oninput();
    authorPhotos(section,path,historyRows);
    input.focus();
  }
  const filter=`<input type="search" placeholder="${t('authors.find')}" aria-label="${t('authors.find')}">
    <div class="people"></div><small class="noPeople" hidden>${t('authors.none')}</small>`;
  function list() {
    switchScope.disabled=false;
    section.innerHTML=`<strong>${t('authors.primary')}</strong>${filter}`;
    const rows=[...people].filter(([key])=>!owner.has(key));
    rows.sort((a,b)=>Number(!!b[1].aliases)-Number(!!a[1].aliases));
    find('.people').innerHTML=rows.map(([key,p])=>`<button data-key="${esc(key)}" data-match="${esc([p.name,key,...(p.aliases||[])].join(' ').toLowerCase())}">
      ${identity(p)}<small>${p.aliases?t('authors.linked')+' '+p.aliases.length:t('authors.commits')+' '+p.count}</small>${icon('right',15)}</button>`).join('');
    find('.people').onclick=e=>{
      const row=e.target.closest('button');
      if (row) {query=find('input').value;edit(row.dataset.key);}
    };
    search(query);
  }
  function edit(key) {
    const person=people.get(key);
    const chosen=new Set((person.aliases||[]).map(e=>e.toLowerCase()));
    section.innerHTML=`<div class="primaryAuthor"><button class="symbol" aria-label="${t('authors.back')}" data-tip="${t('authors.back')}">${icon('back')}</button>${identity(person)}</div>
      <strong>${t('authors.select')}</strong>${filter}
      <div class="extraAuthor"><input placeholder="${t('authors.extra')}" aria-label="${t('authors.extra')}" dir="ltr" spellcheck="false">${dialogAction('add',t('authors.add'),'plus')}</div>
      <div class="profileActions"><span role="alert"></span><small></small>${dialogAction('apply',t('ui.save'),'',true)}</div>`;
    find('.primaryAuthor button').onclick=list;
    const save=find('[data-op=apply]'),error=find('[role=alert]'), extra=find('.extraAuthor input');
    const before=new Set(chosen);
    const added=new Map();
    function status(){
      find('.profileActions small').textContent=t('authors.linked')+' '+chosen.size;
      save.textContent=chosen.size || !before.size ? t('ui.save') : t('authors.unlink');
      const changed=chosen.size!==before.size || [...chosen].some(k=>!before.has(k));
      switchScope.disabled=!!extra.value.trim() || changed;
      save.disabled=!!extra.value.trim() || !changed;
      find('[data-op=add]').disabled=!extra.value.trim();
    }
    function render(){
      const options=[...people,...added].filter(([k,p])=>k!==key && !p.aliases && (!owner.has(k)||owner.get(k)===key));
      options.sort(([a],[b])=>Number(chosen.has(b))-Number(chosen.has(a)));
      find('.people').innerHTML=options.map(([k,p])=>`<label data-match="${esc(p.name.toLowerCase()+' '+k)}"><input type="checkbox" value="${esc(k)}" ${chosen.has(k)?'checked':''}>${identity(p)}<small>${p.count?t('authors.commits')+' '+p.count:''}</small></label>`).join('');
      search('');
      status();
    }
    find('.people').onchange=e=>{
      if(e.target.checked) chosen.add(e.target.value);
      else chosen.delete(e.target.value);
      status();
    };
    extra.oninput=()=>{error.textContent='';status();};
    extra.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find('[data-op=add]').click();}};
    find('[data-op=add]').onclick=()=>{
      const email=extra.value.trim(), k=email.toLowerCase();
      if(!/^[^\s<>@]+@[^\s<>@]+$/.test(email)||k===key||chosen.has(k)||people.get(k)?.aliases||owner.has(k)&&owner.get(k)!==key){
        error.textContent=t('authors.invalid');extra.focus();return;
      }
      if(!people.has(k)) added.set(k,{email,name:'',count:0});
      chosen.add(k);
      extra.value='';
      render();
    };
    save.onclick=async()=>{
      const profiles=book.profiles.filter(p=>p.email.toLowerCase()!==key);
      if(chosen.size) profiles.push({name:person.name||person.email,email:person.email,aliases:[...chosen].map(k=>(people.get(k)||added.get(k)).email)});
      panel.inert=true;
      try {
        await invoke('save_authors',{path,global,version:book.version,profiles});
      } catch(e) {
        panel.inert=false;
        error.textContent=String(e)==='authors_changed'?t('authors.changed'):String(e)==='invalid_profile'?t('authors.invalid'):String(e);
        return;
      }
      panel.close();
      if (authorPath()!==path) return;
      try {
        if(typeof repo!=='undefined') await load(path);
        else {
          state.commits=null;
          if(document.querySelector('.timeline #rows')) await loadHistory(++revision);
        }
      } catch(e){failure(e);}
    };
    render();
  }
  const key=selected.toLowerCase();
  if(people.has(key)) edit(owner.get(key)||key);
  else list();
}
