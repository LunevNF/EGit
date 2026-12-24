'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replaceAll('\r\n', '\n');
const ui = file => read('crates/gui/ui/' + file);
for (const file of ['catalog-view.js', 'catalog-sync.js', 'catalog.css', 'workspace.css', 'project-tree.js']) {
  assert.equal(read('prototype/' + file), ui(file), file);
}
const ctx = vm.createContext({window:{}, prefs:{}, state:{}, projects:[]});
vm.runInContext(ui('project-tree.js'), ctx);
vm.runInContext(ui('catalog.js'), ctx);
// Render the live toolbar both on startup and while a repository is open.
// The scanner and normal repository actions must survive removal of file import.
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
      querySelector:element, scrollIntoView(){},
    });
    return elements.get(selector);
  }
  const mount=element('#catalogMount'), left=element('.catalogNodes'), list=element('.catalogRows');
  const prefs={language:'ru',projectExplorer:JSON.stringify({stars:['D:\\SOURCES\\Studio'],order:'recent'})};
  let visible, selected, opened, resumed=0, auto=0;
  const writes=[];
  mount.isConnected=true;
  const window={__TAURI__:{},projectTree,projectKey,catalogSync:()=>({
    paint(){},select(){},stop(){},auto(){auto++;},
    visible:rows=>{visible=Array.from(rows,p=>p.name);},
    match:()=>true,checked:()=>false,branch:p=>p.branch,row:()=>'',
    activity:p=>p.last || p.activity,
  })};
  const common=vm.createContext({window:{},document:{querySelectorAll:()=>[]}});
  vm.runInContext(ui('common.js'),common);
  const sandbox=vm.createContext({window,prefs,localStorage:prefs,$:element,message(){},failure:error=>{throw error;},
    async invoke(command,args) {
      if(command==='explorer_load') return {...JSON.parse(prefs.projectExplorer),mode:'stars'};
      assert.equal(command,'explorer_save');
      writes.push(args.settings);
    },
    document:{addEventListener(){}}, icon:()=>'',esc:vm.runInContext('esc',common)});
  window.invoke=sandbox.invoke;
  for(const file of ['i18n.js','lang-ui.js','lang-explorer.js','explorer.js']) vm.runInContext(ui(file),sandbox);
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
  assert.match(left.innerHTML,/marked/);
  list.scrollTop=92;
  click('root');
  assert.equal(list.scrollTop,92);
  assert.deepEqual(JSON.parse(prefs.projectExplorer).roots,['d:\\Sources\\Studio']);
  click('foldAll');
  assert.deepEqual(visible,['Studio']);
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
    {path:'D:/Sources/Studio',name:'Studio',branch:'main'}]});
  tab('roots');
  assert.match(left.innerHTML,/Studio/);
  assert.match(list.innerHTML,/main/);
  tab('folders');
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
    localStorage:{},window:{projectKey}, $:()=>stub, t:key=>key, editorOptions:{},
    document:{body:stub,querySelector:selector=>selector==='.catalogRows'?{scrollTop:342}:stub},
  });
  for(const file of ['app.js','catalog.js']) vm.runInContext(ui(file),sandbox);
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
vm.runInContext(ui('catalog-sync.js'),batchContext);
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
  all.checked = true;
  all.onchange();
  assert.ok(group.items.every(sync.checked));
  await sync.refresh('fetch');
  assert.equal(shown,1);
  assert.deepEqual(calls,[]);
  assert.match(dialog.innerHTML,/Cinema\/local/);
  assert.match(dialog.innerHTML,/2\/3/);
  element('button').onclick();
  assert.deepEqual(calls,[]);
  await sync.refresh('fetch');
  await element('.primary').onclick();
  assert.deepEqual(calls,['Cinema/backend','Cinema/frontend']);
  assert.match(outputs[1].textContent,/offline/);
  assert.equal(outputs[0].className,'success');
  assert.match(sync.row(group.items[0]),/behind: 5/);
  calls.length = 0;
  sync.toggle(group.items[2],false);
  assert.equal(all.indeterminate,true);
  await sync.refresh('pull');
  assert.match(dialog.innerHTML,/1\/2/);
  assert.doesNotMatch(dialog.innerHTML,/Cinema\/local/);
  await element('.primary').onclick();
  assert.deepEqual(calls,[['frontend','pull','pull-ticket']]);
  sync.visible(group.items.slice(0,1));
  assert.equal(sync.checked(group.items[1]),false);
  assert.equal(all.checked,true);
  await sync.refresh('push');
  assert.match(dialog.innerHTML,/1\/1/);
  assert.doesNotMatch(dialog.innerHTML,/Cinema\/frontend/);
  await element('.primary').onclick();
  assert.deepEqual(calls[1],['backend','push','push-ticket']);
  sync.paint({...group,path:'Studio'});
  assert.equal(sync.checked(group.items[0]),false);
  console.log('Project filters, confirmation, skipped remotes, partial failure and stop passed');
}
verifyBatch().catch(error=>{console.error(error);process.exitCode=1;});
