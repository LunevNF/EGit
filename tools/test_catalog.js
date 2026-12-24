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
