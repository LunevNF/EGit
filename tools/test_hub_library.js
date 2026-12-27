'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const handlers = {}, calls = [];
let page = 1, profile = {provider:'github',project:'example/app'}, html = '';
const sandbox = vm.createContext({
  localStorage:{language:'ru'}, state:{path:'/local/app'}, pending:false, innerWidth:1200,
  document:{
    documentElement:{lang:'ru'}, querySelectorAll:()=>[], querySelector:()=>({}),
    addEventListener(name,fn){ handlers[name] = fn; }
  },
  window:{hubIcon:key=>'<svg data-key="'+key+'"></svg>', refreshHub:()=>{ html = library.render(page,profile); }},
  failure:assert.fail, invoke:(command,args)=>new Promise(resolve=>calls.push({command,args,resolve})),
  esc:value=>String(value).replaceAll('<','&lt;').replaceAll('"','&quot;')
});
for (const file of ['i18n.js','lang-ui.js','lang-ops.js','lang-library.js','git-errors.js','hub-library.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../crates/gui/ui',file),'utf8'),sandbox);
}
const library = sandbox.window.hubLibrary;
const click = (key,entry)=>handlers.click({target:{closest:()=>({dataset:{library:key,entry},closest:()=>null})}});
const flush = ()=>new Promise(resolve=>setImmediate(resolve));
async function run(){
  assert.match(library.render(1,null),/Аккаунты/);
  assert.match(library.render(page,profile),/Загрузка/);
  profile = {provider:'gitlab:work',project:'example/group/repo'};
  assert.match(library.render(page,profile),/Создать MR/);
  calls[0].resolve('[{"title":"Stale","number":3}]');
  await flush();
  assert.equal(html,'');
  const items = [{title:'<img onerror=alert()>',body:'<script>bad</script>',number:128},{title:'Second',number:127}];
  calls[1].resolve(JSON.stringify(items));
  await flush();
  assert.match(html,/MR !128/);
  assert.doesNotMatch(html,/<img|<script/);
  click('item','127');
  assert.match(html,/MR !127/);
  library.invalidate();
  sandbox.window.refreshHub();
  calls.at(-1).resolve(JSON.stringify(items.reverse()));
  await flush();
  assert.match(html,/MR !127/);
  click('reviews-closed');
  assert.equal(calls.at(-1).args.op,'reviews-closed');
  calls.at(-1).resolve('[]');
  await flush();
  assert.match(html,/Ничего не найдено/);
  page=2;
  sandbox.window.refreshHub();
  assert.equal(calls.at(-1).args.op,'release-list');
  calls.at(-1).resolve('[{"title":"Release","tag":"v1","body":"Changes","date":"2026-03-05"}]');
  await flush();
  assert.match(html,/Changes/);
  assert.match(html,/Отправить тег/);
  assert.doesNotMatch(html,/MR !127/);
  console.log('Hub library passed account isolation, stale responses, escaped content, selection restore, closed requests and releases');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
