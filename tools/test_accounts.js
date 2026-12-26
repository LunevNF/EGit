'use strict';
// Execute the real entry scripts and account handlers. No browser or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../crates/gui/ui', file), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function shell(terminal, respond, checkout) {
  const nodes = new Map(), calls = [], handlers = new Set();
  const providers = ['github','gitlab','forgejo'].map(service => ({
    dataset: {service}, setAttribute(attr, value) { this[attr] = value; },
  }));
  function node(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {
      setAttribute(attr, value) { this[attr] = value; },
      isConnected: true, value: '', dataset: {}, style: {}, classList: {add(){}, toggle(){}},
      querySelector: node, querySelectorAll: s => s === '[data-service]' ? providers : [],
      showModal() { this.open = true; }, close() { this.open = false; },
      focus(){}, reset(){}, elements: {server:{value:"",focus(){}},client:{value:""},alias:{value:"",focus(){}}},
      addEventListener(type, cb, options) {
        if (type !== 'close') return;
        const once = () => { handlers.delete(once); cb(); };
        handlers.add(options?.once ? once : cb);
      },
      removeEventListener(type, cb) { if (type === 'close') handlers.delete(cb); },
    });
    return nodes.get(selector);
  }
  const ctx = vm.createContext({
    CustomEvent: class { constructor(type, data) { this.type=type; this.detail=data.detail; } },
    addEventListener(){}, URL, TextEncoder, TextDecoder, innerWidth: 1366, localStorage: {language:'ru'}, sessionStorage: {removeItem(){}}, setInterval(){},
    document: {body:node('body'),documentElement:node('html'),querySelector:node,
      querySelectorAll:()=>[],addEventListener(){},
      dispatchEvent(event){checkout.events.push(event);}},
    __TAURI__: {core: {invoke: async (cmd, args) => {
      if (cmd === 'window_control' && args.action === 'state') return false;
      if(checkout){
        if(cmd==='repo_profile')return checkout.profile;
        if(cmd==='action' && args.op==='origin')return 'git@git.example:work/app.git';
        if(cmd==='bind_account'){checkout.bindings.push(args);return;}
        if(cmd==='hosting' && args.op==='profiles')return JSON.stringify([{provider:'gitlab'},{provider:'gitlab:work'}]);
      }
      assert.equal(cmd, 'hosting');
      assert.equal(args.project, '');
      if(args.op==='profiles')return JSON.stringify([{provider:args.provider,host:'https://git.example',connected:false}]);
      calls.push(args);
      if (args.op === 'profile') return JSON.stringify({
        host: 'https://git.example', applicationsPath: '/settings/applications', configured: true, managed: false, connected: false, externalToken:false,
        ...respond(args),
      });
      return respond(args);
    }}},
  });
  for(const input of Object.values(node('form').elements)) input.setAttribute = (key,v)=>input[key]=v;
  ctx.window = ctx;
  const html = read(terminal ? 'terminal.html' : 'index.html');
  for (const [,file] of html.matchAll(/<script (?:defer )?src="([^"]+)"/g)) {
    const script = read(file).replace(/^start\(\).catch\(failure\);/m,'');
    vm.runInContext(script,ctx,{filename:file});
  }
  const run = text => vm.runInContext(text,ctx);
  const box = run('box');
  async function open() {
    const list = terminal ? run('palette(); $("#actions").innerHTML') : run('results("GitHub", true)');
    assert.match(list, /data-do="oauth"/);
    if (!terminal) box.showModal();
    await run(terminal ? 'routeTerminal("oauth")' : 'route("oauth")');
    assert.match(node('.accountList').innerHTML, /data-op="(login|whoami)"/);
    assert.equal(providers.find(p=>p.dataset.service==='github')['aria-pressed'], 'true');
  }
  const click = async (dataset,id) => {
    const target={dataset,closest:s=>s==='button'?target:id?{dataset:{profile:id}}:null};
    node('.accounts').onclick({target});
    await tick();
  };
  return {run,open,node,click,calls,box,dispatchClose: () => [...handlers].forEach(cb => cb())};
}

async function verify(terminal) {
  let deny;
  const auth = shell(terminal, ({op}) => {
    if (op === 'device-login') return JSON.stringify({userCode:'AAAA-BBBB',url:'https://github.com/login/device'});
    if (op === 'oauth-wait') return new Promise((_,reject) => { deny = reject; });
    if (op === 'oauth-cancel') deny('Вход отменён');
  });
  assert.equal(auth.run("serverLabel({provider:'github',host:'https://github.com/'},'org/repo')"),'github.com/org/repo');
  assert.equal(auth.run("serverLabel({provider:'gitlab:work',host:'https://code.example/gitlab'},'a/b/c')"),'code.example/gitlab/a/b/c (work)');
  assert.equal(auth.run("serverLabel({provider:'forgejo'})"),'Forgejo');
  await auth.open();
  assert.match(auth.node('.scope').textContent,/repo/);
  auth.dispatchClose(); // delayed close from the previous command palette
  await auth.click({op:'login'});
  assert.equal(auth.node('.deviceLogin code').textContent,'AAAA-BBBB');
  auth.run('window.navigator={clipboard:{writeText:async text=>window.copied=text}}');
  await auth.click({op:'copy-code'});
  assert.equal(auth.run('window.copied'),'AAAA-BBBB');
  await auth.click({op:'copy-url'});
  assert.equal(auth.run('window.copied'),'https://github.com/login/device');
  assert.equal(auth.node('[data-op="cancel"]').hidden,false);
  auth.box.close();
  auth.dispatchClose();
  await tick();
  assert.deepEqual(auth.calls.map(a=>a.op),['profile','device-login','oauth-wait','oauth-cancel']);

  assert.equal(auth.node('.deviceLogin code').textContent,'');
  let finish;
  const late = shell(terminal, ({op}) => {
    if (op === 'device-login') return new Promise(resolve => { finish = resolve; });
  });
  await late.open();
  await late.click({op:'login'});
  await late.click({op:'cancel'});
  finish('Код GitHub - LATE-CODE');
  await tick();
  assert.deepEqual(late.calls.map(a=>a.op),['profile','device-login','oauth-cancel','profile']);
  assert.match(late.node('[role=status]').textContent,/отменён/);

  let connected = false;
  const client = shell(terminal, ({op,provider}) => {
    if (op === 'profile') return {configured: provider !== 'forgejo', connected};
    if (op === 'login') connected = true;
    if (op === 'logout') connected = false;
    if (op === 'configure') throw Error('Неверный адрес');
    return op === 'whoami' ? 'test-user' : 'OK';
  });
  await client.open();
  await client.click({service:'gitlab'});
  assert.match(client.node('.scope').textContent,/API/);
  await client.click({op:'login'});
  assert.match(client.node('.accountList').innerHTML,/data-op="logout"/);
  await client.click({op:'whoami'});
  assert.equal(client.node('[role=status]').textContent,'test-user');
  await client.click({op:'logout'});
  assert.match(client.node('.accountList').innerHTML,/data-op="login"/);
  assert.deepEqual(client.calls.filter(a=>a.op !== 'profile').map(a=>a.op),['login','whoami','logout']);
  await client.click({service:'forgejo'});
  assert.match(client.node('.accountList').innerHTML,/data-op="edit"/);
  await client.click({op:'edit'});
  const form = client.node('form');
  form.elements.server.value = 'https://git.example:8443/work/';
  form.elements.server.oninput();
  assert.equal(client.node('.applicationLink bdi').textContent,'https://git.example:8443/work/settings/applications');
  await client.node('.applicationLink').onclick();
  assert.equal(client.calls.at(-1).op,'open-applications');
  assert.equal(client.calls.at(-1).value,'https://git.example:8443/work');
  form.elements.server.value = 'http://git.example';
  form.elements.server.oninput();
  assert.equal(client.node('.applicationLink').hidden,true);
  assert.equal(client.node('.applicationLink bdi').textContent,'');
  form.elements.client.value = 'public-id';
  form.onsubmit({preventDefault(){}});
  await tick();
  assert.match(client.node('#serverError').textContent,/HTTPS/);
  assert.notEqual(client.calls.at(-1).op,'configure');
  form.elements.server.value='https://git.example';
  form.onsubmit({preventDefault(){}});
  await tick();
  const {provider,op,value,base} = client.calls.at(-1);
  assert.deepEqual([provider,op,value,base],['forgejo','configure','https://git.example','public-id']);
  assert.equal(form.elements.client.value,'public-id');
  assert.match(client.node('[role=status]').textContent,/Неверный адрес/);

  const managed = shell(terminal, () => ({connected:true,externalToken:true,managed:true}));
  await managed.open();
  const card = managed.node('.accountList').innerHTML;
  assert.doesNotMatch(card,/data-op="(logout|login|edit)"/);
  assert.match(card,/data-op="whoami"/);

  const added = shell(terminal, ({op}) => op === 'profile' ? {} : 'OK');
  await added.open();
  await added.click({service:'gitlab'});
  await added.click({op:'add'});
  const aliasForm=added.node('form');
  assert.equal(added.node('.accountServer').hidden,true);
  aliasForm.elements.alias.value='My Git Server';
  aliasForm.elements.alias.oninput();
  assert.match(added.node('#aliasError').textContent,/пробелы/);
  await added.click({op:'fix-alias'});
  assert.equal(aliasForm.elements.alias.value,'My-Git-Server');
  assert.equal(added.node('#aliasError').textContent,'');
  aliasForm.elements.alias.value='Work';
  aliasForm.onsubmit({preventDefault(){}});
  await tick();
  const ops=added.calls.filter(a=>a.provider==='gitlab:work').map(a=>a.op);
  assert.deepEqual(ops,['configure','login']);
  await added.click({op:'custom'});
  assert.equal(added.node('.accountServer').hidden,false);
  await added.click({op:'back'});
  assert.equal(aliasForm.hidden,true);
  const checkout={profile:{provider:'gitlab',project:'work/app',explicit:false},bindings:[],events:[]};
  const link=shell(terminal,()=>({connected:true}),checkout);
  link.run(terminal?'repo.path="/work/app"':'state.path="/work/app";state.view="reviews"');
  await link.run('openAccounts()');
  assert.match(link.node('.accountList').innerHTML,/data-profile="gitlab:work"/);
  assert.match(link.node('.accountList').innerHTML,/data-op="bind"/);
  await link.click({op:'bind'},'gitlab:work');
  assert.equal(checkout.bindings[0].provider,'gitlab:work');
  assert.equal(checkout.bindings[0].path,'/work/app');
  assert.equal(link.box.open,false);
  link.dispatchClose();
  assert.equal(checkout.events[0].type,'egit:accounts-changed');
  assert.equal(checkout.events[0].detail.path,'/work/app');
  checkout.profile={provider:'gitlab:work',explicit:true,project:'work/app'};
  await link.run('openAccounts()');
  assert.match(link.node('.accountList').innerHTML,/Снять привязку/);
  await link.click({op:'bind'},'gitlab:work');
  assert.equal(checkout.bindings[1].provider,'');
  const matches = added.run('accountMatchesOrigin');
  assert.ok(matches('https://git.example','git@git.example:org/project.git'));
  assert.ok(matches('https://git.example/root','https://git.example/root/org/name.git'));
  assert.ok(!matches('https://git.example','https://git.example.net/org/name.git'));
  assert.ok(!matches('https://git.example/root','https://git.example/root2/org/name.git'));
}

Promise.all([verify(false),verify(true)])
  .then(() => console.log('EGit accounts - GUI and terminal routes, consent, cancellation and profile OK'))
  .catch(error => { console.error(error); process.exitCode = 1; });
