'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.resolve(__dirname, '../crates/gui/ui', file), 'utf8');
for (const file of ['index.html','terminal.html']) {
  for (const asset of ['clone.css','clone.js','lang-clone.js']) assert.ok(read(file).includes('"'+asset+'"'));
}

function fixture(parent) {
  const elements = new Map(), calls = [], writes = [];
  function element(selector) {
    if (!elements.has(selector)) elements.set(selector,{
      value:'', focus(){}, setAttribute(){}, querySelectorAll:()=>[],
      replaceChildren(){this.innerHTML='';},
      set innerHTML(html){this.html=html; this.value='';},
      get innerHTML(){return this.html;}
    });
    return elements.get(selector);
  }
  const buttons = (key,names)=>Object.fromEntries(names.map(name=>[name,{dataset:{[key]:name},setAttribute(){}}]));
  const provider = buttons('provider',['url','github','gitlab','forgejo']);
  const protocol = buttons('protocol',['ssh','https']);
  const panel = {
    querySelector:element, setAttribute(){}, remove(){},
    querySelectorAll:selector=>Object.values(selector==='[data-provider]' ? provider : protocol),
    showModal(){this.open=true;}, close(){this.open=false;this.onclose();}
  };
  const state = {
    document:{querySelector:()=>null, createElement:()=>panel, body:{append(){}}},
    esc:s=>s.replaceAll('<','&lt;'), icon:()=>'', t:key=>key, uiLanguage:()=>'en',
    window:{accountList:async name=>[{provider:name,connected:true},{provider:name+':work',connected:true}]},
    perform:async (...args)=>{writes.push(args);return state.success;},
    invoke:async (op,args)=>{
      calls.push({op,...args});
      if (op==='remote_catalog') return state.catalog(args);
      assert.equal(op,'bind_account');
    }
  };
  vm.runInNewContext(read('clone.js'),state);
  state.openClone(parent);
  const el=element;
  return {
    state,calls,writes,provider,protocol,panel,el,
    address:el('#cloneAddress'),dest:el('#clonePath'),account:el('#cloneAccount'),list:el('.cloneRepos'),
    choose:repo=>el('.cloneRepos').onclick({target:{closest:()=>({dataset:{repo}})}}),
    submit:()=>el('form').onsubmit({preventDefault(){}})
  };
}

async function testClone(){
  const manual=fixture('D:\\Demo\\Sources');
  const {address,dest}=manual;
  address.value='https://user:secret@example.org/pkg.git';
  address.oninput();
  await manual.submit();
  assert.equal(manual.el('.cloneError').textContent,'clone.addressHint');
  address.value='git@example.org:team/EGit.git';
  address.oninput();
  assert.equal(dest.value,'D:\\Demo\\Sources\\EGit');
  dest.value='relative';
  dest.oninput();
  await manual.submit();
  assert.equal(manual.el('.cloneError').textContent,'clone.path');
  assert.equal(manual.writes.length,0);
  dest.value='D:\\Demo\\My Copy';
  dest.oninput();
  address.value='https://example.org/team/project.git';
  address.oninput();
  manual.state.success=true;
  await manual.submit();
  assert.deepEqual(manual.writes,[['clone',address.value,'D:\\Demo\\My Copy']]);
  assert.deepEqual(manual.calls,[]);

  const f=fixture('/opt/projects');
  const repo={path:'dev/apps/main',https:'https://example.org/dev/apps/main.git',ssh:'git@example.org:dev/apps/main.git'};
  const second={path:'dev/tools/other',https:'',ssh:'git@example.org:dev/tools/other.git'};
  let release;
  f.state.catalog=()=>new Promise(resolve=>{release=resolve;});
  const pending=f.provider.gitlab.onclick();
  await new Promise(resolve=>setImmediate(resolve));
  let retry=true;
  f.state.catalog=({page})=>{
    if (page===1) return {repos:[repo],groups:['dev','extra'],more:true};
    if (retry){retry=false;throw Error('offline');}
    return {repos:[second,repo],groups:[],more:false};
  };
  f.account.value='gitlab:work';
  await f.account.onchange();
  release({repos:[{path:'stale/team'}],groups:[],more:false});
  await pending;
  assert.doesNotMatch(f.list.innerHTML,/stale/);
  const group=f.el('#cloneGroup'), more=f.el('.clonePages button');
  assert.match(group.innerHTML,/dev\/apps/);
  assert.match(group.innerHTML,/extra/);
  await more.onclick();
  assert.equal(more.textContent,'clone.retry');
  await more.onclick();
  assert.ok(more.hidden);
  assert.deepEqual(f.calls.map(c=>[c.provider,c.page]),[['gitlab',1],['gitlab:work',1],['gitlab:work',2],['gitlab:work',2]]);
  f.choose(second.path);
  assert.ok(f.protocol.https.disabled);
  assert.equal(f.address.value,second.ssh);
  group.value='dev/apps';
  group.onchange();
  assert.equal(f.address.value,'');
  assert.doesNotMatch(f.list.innerHTML,/tools/);
  const search=f.el('input[type=search]');
  search.value='MAIN dev';
  search.oninput();
  assert.equal(f.list.innerHTML.match(/data-repo=/g).length,1);
  f.choose(repo.path);
  f.protocol.https.onclick();
  assert.equal(f.address.value,repo.https);
  assert.equal(f.dest.value,'/opt/projects/main');
  await f.submit();
  assert.ok(f.panel.open);
  assert.equal(f.calls.length,4);
  f.state.success=true;
  await f.submit();
  assert.ok(!f.panel.open);
  assert.deepEqual(f.calls.at(-1),{op:'bind_account',path:'/opt/projects/main',provider:'gitlab:work'});
  console.log('Clone URL validation, destination, profile switching, pagination, search, transports and binding passed');
}
testClone().catch(error=>{console.error(error);process.exitCode=1;});
