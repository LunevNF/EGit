'use strict';
// Execute the real entry scripts and account handlers. No browser or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../crates/gui/ui', file), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function shell(terminal, respond) {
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
      focus(){}, reset(){}, elements: [{},{}],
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
    addEventListener(){}, TextEncoder, TextDecoder, innerWidth: 1366, localStorage: {language:'ru'}, sessionStorage: {removeItem(){}}, setInterval(){},
    document: {body:node('body'),documentElement:node('html'),querySelector:node,
      querySelectorAll:()=>[],addEventListener(){}},
    __TAURI__: {core: {invoke: async (cmd, args) => {
      if (cmd === 'window_control' && args.action === 'state') return false;
      assert.equal(cmd, 'hosting');
      assert.equal(args.project, '');
      calls.push(args);
      if (args.op === 'profile') return JSON.stringify({
        host: 'https://git.example', configured: true, managed: false, connected: false, externalToken:false,
        ...respond(args),
      });
      return respond(args);
    }}},
  });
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
    assert.match(box.innerHTML, /data-op="login"/);
    assert.equal(providers[0]['aria-pressed'], 'true');
  }
  const click = async dataset => { node('.accounts').onclick({target:{dataset}}); await tick(); };
  return {run,open,node,click,calls,box,dispatchClose: () => [...handlers].forEach(cb => cb())};
}

async function verify(terminal) {
  let deny;
  const auth = shell(terminal, ({op}) => {
    if (op === 'login') return 'Код GitHub - AAAA-BBBB';
    if (op === 'oauth-wait') return new Promise((_,reject) => { deny = reject; });
    if (op === 'oauth-cancel') deny('Вход отменён');
  });
  await auth.open();
  assert.match(auth.node('.scope').textContent,/repo/);
  auth.dispatchClose(); // delayed close from the previous command palette
  await auth.click({op:'login'});
  assert.match(auth.node('[role=status]').textContent,/AAAA-BBBB/);
  assert.equal(auth.node('[data-op="cancel"]').hidden,false);
  auth.box.close();
  auth.dispatchClose();
  await tick();
  assert.deepEqual(auth.calls.map(a=>a.op),['profile','login','oauth-wait','oauth-cancel']);

  let finish;
  const late = shell(terminal, ({op}) => {
    if (op === 'login') return new Promise(resolve => { finish = resolve; });
  });
  await late.open();
  await late.click({op:'login'});
  await late.click({op:'cancel'});
  finish('Код GitHub - LATE-CODE');
  await tick();
  assert.deepEqual(late.calls.map(a=>a.op),['profile','login','oauth-cancel','profile']);
  assert.match(late.node('[role=status]').textContent,/отменён/);

  let connected = false;
  const client = shell(terminal, ({op,provider}) => {
    if (op === 'profile') return {configured: provider !== 'forgejo', connected};
    if (op === 'login') connected = true;
    if (op === 'logout') connected = false;
    if (op === 'configure') throw Error('Неверный адрес');
    return op === 'whoami' ? 'test-user' : 'OK';
  });
  if (terminal) await client.run('run("server")');
  else await client.open();
  await client.click({service:'gitlab'});
  assert.match(client.node('.scope').textContent,/API/);
  await client.click({op:'login'});
  assert.equal(client.node('[data-op="logout"]').hidden,false);
  await client.click({op:'whoami'});
  assert.equal(client.node('[role=status]').textContent,'test-user');
  await client.click({op:'logout'});
  assert.equal(client.node('[data-op="login"]').hidden,false);
  assert.deepEqual(client.calls.filter(a=>a.op !== 'profile').map(a=>a.op),['login','whoami','logout']);
  await client.click({service:'forgejo'});
  assert.equal(client.node('details').open,true);
  const form = client.node('form');
  form.elements[0].value = 'http://git.example';
  form.elements[1].value = 'public-id';
  form.onsubmit({preventDefault(){}});
  await tick();
  const {provider,op,value,base} = client.calls.at(-1);
  assert.deepEqual([provider,op,value,base],['forgejo','configure','http://git.example','public-id']);
  assert.equal(form.elements[1].value,'public-id');
  assert.match(client.node('[role=status]').textContent,/Неверный адрес/);

  const managed = shell(terminal, () => ({connected:true,externalToken:true,managed:true}));
  await managed.open();
  for (const selector of ['details','[data-op="logout"]','[data-op="login"]']) {
    assert.equal(managed.node(selector).hidden,true);
  }
  assert.equal(managed.node('[data-op="whoami"]').hidden,false);
}

Promise.all([verify(false),verify(true)])
  .then(() => console.log('EGit accounts - GUI and terminal routes, consent, cancellation and profile OK'))
  .catch(error => { console.error(error); process.exitCode = 1; });
