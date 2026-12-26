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
    if(name==='cached_avatar') return null;
    assert.equal(name,'commit_avatar');
    calls.push(args);
    return args.hash==='b'?null:'data:image/png;base64,AA==';
  },
});
vm.runInContext(fs.readFileSync(require.resolve('../crates/gui/ui/common.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(require.resolve('../crates/gui/ui/authors.js'),'utf8'),context);
const directory=vm.runInContext('authorDirectory',context);
const book=directory({
  authors:[['Alex','A@example.org',4],['Alexandra','a@example.org',1],['Alex','other@example.org',2]],
  profiles:[{name:'Alex Kim',email:'a@example.org',aliases:['offline@example.org']}]
});
assert.equal(book.size,3);
assert.equal(book.get('a@example.org').name,'Alex Kim');
assert.equal(book.get('a@example.org').count,5);
assert.equal(book.get('offline@example.org').count,0);
assert.equal(book.get('other@example.org').name,'Alex');
context.t=key=>key;
const tip=vm.runInContext('authorInfoText',context);
assert.equal(tip({email:'main@test',original_email:'alias@test',linked_emails:['main@test','third@test']}),'alias@test\nauthors.emails\nmain@test\nthird@test');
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

  const lookups=[];
  const oldInvoke=context.invoke;
  context.invoke=async(name,args)=>{
    if(name==='cached_avatar')lookups.push(args.email);
    return oldInvoke(name,args);
  };
  rows[2].original_email='alias@example.org';
  rows[2].linked_emails=['a@example.org'];
  await show('linked');
  assert.deepEqual(lookups,['A@example.org','b@example.org','alias@example.org']);
  delete rows[2].original_email;
  delete rows[2].linked_emails;
  const cached='data:image/png;base64,QQ==';
  const updated='data:image/png;base64,Qg==';
  let refresh;
  const requests=[];
  context.invoke=async(name,args)=>{
    if(name==='cached_avatar') return [cached,args.hash==='b'];
    requests.push(args.hash);
    return new Promise(resolve=>{refresh=resolve;});
  };
  for (const node of nodes) {
    node.img=null;
    node.classList={add(){}};
    node.append=function(img){this.img=img;img.replaceWith=next=>{this.img=next;};};
  }
  await show('restart');
  assert.deepEqual(requests,['b']);
  assert.ok(nodes.every(n=>n.img.src===cached));
  refresh(null);
  await show('restart');
  assert.equal(nodes[1].img.src,cached);
  assert.deepEqual(requests,['b']);
  await show('another-restart');
  assert.deepEqual(requests,['b','b']);
  context.document.createElement=()=>({
    set src(value){this.value=value;this.onload();}, get src(){return this.value;}
  });
  refresh(updated);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes[1].img.src,updated);
})().catch(error=>{console.error(error);process.exitCode=1;});
