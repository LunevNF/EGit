'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function check() {
  const calls = [];
  const changed = [];
  const form = {
    remove(){this.isConnected=false;},elements:{name:{value:'My project',focus(){}}},querySelector:()=>({}),isConnected:true,
  };
  const ctx = vm.createContext({
    window:{}, t:k=>k, esc:String,
    document:{querySelector:()=>({querySelector:()=>null,prepend(node){assert.equal(node,form);}}),createElement:()=>form},
    message:assert.fail, invoke(cmd,args){
      return new Promise(resolve=>calls.push({cmd,args,resolve}));
    }
  });
  for (const file of ['project-tree','folders']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../crates/gui/ui/'+file+'.js'),'utf8'),ctx);
  }
  const {folderBrowser,projectTree}=ctx.window;
  const store=new Map();
  ctx.window.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  const disk=folderBrowser('C:\\Work',p=>changed.push(p));
  disk.read('C:\\Work2');
  disk.read('@outside');
  assert.equal(calls.length,0);
  disk.read('C:\\Work');
  disk.read('C:\\Work');
  calls[1].resolve(['C:\\Work\\Studio','C:\\Work\\empty']);
  calls[0].resolve(['C:\\Work\\stale']);
  await new Promise(resolve=>setImmediate(resolve));
  const repo={path:'C:\\Work\\Studio\\repo'};
  const tree=()=>projectTree('C:\\Work',[repo],disk.paths());
  assert.equal(changed.length,1);
  assert.equal(tree().children.length,2);
  assert.equal(tree().items.length,1);
  assert.equal(tree().children[0].name,'empty');
  assert.equal(tree().children[0].items.length,0);
  disk.create('C:\\Work\\empty');
  const submit=form.onsubmit({preventDefault(){}});
  assert.equal(calls[2].cmd,'create_folder');
  assert.equal(calls[2].args.name,'My project');
  assert.equal(calls[2].args.parent,'C:\\Work\\empty');
  calls[2].resolve('C:\\Work\\empty\\My project');
  await submit;
  assert.equal(changed.at(-1),'C:\\Work\\empty\\My project');
  assert.equal(tree().children[0].children[0].name,'My project');
  assert.equal(tree().items[0],repo);
  assert.equal(form.isConnected,false);
  calls.at(-1).resolve(['C:/Work/empty/My project']);
  await new Promise(resolve=>setImmediate(resolve));
  const reopened=folderBrowser('C:/Work',()=>{});
  const restoring=reopened.restore();
  calls.at(-1).resolve(['C:/Work/empty']);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.at(-1).args.parent,'C:/Work/empty');
  calls.at(-1).resolve(['C:/Work/empty/My project']);
  await restoring;
  assert.ok(reopened.paths().includes('C:/Work/empty/My project'));
  disk.read('C:\\Work');
  calls.at(-1).resolve(['C:\\Work\\Studio']);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(tree().children.length,1);
  const items=[];
  const pinned=['C:/Work/Studio'];
  const live=folderBrowser('C:/Work',()=>{},found=>ctx.window.mergeDiscovered(items,found));
  for (const provider of ['github','gitlab','forgejo']) {
    const read=live.read('C:/Work');
    calls.at(-1).resolve([pinned,[{path:pinned[0],name:'Studio',kind:'repository',provider,branch:'dev'}]]);
    await read;
    assert.equal(items.length,1);
    assert.equal(ctx.window.repoGlyph(items[0].provider),provider);
    const snapshot=projectTree('C:/Work',items,live.paths(),pinned);
    assert.equal(snapshot.children[0].items[0],items[0]);
  }
  const root='C:/Work/Studio';
  const content=[root,root+'/dist',root+'/src',root+'/node_modules',root+'/src/app',root+'/nested/cache'];
  const only=projectTree('C:/Work',items,[...content,'C:/Work/empty'],[root]);
  assert.equal(only.children.find(n=>n.name==='Studio').children.length,0);
  assert.ok(only.children.some(n=>n.name==='empty'));
  assert.equal(projectTree(root,items,content).children.length,0);
  const nested=projectTree(root,[...items,{path:root+'/src/api'}],content,[root+'/src/app']);
  assert.deepEqual(Array.from(nested.children,n=>n.name),['src']);
  assert.deepEqual(Array.from(nested.children[0].children,n=>n.name),['app']);
  assert.equal(nested.children[0].items[0].path,root+'/src/api');
  assert.equal(ctx.window.repoGlyph('other'),'repository');
  console.log('Folder selection, creation, stale reads and Git target isolation passed');
}
check().catch(error=>{console.error(error);process.exitCode=1;});
