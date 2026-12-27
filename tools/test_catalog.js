'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('./test_clone');

const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replaceAll('\r\n', '\n');
const ui = file => read('crates/gui/ui/' + file);
for (const file of ['catalog-view.js', 'catalog-sync.js', 'catalog.css', 'workspace.css', 'project-tree.js','git-errors.js']) {
  assert.equal(read('prototype/' + file), ui(file), file);
}
const ctx = vm.createContext({window:{}, prefs:{}, state:{}, projects:[]});
vm.runInContext(ui('project-tree.js'), ctx);
vm.runInContext(ui('discovery.js'), ctx);
vm.runInContext(ui('catalog.js'), ctx);
// Render the live toolbar both on startup and while a repository is open.
// The scanner and normal repository actions must survive removal of file import.
async function testExclusions() {
  const values = {names:['obj'],hidden:['D:/app/hidden'],show:false};
  const sandbox = vm.createContext({window:{},document:{addEventListener(){}},
    invoke:async (cmd,args) => {
      if(cmd==='exclusions_load') return values;
      assert.equal(cmd,'exclusions_save');
      Object.assign(values,args.settings);
    }});
  for (const name of ['project-tree.js','exclusions.js']) vm.runInContext(ui(name),sandbox);
  const {catalogExclusions:rules, projectTree:tree} = sandbox.window;
  await rules.init(()=>{});
  const rows = ['hidden','OBJ/test','api','api/obj/stub','api/lib'].map(path=>({path:'D:/app/'+path}));
  const current = () => tree('D:/app',rows,rows.map(r=>r.path));
  assert.equal(current().items.length,2);
  assert.equal(current().children.some(n=>n.name==='hidden'),false);
  assert.equal(rules.allowed('D:/app/obj','D:/app/obj/lib'),true);
  await rules.toggle('d:/app/HIDDEN');
  assert.equal(current().items.length,3);
  await rules.toggle('D:/app/api');
  assert.equal(current().items.length,2);
  assert.ok(current().items.includes(rows[4]));
  values.show=true;
  await rules.init(()=>{});
  assert.equal(current().items.length,5);
}
testExclusions().catch(e=>{console.error(e);process.exitCode=1;});

const controls = new Map();
Object.assign(ctx, {
  main: {classList:{add(){}}},
  $(selector) {
    if (!controls.has(selector)) controls.set(selector,{replaceChildren(){},focus(){assert.fail("Unexpected catalog focus: "+selector)}});
    return controls.get(selector);
  },
  t:key=>key, icon:()=>'', esc:String, lastQuery:'',
  btn:action=>'<button data-do="' + action + '"></button>',
});
ctx.window.catalogToolbar = (root,actions)=>root + actions;
let catalogModel;
ctx.window.mountCatalog = (_,model)=>{catalogModel=model;return {update(){}};};
for (const active of ['', '/projects/active']) {
  ctx.state.path = active;
  ctx.catalog();
  assert.doesNotMatch(ctx.main.innerHTML,/\bautofocus\b/i);
  const actions = Array.from(ctx.main.innerHTML.matchAll(/data-do="([^"]+)"/g), match=>match[1]);
  for (const action of ['choose','open','scan','clone','init']) assert.ok(actions.includes(action), action);
  assert.equal(actions.includes('history'), Boolean(active));
  assert.ok(!actions.includes('import'));
  assert.doesNotMatch(ctx.main.innerHTML, /type=["']file["']|\.json\b/i);
}
const synced={path:'/projects/synced',activity:40};
catalogModel.onSynced(synced,{branch:'dev',activity:85});
catalogModel.onSynced(synced,{branch:'main',activity:0});
assert.equal(synced.activity,85);
assert.equal(synced.branch,'main');
for (const file of ['app.js', 'catalog.js', 'navigation.js', 'lang-ui.js']) {
  assert.doesNotMatch(ui(file), /\b(?:importData|importCatalog|selectOutside|selectJsonFromToolsDiscover|selectAValidDiscoverPy)\b|case\s+['"]import['"]|discover\.py/, file);
}
for (const file of ['prototype/desktop.js', 'prototype/catalog-demo.js', 'prototype/explorer.js']) {
  assert.doesNotMatch(read(file), /\bimportData\b|['"]import['"]|discover\.py|accept=["']\.json/i, file);
}
const {projectTree, projectSections, projectKey} = ctx.window;
const project = path => ({path, name:path.split(/[\\/]/).pop(), branch:'main'});
const root = 'D:/Sources';
const list = [
  'Cinema/backend', 'Cinema/frontend', 'Studio/backend', 'Studio/backend/modules/player',
  'Studio', 'EGit', 'Zebra/api', 'Другой проект/.tools', 'Cinema/backend',
].map(p => project(root + '/' + p));
list.push(project('D:/Sources-old/other'), project('D:/elsewhere'));
const tree = projectTree('d:\\Sources\\', list);
assert.equal(tree.items.length, 8);
assert.equal(tree.outside.length, 2);
assert.equal(projectKey('\\\\?\\D:\\Sources\\Cinema'), 'd:/sources/cinema');
assert.notEqual(projectKey('/Projects'), projectKey('/projects'));
const cinema = tree.children.find(f => f.name === 'Cinema');
const studio = tree.children.find(f => f.name === 'Studio');
assert.equal(cinema.items.length, 2);
assert.equal(studio.items.length, 3);
assert.equal(studio.children[0].items.length, 2);
assert.equal(studio.children[0].children[0].items[0].name, 'player');
assert.equal(new Set(studio.items).size, 3);
const rows = projectSections(root, tree.items);
assert.deepEqual(Array.from(rows.slice(0,2), r => r.folder), ['', '']);
assert.deepEqual(Array.from(rows.filter(r => r.project.name === 'backend'),r => r.folder), ['Cinema','Studio']);
const linux = projectTree('/', [project('/dev/app'),project('/Dev/app')]);
assert.equal(linux.children.length,2);
assert.equal(projectTree('/dev',linux.items).items.length,1);
ctx.projects = list;
ctx.state.root = root;
ctx.state.path = root + '/Studio/backend/modules/player';
vm.runInContext("workspace.selected = 'D:/Sources/Studio'", ctx);
assert.equal(ctx.currentProject().items.length, 3);
ctx.state.path = root + '/Cinema/backend';
assert.equal(ctx.currentProject().name, 'Cinema');
console.log('Catalog grouping, nested repositories, sibling scopes and prototype parity passed');
ctx.state.path = root + '/Studio/backend/modules/player';
ctx.prefs.projectExplorer = JSON.stringify({roots:['d:\\sources\\STUDIO',root + '/Studio/backend']});
assert.equal(ctx.currentProject().name, 'backend');
ctx.prefs.projectExplorer = JSON.stringify({roots:[root]});
assert.equal(ctx.currentProject().items.length, 8);

async function verifyExplorer() {
  const elements = new Map();
  function element(selector) {
    if (!elements.has(selector)) elements.set(selector,{
      scrollTop:0, children:[], classList:{add(){}}, querySelectorAll:()=>[],
      setAttribute(name,value){this[name]=value;},
      querySelector:s=>s==='#newFolder'?null:element(s), dataset:{}, scrollIntoView(){},
    });
    return elements.get(selector);
  }
  const mount=element('#catalogMount'), left=element('.catalogNodes'), list=element('.catalogRows');
  const prefs={language:'ru',projectExplorer:JSON.stringify({stars:['D:\\SOURCES\\Studio'],order:'recent'})};
  let visible, selected, opened, resumed=0, auto=0, filter=()=>true;
  const writes=[];
  mount.isConnected=true;
  const listeners={};
  const window={addEventListener:(type,fn)=>listeners[type]=fn,removeEventListener:type=>delete listeners[type],__TAURI__:{},repoGlyph:ctx.window.repoGlyph,projectTree,projectKey,catalogSync:()=>({
    paint(){},select(){},stop(){},auto(){auto++;},
    visible:rows=>{visible=Array.from(rows,p=>p.name);},
    match:p=>filter(p),checked:()=>false,branch:p=>p.branch,row:()=>'',
    activity:p=>p.last || p.activity,metric:(p,key)=>p[key],
  })};
  const common=vm.createContext({window:{},document:{querySelectorAll:()=>[]}});
  vm.runInContext(ui('common.js'),common);
  const sandbox=vm.createContext({window,Event,setTimeout,clearTimeout,prefs,localStorage:prefs,$:element,message(){},failure:error=>{throw error;},
    async invoke(command,args) {
      if(command==='explorer_load') return {...JSON.parse(prefs.projectExplorer),mode:'stars'};
      assert.equal(command,'explorer_save');
      writes.push(args.settings);
    },
    document:{addEventListener(){}}, icon:name=>'<svg data-test="'+name+'"></svg>',esc:vm.runInContext('esc',common)});
  window.invoke=sandbox.invoke;
  for(const file of ['i18n.js','lang-ui.js','lang-term.js','lang-explorer.js','explorer.js']) vm.runInContext(ui(file),sandbox);
  const items=tree.items.map((p,i)=>({...p,activity:100+i,last:p.name==='player'?500:0}));
  const view=window.mountCatalog(mount,{
    root:'d:\\Sources\\',items:[],busy:true,selected:'D:/SOURCES/studio',query:'',
    leftScroll:144,onSelect:p=>{selected=p;},onQuery(){},onOpen:(p,view)=>{opened=[p.name,view];},
    onScroll:top=>{resumed=top;},
  });
  const click=(act,id)=>{
    const node=id===undefined?null:{dataset:{node:id}};
    const b={dataset:{act},closest:()=>node};
    mount.onclick({target:{closest:s=>s==='[data-act]'?b:null}});
  };
  const tab=tab=>mount.onclick({target:{closest:s=>s==='[data-tab]'?{dataset:{tab}}:null}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(JSON.parse(prefs.projectExplorer).mode,'stars');
  assert.equal(left.scrollTop,144);
  tab('folders');
  assert.equal(left.scrollTop,0);
  left.scrollTop=144;
  view.update({items:items.slice(0,2),busy:true});
  view.update({items,busy:false});
  assert.equal(auto,1);
  assert.equal(left.scrollTop,144);
  assert.deepEqual(visible,['Studio','backend','player']);
  assert.match(list.innerHTML,/--level:2/);
  const nestedToggle=()=>{
    const group=list.innerHTML.match(/data-group="(\d+)"/)[1];
    mount.onclick({target:{closest:s=>s==='[data-row]'?{dataset:{row:1}}:s==='[data-act]'?{dataset:{act:'group',group}}:null}});
  };
  nestedToggle();
  assert.equal(opened,undefined);
  assert.doesNotMatch(list.innerHTML,/>player<\/span>/);
  assert.deepEqual(visible.slice().sort(),['Studio','backend','player']);
  filter=p=>p.name==='player';
  view.update({});
  assert.deepEqual(visible,['player']);
  filter=()=>true;
  view.update({});
  nestedToggle();
  assert.match(list.innerHTML,/>player<\/span>/);
  assert.match(left.innerHTML,/marked/);
  list.scrollTop=92;
  click('root');
  assert.equal(list.scrollTop,92);
  assert.deepEqual(JSON.parse(prefs.projectExplorer).roots,['d:\\Sources\\Studio']);
  click('foldAll');
  assert.deepEqual(visible.slice().sort(),['Studio','backend','player']);
  assert.equal((list.innerHTML.match(/data-row=/g)||[]).length,2);
  assert.match(list.innerHTML,/data-act="group" data-group="\d+" aria-expanded="false"/);
  assert.match(list.innerHTML,/>backend<\/span>/);
  assert.doesNotMatch(list.innerHTML,/>player<\/span>|>backend<\/bdi>/);
  const closed=JSON.parse(prefs.projectExplorer).closed;
  const search=element('#query');
  search.value='player';search.oninput();
  assert.deepEqual(visible,['player']);
  search.value='';search.oninput();
  assert.deepEqual(visible.slice().sort(),['Studio','backend','player']);
  assert.doesNotMatch(list.innerHTML,/>player<\/span>/);
  assert.deepEqual(JSON.parse(prefs.projectExplorer).closed,closed);
  const toggleButton=element('[data-act=treeFoldAll]');
  assert.equal(toggleButton['aria-label'],'Свернуть всё');
  click('treeFoldAll');
  assert.equal(toggleButton['data-tip'],'Развернуть всё');
  assert.ok(JSON.parse(prefs.projectExplorer).folded.length);
  click('treeFoldAll');
  assert.equal(toggleButton['aria-label'],'Свернуть всё');
  assert.deepEqual(JSON.parse(prefs.projectExplorer).closed,closed);
  assert.deepEqual(JSON.parse(prefs.projectExplorer).folded,[]);
  click('foldAll');
  const sort=element('#sortProjects');
  sort.value='feed';sort.onchange();
  assert.deepEqual(visible,['player','Studio','backend']);
  assert.doesNotMatch(list.innerHTML,/groupLine/);
  assert.match(list.innerHTML,/Studio\/backend\/modules/);
  click('choose',0);
  assert.equal(visible.length,8);
  tab('stars');
  assert.equal(selected,'d:\\Sources\\Studio');
  assert.deepEqual(visible,['player','Studio','backend']);
  const query=element('#query');
  query.value='Studio\\backend main';query.oninput();
  assert.deepEqual(visible,['player','backend']);
  mount.onclick({target:{closest:s=>s==='[data-row]'?{dataset:{row:0}}:s==='[data-act]'?{dataset:{act:'changes'}}:null}});
  assert.deepEqual(opened,['player','changes']);
  click('star');
  assert.equal(JSON.parse(prefs.projectExplorer).mode,'folders');
  assert.deepEqual(JSON.parse(prefs.projectExplorer).stars,[]);
  tab('roots');
  assert.equal(JSON.parse(prefs.projectExplorer).mode,'roots');
  tab('folders');
  query.value='';query.oninput();
  view.update({root:'D:/Sources', selected:'D:/Sources', items:[
    {path:'D:/Sources/Studio',name:'Studio',branch:'main',provider:'forgejo'}]});
  sort.value='name';sort.onchange();
  assert.deepEqual(visible,['Studio']);
  assert.doesNotMatch(list.innerHTML,/class="groupLine/);
  assert.match(list.innerHTML,/data-test="forgejo"/);
  tab('roots');
  assert.match(left.innerHTML,/data-test="project"/);
  assert.doesNotMatch(left.innerHTML,/data-test="(repository|forgejo)"/);
  assert.doesNotMatch(element('.locationBar').innerHTML,/data-test="(repository|forgejo)"/);
  assert.match(left.innerHTML,/Studio/);
  assert.match(list.innerHTML,/main/);
  tab('folders');
  // Marking an ordinary folder is independent of its own Git metadata.
  const nested={path:'D:/Sources/Team/api',name:'api',branch:'main',provider:'github'};
  view.update({root:'D:/Sources', selected:'D:/Sources/Team',items:[
    {...nested,changed:5},
    {path:'D:/Sources/Team/web',name:'web',branch:'dev',provider:'forgejo',changed:1},
    {path:'D:/Sources/Team/cli',name:'cli',branch:'test',provider:'gitlab'},
  ]});
  const column = id => mount.onclick({target:{closest:s=>s==='[data-column]'?{dataset:{column:id}}:null}});
  sort.dispatchEvent=()=>sort.onchange();
  assert.deepEqual(visible,['api','cli','web']);
  column('name');
  assert.deepEqual(visible,['web','cli','api']);
  column('branch');
  assert.deepEqual(visible,['web','api','cli']);
  column('type');
  assert.deepEqual(visible,['web','api','cli']);
  column('changed');
  assert.deepEqual(visible,['api','web','cli']);
  column('changed');
  assert.deepEqual(visible,['web','api','cli']);
  column('name');
  view.update({root:'D:/Sources', selected:'D:/Sources/Team',items:[nested]});
  const crumb=()=>element('.locationBar').innerHTML.split('</div>')[0];
  assert.match(crumb(),/data-test="folder"/);
  click('root');
  assert.match(crumb(),/data-test="project"/);
  assert.doesNotMatch(crumb(),/data-test="(folder|github|repository)"/);
  assert.match(list.innerHTML,/data-test="github"/);
  click('root');
  assert.match(crumb(),/data-test="folder"/);
  const rowTarget=act=>({closest:s=>s==='[data-row]'?{dataset:{row:0}}:s==='[data-act]'?{dataset:{act}}:null});
  const target=rowTarget('history');
  mount.onpointerdown({target,button:0,pointerId:1});
  view.update({items:[{...nested,branch:'dev'}]});
  assert.match(list.innerHTML,/main/);
  listeners.pointerup({pointerId:1});
  mount.onclick({target});
  assert.deepEqual(opened,['api','history']);
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.match(list.innerHTML,/dev/);
  opened=null;
  const star=()=>mount.onclick({target:rowTarget('repoStar')});
  star();
  assert.equal(opened,null);
  assert.deepEqual(JSON.parse(prefs.projectExplorer).stars,[nested.path]);
  tab('stars');
  assert.match(left.innerHTML,/data-test="github"/);
  assert.deepEqual(visible,['api']);
  star();
  assert.deepEqual(JSON.parse(prefs.projectExplorer).stars,[]);
  assert.equal(opened,null);
  const edited={path:'/src/a"<img>/repo&one',name:'repo&one',branch:'feature/<tag>'};
  view.update({root:'/src',selected:'/src/a"<img>',items:[edited]});
  assert.doesNotMatch(left.innerHTML+list.innerHTML+element('.locationBar').innerHTML,/<img>|<tag>/);
  assert.match(left.innerHTML,/a&#34;&#60;img&#62;/);
  assert.match(list.innerHTML,/repo&#38;one/);
  assert.match(list.innerHTML,/feature\/&#60;tag&#62;/);
  assert.match(list.innerHTML,/<time data-tip=""><\/time>/);
  left.scrollTop=207;
  view.stop();
  assert.equal(resumed,207);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(JSON.parse(JSON.stringify(writes.at(-1))),JSON.parse(prefs.projectExplorer));
}
verifyExplorer().then(()=>console.log('Explorer IPC, selection, scan progress, cross-platform paths, ordering, marks, actions and scroll passed'));
function verifyReturn() {
  const stub={classList:{toggle(){}},replaceChildren(){}};
  const sandbox=vm.createContext({
    setTimeout,clearTimeout,localStorage:{},window:{projectKey,addEventListener(){}}, $:()=>stub, t:key=>key, editorOptions:{},
    document:{body:stub,querySelector:selector=>selector==='.catalogRows'?{scrollTop:342}:stub},
  });
  for(const file of ['session.js','app.js','catalog.js']) vm.runInContext(ui(file),sandbox);
  vm.runInContext(`
    sidebar=()=>{};
    let stops=0;
    workspace.view={stop(){ stops++; }};
    state={path:'D:/Sources/Studio',pro:true};
    frame('history');
    frame('changes');
  `,sandbox);
  assert.equal(vm.runInContext('workspace.scroll',sandbox),342);
  assert.equal(vm.runInContext('workspace.view',sandbox),null);
  assert.equal(vm.runInContext('stops',sandbox),1);
  vm.runInContext(`
    projects=[{path:'D:/Sources/Studio',branch:'main',kind:'worktree',activity:101}];
    remember({name:'Studio',path:'d:/sources/Studio',branch:'dev',kind:'Git'});
    remember({name:'Studio',path:'D:/Sources/Studio',branch:'feature',kind:'Git'});
  `,sandbox);
  const recent=JSON.parse(sandbox.localStorage.recent);
  assert.deepEqual(recent,[{name:'Studio',path:'D:/Sources/Studio',branch:'feature',kind:'worktree',activity:101}]);
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(projects)',sandbox)),recent);
}
verifyReturn();
const batchContext = vm.createContext({window:{projectKey}, setTimeout, clearTimeout,
  t:k=>k, icon:k=>k, esc:s=>String(s), document:{}});
vm.runInContext(ui('git-errors.js'),batchContext);
vm.runInContext(ui('catalog-sync.js'),batchContext);
const {trackingState} = batchContext.window;
assert.equal(trackingState({has_remote:false}), 'localOnly');
assert.equal(trackingState({has_remote:true}), 'noBinding');
assert.equal(trackingState({remote:'team'}), 'noBinding');
assert.equal(trackingState({has_remote:null}), 'untracked');
assert.equal(trackingState({upstream:'team/dev',upstream_gone:true}), 'gone');
assert.equal(trackingState({upstream:'team/dev',ahead:0,behind:0}), 'synced');
assert.equal(trackingState({upstream:'team/dev',ahead:0,behind:0,cached_at:100}), '');
assert.equal(trackingState({upstream:'team/dev',error:'offline',failedAction:'fetch'}), 'fetchFailed');

async function verifyBatch() {
  const {catalogSync,runProjectQueue} = batchContext.window;
  const queue = {};
  const scheduled = [];
  await runProjectQueue(list,2,queue,async item => {
    scheduled.push(item);
    await Promise.resolve();
    queue.stopped = true;
  });
  assert.equal(scheduled.length,2);
  const elements = new Map();
  const element = name => {
    if (!elements.has(name)) elements.set(name,{focus(){}});
    return elements.get(name);
  };
  const toolbar = {querySelector:element};
  const container = {querySelector:()=>toolbar,isConnected:true};
  let shown = 0;
  const outputs = [{},{},{}];
  const dialog = {querySelector:element,querySelectorAll:()=>outputs,setAttribute(){},
    showModal(){shown++;},close(){this.closed=true;}};
  batchContext.document = {createElement:()=>dialog,body:{append(){}}};
  const group = {path:'Cinema',items:['backend','frontend','local'].map(p=>project('Cinema/'+p))};
  const calls = [];
  const model = {
    readStatus:async p=>({branch:'feature',changed:p.name==='backend'?2:0,
      upstream:'origin/feature',ahead:1,behind:4,
      remote:p.name==='local'?null:'origin',fetch_id:p.path,
      pull_id:p.name==='frontend'?'pull-ticket':null,push_id:p.name==='backend'?'push-ticket':null}),
    syncProject:async (p,action,id)=>{
      calls.push([p.name,action,id]);
      return model.readStatus(p);
    },
    fetchProject:async (p,s)=>{
      calls.push(s.fetch_id);
      if (p.name==='frontend') throw Error('offline');
      return {...s,behind:5};
    },
  };
  const sync = catalogSync(container,model,()=>sync.paint(group));
  sync.paint(group);
  assert.match(sync.row(group.items[0]),/unknown/);
  await sync.refresh();
  assert.equal(sync.branch(group.items[0]),'feature');
  sync.paint(group,group.items.slice(1,2));
  assert.match(element('.scopeStats').innerHTML,/batch.all <b>1<\/b>/);
  sync.paint(group);
  toolbar.onclick({target:{closest:()=>({dataset:{filter:'changed'}})}});
  assert.equal(sync.match(group.items[1]),false);
  assert.equal(sync.match(group.items[0]),true);
  await sync.refresh('fetch');
  assert.equal(shown,0);
  sync.visible(group.items);
  const all = element('.scopeSelection input');
  await sync.refresh('fetch');
  assert.equal(shown,0);
  assert.deepEqual(calls,['Cinema/backend','Cinema/frontend']);
  assert.match(sync.row(group.items[1]),/offline/);
  assert.match(sync.row(group.items[1]),/batch.fetchFailed/);
  const rawGit = 'Проверьте доступ.\nGit: fatal: <unsafe> & denied';
  const markup = batchContext.errorHtml(rawGit);
  assert.match(markup,/gitReason.*Проверьте доступ.*gitDetail.*Git: fatal:/);
  const tip = batchContext.window.projectErrorTip({error:rawGit,failedAction:'fetch'});
  assert.match(tip,/data-tip="ui.fetch: Проверьте доступ." data-tip-detail="Git: fatal:/);
  assert.match(sync.row(group.items[1]),/data-tip="ui.fetch" data-tip-detail="offline/);
  const problems = element('.problemCount');
  assert.equal(problems.hidden,false);
  assert.match(problems.title,/batch.problems: 1/);
  const events = {addEventListener(){}};
  Object.assign(batchContext,{AbortController,innerWidth:1000,innerHeight:650});
  Object.assign(batchContext.window,events);
  Object.assign(batchContext.document,events,{documentElement:{lang:'en'}});
  Object.assign(dialog,events,{style:{},remove(){},focus(){}});
  Object.assign(problems,{setAttribute(){},getBoundingClientRect:()=>({bottom:80,right:800})});
  problems.onclick({stopPropagation(){}});
  assert.match(dialog.innerHTML,/Cinema\/frontend/);
  assert.doesNotMatch(dialog.innerHTML,/Cinema\/backend/);
  assert.match(dialog.innerHTML,/offline/);
  model.fetchProject = async (p,s) => { calls.push(s.fetch_id); return {...s,behind:5}; };
  await dialog.onclick({target:{closest:()=>({dataset:{retry:'all'}})}});
  assert.deepEqual(calls,['Cinema/backend','Cinema/frontend','Cinema/frontend']);
  assert.equal(problems.hidden,true);
  calls.length=0;
  sync.toggle(group.items[0],true);
  await sync.refresh('fetch');
  assert.deepEqual(calls,['Cinema/backend']);
  all.checked = true;
  all.onchange();
  assert.ok(group.items.every(sync.checked));
  assert.match(sync.row(group.items[0]),/behind: 5/);
  calls.length = 0;
  sync.toggle(group.items[2],false);
  assert.equal(all.indeterminate,true);
  await sync.refresh('pull');
  assert.equal(shown,0);
  assert.deepEqual(calls,[['frontend','pull','pull-ticket']]);
  sync.visible(group.items.slice(0,1));
  assert.equal(sync.checked(group.items[1]),false);
  assert.equal(all.checked,true);
  await sync.refresh('push');
  assert.equal(shown,0);
  assert.deepEqual(calls[1],['backend','push','push-ticket']);
  sync.paint({...group,path:'Studio'});
  assert.equal(sync.checked(group.items[0]),false);
  model.readStatus = async () => { throw Error('unavailable'); };
  model.removed = async rows => {
    assert.equal(rows.length,3);
    return new Set([projectKey(group.items[0].path)]);
  };
  let retired;
  model.onRemoved = keys => { retired = keys; };
  await sync.refresh();
  assert.ok(retired.has(projectKey(group.items[0].path)));
  assert.match(sync.row(group.items[0]),/unknown/);
  assert.match(sync.row(group.items[1]),/unavailable/);
  console.log('Project filters, direct sync, skipped remotes, partial failure and stop passed');
}
verifyBatch().catch(error=>{console.error(error);process.exitCode=1;});

async function verifyCachedStatuses() {
  const elements=new Map();
  const element=name=>{
    if(!elements.has(name)) elements.set(name,{});
    return elements.get(name);
  };
  const toolbar={querySelector:element};
  const container={isConnected:true,querySelector:()=>toolbar};
  const sandbox=vm.createContext({window:{projectKey},setTimeout,clearTimeout,uiLanguage:()=> 'en',
    icon:key=>key, t:key=>key, esc:String});
  vm.runInContext(ui('git-errors.js'),sandbox);
vm.runInContext(ui('catalog-sync.js'),sandbox);
  const items=Array.from({length:191},(_,i)=>project('D:/Home/Team/app'+i));
  const home={path:'d:\\Home',items};
  const directory={path:'d:\\Home\\Team',items};
  let scope=home;
  const saved={branch:'old',changed:2,cached_at:1700000000,remote:'origin',fetch_id:'bad-token'};
  const fresh={branch:'main',changed:0,remote:'origin',cached_at:null,fetch_id:'new-token'};
  const chunks=[],checked=[];
  let finish;
  const model={
    root:'D:/Home',
    readCached:async paths=>{
      chunks.push(paths.length);
      return paths.map(path=>[items[0].path,items[190].path].includes(path)?saved:null);
    },
    readStatus:async p=>{
      checked.push(p.path);
      if(p===items[0]) return new Promise(resolve=>{finish=resolve;});
      throw Error('unavailable');
    },
    fetchProject(){assert.fail('background network access');},
    syncProject(){assert.fail('background write');},
  };
  const sync=sandbox.window.catalogSync(container,model,()=>{sync.paint(scope);sync.visible(scope.items);});
  const recentOnly={path:home.path,items:items.slice(1,4)};
  sync.paint(recentOnly);sync.visible(recentOnly.items);
  model.indexState='loading';
  await sync.auto();
  assert.deepEqual(chunks,[]);
  model.indexState='unavailable';
  await sync.auto();
  assert.deepEqual(chunks,[3]);
  assert.deepEqual(checked,[]);
  chunks.length=0;
  model.indexState='ready';
  sync.paint(scope);sync.visible(scope.items);
  const background=sync.auto();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(chunks,[128,63]);
  assert.deepEqual(checked,[items[0].path,items[190].path]);
  const formatted=new Intl.DateTimeFormat('en',{dateStyle:'short',timeStyle:'short'}).format(saved.cached_at*1000);
  assert.ok(sync.row(items[0]).includes('batch.cached: '+formatted));
  assert.match(sync.row(items[0]),/clock/);
  assert.match(sync.row(items[190]),/batch.error/);
  assert.match(sync.row(items[190]),/batch.cached/);
  assert.match(sync.row(items[4]),/batch.unknown/);
  assert.equal(element('.scopeSelection input').disabled,false);
  sync.toggle(items[0],true);
  assert.equal(element('[data-command="fetch"]').disabled,false);
  finish(fresh);
  await background;
  assert.doesNotMatch(sync.row(items[0]),/batch.cached/);
  assert.equal(sync.branch(items[0]),'main');
  assert.match(sync.row(items[4]),/batch.unknown/);

  // A slow cache response must not overwrite live results after changing scope.
  let resolveCache;
  model.readCached=()=>new Promise(resolve=>{resolveCache=resolve;});
  const late=sync.auto();
  scope=directory;
  sync.paint(scope);sync.visible(scope.items);
  model.readCached=async()=>{throw Error('cache offline');};
  checked.length=0;
  model.readStatus=async p=>{checked.push(p.path);return fresh;};
  await sync.select();
  resolveCache(Array(128).fill(saved));
  await late;
  assert.equal(checked.length,191);
  assert.ok(items.every(p=>sync.branch(p)==='main'));

  // Explicit actions interrupt the background job and always check fresh
  // eligibility, even if a stale payload unexpectedly contains a ticket.
  scope={path:model.root,items:[items[0]]};
  sync.paint(scope);sync.visible(scope.items);
  model.readCached=async()=>[saved];
  model.readStatus=()=>new Promise(resolve=>{finish=resolve;});
  const small=sync.auto();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(sync.branch(items[0]),'main');
  const dialog={querySelector:element,querySelectorAll:()=>[{}],setAttribute(){},showModal(){}};
  sandbox.document={body:{append(){}},createElement:()=>dialog};
  sync.toggle(items[0],true);
  model.readStatus=async()=>saved;
  await sync.refresh('fetch');
  assert.equal(dialog.innerHTML,undefined);
  finish(fresh);
  await small;
  assert.match(sync.row(items[0]),/batch.error/);
  console.log('Cached timestamps, bounded root checks, local refresh, interruption and stale ticket rejection passed');
}
verifyCachedStatuses().catch(error=>{console.error(error);process.exitCode=1;});
