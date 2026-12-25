'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.resolve(__dirname, '../crates/gui', file), 'utf8');

function element() {
  return {
    handlers: {}, dataset: {},
    addEventListener(name, fn) { this.handlers[name] = fn; },
    setAttribute(name, value) { this[name] = value; },
  };
}

async function check() {
  const config = JSON.parse(read('tauri.conf.json')).app.windows[0];
  assert.equal(config.decorations, false);
  assert.equal(config.resizable, true);
  assert.equal(config.visible, false);
  assert.equal(config.backgroundColor, read('ui/desktop.css').match(/--bg:\s*(#[\da-f]+)/i)[1]);
  assert.ok(!config.fullscreen);
  for (const page of ['index.html', 'terminal.html']) {
    const html = read('ui/' + page);
    assert.match(html, /<header[^>]*>[^]*?class="windowControls"[^]*?<\/header>/);
    assert.match(html, /src="window-controls.js"/);
    assert.match(html, /href="window-controls.css"/);
  }
  const header = element(), controls = element(), window = element();
  const buttons = new Map();
  header.querySelector = () => controls;
  controls.querySelector = selector => {
    const key = selector.match(/data-window="(\w+)"/)[1];
    if (!buttons.has(key)) buttons.set(key, {...element(), dataset:{window:key}});
    return buttons.get(key);
  };
  const actions = [];
  let maximized = true;
  let refresh;
  vm.runInNewContext(read('ui/explorer-icons.js') + '\n' + read('ui/window-controls.js'), {
    document: {querySelector: () => header}, window,
    t: key => key, clearTimeout() {}, setTimeout(fn) { refresh = fn; },
    async invoke(command, {action}) {
      assert.equal(command, 'window_control');
      actions.push(action);
      if (action === 'toggle') maximized = !maximized;
      return maximized;
    },
  });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush();
  const toggle = buttons.get('toggle');
  assert.equal(toggle['aria-label'], 'window.restore');
  const press = (detail, interactive = false, button = 0) =>
    header.handlers.mousedown({detail, button, target:{closest: () => interactive}, preventDefault() {}});
  press(1, true);
  press(2, true);
  press(1, false, 2);
  assert.deepEqual(actions, ['state']);
  press(1);
  press(2);
  await flush();
  assert.equal(toggle.title, 'window.maximize');
  maximized = true;
  window.handlers.resize();
  refresh();
  await flush();
  assert.equal(toggle.dataset.maximized, 'true');
  for (const key of ['toggle', 'minimize', 'close']) {
    assert.ok(controls.innerHTML.includes('data-window="' + key + '"'));
    controls.handlers.click({target:{closest: () => buttons.get(key)}});
  }
  await flush();
  assert.deepEqual(actions, ['state', 'drag', 'toggle', 'state', 'toggle', 'minimize', 'close']);
  console.log('Both title bars, native actions and restore state passed');
}

check().catch(error => { console.error(error); process.exitCode = 1; });
