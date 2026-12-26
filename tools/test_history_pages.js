'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const data = Array.from({length:625}, (_, i)=>({title:'Commit '+(625-i)}));
const calls = [];
const errors = [];
const ui = vm.createContext({
  uiLanguage:()=> 'en',
  message:error=>errors.push(error),
  invoke:async (cmd,p)=>{
    calls.push([cmd,p.offset,p.bulk]);
    return {version:'v1',offset:p.offset,total:data.length,
      rows:data.slice(p.offset,p.offset+(p.bulk?3000:300))};
  },
});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../crates/gui/ui/history-pages.js'),'utf8'),ui);
async function test(){
  const first = await ui.historyRequest('repo','file');
  const target = {path:'repo',historyFile:'file',pager:ui.pageState(first)};
  let resets=0;
  const rows=first.rows;
  const more=(full=false,active=true)=>ui.extendHistory(target,rows,()=>active,()=>full,c=>c,()=>{},()=>resets++);
  assert.equal(ui.historyCount(target.pager,rows.length,rows.length),'300 / 625');
  await Promise.all([more(),more()]);
  assert.equal(rows.length,600);
  assert.equal(calls.length,2);
  await more(true,false);
  assert.equal(rows.length,600);
  await more(true);
  assert.deepEqual(calls.at(-1),['file_history',600,true]);
  assert.equal(ui.historyCount(target.pager,rows.length,1),'1 (625 / 625)');
  assert.equal(ui.orderedHistory(rows.slice(),{key:'title',desc:false})[0].title,'Commit 1');
  rows.length=300;
  ui.invoke=async()=>({...first,version:'v2'});
  await more();
  assert.equal(resets,1);
  assert.equal(rows.length,300);
  ui.invoke=async()=>{throw Error('offline')};
  await more();
  assert.equal(target.pager.busy,false);
  assert.match(errors[0],/offline/);
}
test().catch(error=>{console.error(error);process.exitCode=1;});
