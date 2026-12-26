'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

let notify;
const calls = [];
const context = vm.createContext({
  window:{}, localStorage:{},
  document:{querySelectorAll:()=>[],createElement:()=>({})},
  IntersectionObserver:class {
    constructor(callback){notify=callback;}
    observe(){}
  },
  invoke:async (name,args)=>{
    assert.equal(name,'commit_avatar');
    calls.push(args);
    return args.hash==='b'?null:'data:image/png;base64,AA==';
  },
});
vm.runInContext(fs.readFileSync(require.resolve('../crates/gui/ui/common.js'),'utf8'),context);
const render = vm.runInContext('authorPhotos',context);
const rows = [{hash:'a',email:'A@example.org'},{hash:'b',email:'b@example.org'},{hash:'c',email:'a@example.org'}];
const nodes = rows.map(({hash})=>({dataset:{avatar:hash},isConnected:true,
  querySelector(){return this.img;},append(img){this.img=img;}}));
const root={querySelectorAll:()=>nodes};
async function show(path){
  render(root,path,rows);
  notify(nodes.map(target=>({target,isIntersecting:true})));
  await new Promise(resolve=>setImmediate(resolve));
}
(async()=>{
  await show('project');
  assert.equal(calls.length,2);
  assert.equal(calls[0].gravatar,true);
  assert.ok(nodes[0].img && nodes[2].img && !nodes[1].img);
  await show('project');
  assert.equal(calls.length,2);
  context.localStorage.gravatar='off';
  await show('project');
  assert.equal(calls.length,4);
  assert.equal(calls.at(-1).gravatar,false);
  await show('other');
  assert.equal(calls.length,6);
  assert.equal(calls.at(-1).path,'other');
})().catch(error=>{console.error(error);process.exitCode=1;});
