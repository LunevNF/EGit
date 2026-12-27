'use strict';

const explorerModes = {folders:'term.allFolders',roots:'term.projectRoots',stars:'term.favorites'};
const explorerSorts = {name:'term.byName',recent:'term.byRecent',feed:'term.recentFeed'};
const termExplorer = {roots:[], stars:[], folded:[], closed:[], mode:'folders', order:'name'};
const projectMarks = new Map();
let explorerWrite = Promise.resolve();

async function loadTerminalExplorer() {
  let saved = await invoke('explorer_load').catch(() => null);
  if (!saved) {
    try { saved = JSON.parse(prefs.projectExplorer || '{}'); } catch { saved = {}; }
  }
  for (const key of ['roots','stars','folded','closed']) {
    if (Array.isArray(saved?.[key])) termExplorer[key] = saved[key].filter(path => typeof path === 'string');
  }
  if (Object.hasOwn(explorerModes,saved?.mode)) termExplorer.mode = saved.mode;
  if (Object.hasOwn(explorerSorts,saved?.order)) termExplorer.order = saved.order;
  for (const path of termExplorer.closed) closedProjects.add('/' + projectKey(path));
}

function saveTerminalExplorer() {
  prefs.projectExplorer = JSON.stringify(termExplorer);
  const settings = JSON.parse(prefs.projectExplorer);
  explorerWrite = explorerWrite.then(() => invoke('explorer_save',{settings})).catch(e => message(String(e)));
  return explorerWrite;
}

function termMark(kind,path,active) {
  const key = projectKey(path);
  const values = termExplorer[kind].filter(item => projectKey(item) !== key);
  if (active ?? values.length === termExplorer[kind].length) values.push(path);
  termExplorer[kind] = values;
}

function inExplorer(path) {
  if (termExplorer.mode === 'folders') return true;
  const selected = projectMarks.get(termExplorer.mode);
  let current = projectKey(path);
  while (true) {
    if (selected.has(current)) return true;
    const slash = current.lastIndexOf('/');
    if (slash < 0) return false;
    current = current.slice(0,slash);
  }
}

function explorerButton(actionId,iconName,label,checked) {
  const title = esc(t(label));
  return '<button type="button" class="explorerButton" data-action="' + actionId +
    '" title="' + title + '" aria-label="' + title + '"' +
    (checked == null ? '' : ' aria-pressed="' + checked + '"') + '>' + icon(iconName,14) + '</button>';
}
function termFolderMark(path,index) {
  if (path == null) return icon('folder',15);
  const marked = projectMarks.get('roots').has(projectKey(path));
  return explorerButton('rootMark-' + index,marked ? 'project' : 'folder',marked ? 'term.dropRoot' : 'term.addRoot',marked);
}
function termProjectMarks(path,index,folder) {
  if (path == null) return '';
  const star = projectMarks.get('stars').has(projectKey(path));
  return explorerButton((folder ? 'starMark-' : 'starRepo-') + index,'star',star ? 'term.dropStar' : 'term.addStar',star);
}
function explorerTools() {
  const tools = $('#projectTools');
  const select = (kind,items) => '<select aria-label="' + esc(t(kind === 'mode' ? 'term.explorer' : 'explorer.sort')) +
    '" data-explorer="' + kind + '">' + Object.entries(items).map(([key,label]) =>
      '<option value="' + key + '"' + (key === termExplorer[kind] ? ' selected' : '') + '>' +
      esc(t(label)) + '</option>').join('') + '</select>';
  const closed = projectQuery ? closedMatches : closedProjects;
  const expand = explorerFolders.some(path=>closed.has(projectGroupKey({path})));
  const content = select('mode',explorerModes) + select('order',explorerSorts) +
    (window.catalogExclusions?.button() || '') +
    (expand ? explorerButton('expand','unfold','term.unfoldAll') : explorerButton('collapse','fold','term.foldAll'));
  if (tools.dataset.content === content) return;
  tools.dataset.content = content;
  tools.innerHTML = content;
  tools.onchange = event => {
    const {dataset,value} = event.target;
    if (dataset.explorer === 'mode' || dataset.explorer === 'order') trigger(dataset.explorer + '-' + value);
  };
}

async function explorerAction(op,id) {
  const group = projectGroups[Number(id)];
  const item = repos[Number(id)];
  if (op === 'branches') {
    if (!item) return;
    panel = 1;
    await load(item.path);
    if (repo.path === item.path) return operations('operations');
    return;
  }
  if (op === 'mode' && Object.hasOwn(explorerModes,id)) {
    termExplorer.mode = id;
    projectScope = '';
    prefs.projectFolder = root;
  } else if (op === 'order' && Object.hasOwn(explorerSorts,id)) {
    termExplorer.order = id;
  } else if (op === 'collapse' || op === 'expand') {
    const closed = projectQuery ? closedMatches : closedProjects;
    const close = op === 'collapse';
    for (const path of explorerFolders) {
      const key = projectGroupKey({path});
      if (close) closed.add(key);
      else closed.delete(key);
    }
    if (!projectQuery) {
      const affected = new Set(explorerFolders.filter(path => path !== null).map(projectKey));
      termExplorer.closed = termExplorer.closed.filter(path => !affected.has(projectKey(path)));
      if (close) termExplorer.closed.push(...explorerFolders.filter(path => path !== null));
    }
  } else {
    const path = op === 'starRepo' ? item?.path : group?.path;
    if (path == null) return;
    termMark(op === 'rootMark' ? 'roots' : 'stars',path);
  }
  mark(1);
  renderTree();
  if (op === 'mode' || op === 'order') $('#projectTools [data-explorer="' + op + '"]')?.focus();
  else if (op === 'collapse' || op === 'expand') $('#projectTools .explorerButton')?.focus({preventScroll:true});
  else if (op === 'starRepo') focusProjectRow('repo-' + id);
  else if (group) focusProjectRow('group-' + id);
  return saveTerminalExplorer();
}

let explorerFolders = [];
function projectLines(lines) {
  return lines.length ? '<i class="treeLines" aria-hidden="true">' +
    lines.slice(-8).map((last,i) => '<i class="' + (last ? 'last' : 'through') +
      (i === Math.min(7,lines.length - 1) ? ' bend' : '') + '"></i>').join('') + '</i>' : '';
}
function projectDate(item) {
  if (!item.activity || termExplorer.order === 'name') return '';
  const date = new Date(item.activity * 1000);
  const lang = document.documentElement.lang || 'en';
  return '<small title="' + esc(date.toLocaleString(lang)) + '">' +
    esc(date.toLocaleDateString(lang,{day:'2-digit',month:'2-digit'})) + '</small>';
}

// Windows Explorer can edit project roots while this console is in the background.
window.addEventListener?.('focus',async () => {
  const write=explorerWrite;
  const settings=await write.then(()=>invoke('explorer_load')).catch(()=>null);
  if(write!==explorerWrite || !Array.isArray(settings?.roots))return;
  if(JSON.stringify(termExplorer.roots)===JSON.stringify(settings.roots))return;
  termExplorer.roots=settings.roots;
  renderTree();
});

function terminalFolderMenu(index) {
  const path=projectGroups[index]?.path;
  const anchor=$('#tree [data-action="folderMenu-'+index+'"]');
  if(!path || !anchor || !termDisk)return;
  terminalProjectMenu(anchor,[
    ['scan',t('projectAudit.title'),()=>window.openProjectAudit(path)],
    ['folder',t('explorer.newFolder'),()=>termDisk.create(path)],
    ['plus',t('ui.initGit'),()=>createRepository(path)],
    ['pull',t('ui.clone'),()=>window.openClone(path)]
  ]);
}

function terminalRepoMenu(row,event) {
  const project=repos[row.dataset.repo];
  if(!project)return;
  const path=project.path;
  const byPath=(r)=>r.path && projectKey(r.path)===projectKey(path);
  const command=(name,items)=>()=>{
    const index=items().findIndex(byPath);
    if(index>=0)trigger(name+'-'+index);
  };
  const choices=[
    ['repository',t('ui.open'),command('repo',()=>repos)],
    ['scan',t('projectAudit.title'),()=>window.openProjectAudit(path)],
    ['branch',t('ops.localBranches'),command('branches',()=>repos)],
    ['star',t(projectMarks.get('stars').has(projectKey(path))?'term.dropStar':'term.addStar'),command('starRepo',()=>repos)]
  ];
  const group=projectGroups.find(byPath);
  if(group){
    choices.push(
      ['folder-open',t(projectScope===projectGroupKey(group)?'term.allGroups':'term.onlyGroup'),command('scope',()=>projectGroups)],
      ['graph',t('term.groupReport'),command('report',()=>projectGroups)],
      ['project',t(projectMarks.get('roots').has(projectKey(path))?'term.dropRoot':'term.addRoot'),command('rootMark',()=>projectGroups)]
    );
  }
  const exclusions=window.catalogExclusions;
  if(exclusions)choices.push([exclusions.hidden(path)?'plus':'minus',exclusions.action(path),()=>exclusions.toggle(path).catch(failure)]);
  terminalProjectMenu(row.querySelector('.row'),choices,event);
}

function terminalProjectMenu(anchor,choices,event) {
  const menu=document.createElement('div');
  menu.className='terminalFolderMenu';
  menu.popover='auto';
  menu.setAttribute('role','menu');
  const close=()=>{menu.remove(); anchor.focus({preventScroll:true});};
  for(const [glyph,label,act] of choices) {
    const b=document.createElement('button');
    b.type='button';
    b.setAttribute('role','menuitem');
    if(glyph==='scan'){
      b.dataset.projectAudit='';
      b.setAttribute('aria-haspopup','dialog');
    }
    b.innerHTML=icon(glyph,15)+esc(label);
    b.onclick=e=>{e.stopPropagation();close();act();};
    menu.append(b);
  }
  menu.onkeydown=e=>{
    e.stopPropagation();
    const i=[...menu.children].indexOf(e.target);
    if(e.key==='Escape'||e.key==='Tab')close();
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      menu.children[(i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length].focus();
    }
  };
  document.body.append(menu);
  menu.showPopover?.();
  menu.onbeforetoggle=e=>{if(e.newState==='closed')menu.remove();};
  if(!menu.showPopover)menu.onfocusout=e=>{if(!menu.contains(e.relatedTarget))menu.remove();};
  const rect=anchor.getBoundingClientRect();
  menu.style.left=Math.max(4,Math.min(event?.clientX || rect.right+4,innerWidth-menu.offsetWidth-4))+'px';
  menu.style.top=Math.max(4,Math.min(event?.clientY || rect.top,innerHeight-menu.offsetHeight-4))+'px';
  menu.firstChild.focus();
}
