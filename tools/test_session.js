'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const values = new Map();
const context = vm.createContext({
  localStorage:{ getItem:k=>values.get(k), setItem:(k,v)=>values.set(k,v) },
  window:{projectKey:s=>s,addEventListener(){}}
});
vm.runInContext(fs.readFileSync('crates/gui/ui/session.js','utf8'),context);
const save = item=>context.navigationStore('desktop',()=>item).save();
const read = path=>context.navigationStore('desktop',()=>null).restore(path);
save({path:'/a',view:'history',scope:'a'.repeat(40),selectedSha:'b'.repeat(40),scroll:42});
save({path:'/b',view:'changes',file:'x.rs',fileMode:'staged'});
assert.equal(read().path,'/b');
assert.equal(read().fileMode,'staged');
assert.equal(read('/a').selectedSha,'b'.repeat(40));
assert.equal(read('/a').scroll,42);
assert.equal(read('/a').scope,'a'.repeat(40));
assert.equal(context.navigationStore('terminal',()=>null).restore(),null);
save({path:'/c',view:'stage'});
assert.equal(read('/c'),null);
values.set('egit.navigation.v1.desktop','malformed');
assert.equal(read(),null);
for(let i=0;i<55;i++) save({path:'/repo/'+i,view:'history'});
assert.equal(read('/repo/0'),null);
assert.equal(read().path,'/repo/54');
console.log('Navigation persistence, isolation, bounds and invalid state passed');
