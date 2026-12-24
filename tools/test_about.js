'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '../crates/gui/ui', file), 'utf8');

async function checkAbout() {
  for (const page of ['index.html', 'terminal.html']) {
    assert.match(read(page), /button [^>]*data-about[^>]*aria-haspopup="dialog"/);
    assert.match(read(page), /src="about.js"/);
    assert.match(read(page), /href="about.css"/);
  }
  assert.match(read('preferences.js'), /button [^>]*data-about/);

  const calls = [];
  let click, active, copied, selected;
  const controls = new Map();
  const panel = {
    setAttribute() {},
    querySelector(selector) {
      if (!controls.has(selector)) controls.set(selector, {focus() { active = selector; }});
      return controls.get(selector);
    },
    showModal() { this.open = true; },
    close() { this.open = false; this.onclose(); },
    remove() { this.removed = true; },
  };
  const trigger = {isConnected: true, focus() { active = 'trigger'; }};
  const sandbox = vm.createContext({
    localStorage: {language:'ru'},
    navigator: {clipboard: {async writeText(text) { copied = text; }}},
    window: { getSelection: () => ({removeAllRanges() {}, addRange(range) { selected = range.node; }}) },
    document: {
      body: {append(node) { assert.equal(node, panel); }},
      addEventListener(name, handler) { if (name === 'click') click = handler; },
      querySelector() { return panel.open ? panel : null; },
      createElement(tag) { assert.equal(tag, 'dialog'); return panel; },
      createRange: () => ({selectNodeContents(node) { this.node = node; }}),
    },
    async invoke(command, args) {
      calls.push(command);
      assert.equal(args, undefined);
      if (command === 'open_telegram') throw new Error('test failure');
      assert.equal(command, 'app_version');
      return '9.8.7-beta';
    },
  });
  for (const file of ['i18n.js', 'lang-ui.js', 'explorer-icons.js', 'about.js']) vm.runInContext(read(file), sandbox);
  const event = {target:{closest: () => trigger}};
  click(event);
  click(event);
  await Promise.resolve();
  assert.equal(panel.open, true);
  assert.match(panel.innerHTML, /LunevNF/);
  assert.match(panel.innerHTML, /https:\/\/t\.me\/LNF777/);
  assert.match(panel.innerHTML, /usdt-erc20\.png/);
  assert.match(panel.innerHTML, /Ethereum \(ERC-20\)/);
  assert.equal(controls.get('.about-version').textContent, 'Версия 9.8.7-beta');
  await controls.get('.about-copy').onclick();
  assert.equal(copied, '0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31');
  assert.ok(panel.innerHTML.includes('С заботой из России'));
  assert.ok(panel.innerHTML.includes('Тебе понравился EGit? Ты можешь поддержать автора донатом :)'));
  const project = file => fs.readFileSync(path.join(__dirname, '..', file));
  const readme = project('README.md').toString();
  for (const phrase of ['С заботой из России', 'Made with care in Russia', copied, 'https://t.me/LNF777']) {
    assert.ok(readme.includes(phrase), phrase);
  }
  const qr = project('crates/gui/ui/usdt-erc20.png');
  assert.deepEqual(project('docs/media/usdt-erc20.png'), qr);
  assert.equal(require('node:crypto').createHash('sha256').update(qr).digest('hex'),
    '0435e15e31a193edf78c8f6007ad24da81702422ba399e818987038c908f3007');
  assert.ok(panel.innerHTML.includes(copied));
  assert.equal(controls.get('[role=status]').textContent, 'Адрес скопирован');
  delete sandbox.navigator.clipboard;
  await controls.get('.about-copy').onclick();
  assert.equal(selected, controls.get('code'));
  assert.match(controls.get('[role=status]').textContent, /Ctrl\+C/);
  let prevented = false;
  await controls.get('a').onclick({preventDefault() { prevented = true; }});
  assert.equal(prevented, true);
  assert.deepEqual(calls, ['app_version', 'open_telegram']);
  assert.match(controls.get('[role=alert]').textContent, /Telegram/);
  controls.get('.about-close').onclick();
  assert.equal(active, 'trigger');
  assert.equal(panel.removed, true);
}

checkAbout().then(() => console.log('About dialog, fixed Telegram target, clipboard and focus restoration passed'));
