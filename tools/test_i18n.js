'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ui = path.resolve(__dirname, '../crates/gui/ui');
const read = file => fs.readFileSync(path.join(ui,file), 'utf8');
const sandbox = vm.createContext({
  localStorage:{}, document:{documentElement:{}, addEventListener(){}, querySelectorAll:()=>[]}
});
const run = code => vm.runInContext(code,sandbox);
for (const file of ['i18n.js','lang-ui.js','lang-ops.js','lang-term.js','lang-explorer.js','lang-clone.js','lang-accounts.js','lang-hub.js','lang-library.js','lang-files.js','lang-tags.js','lang-commit.js','lang-audit.js','lang-server-audit.js','lang-history-audit.js']) run(read(file));
const keys = new Map(run('messages'));
const placeholders = text => (text.match(/\{[a-zA-Z0-9_]+\}/g) || []).sort();
for (const [key, values] of keys) {
  assert.equal(values.length,7,key);
  for (const value of values) {
    assert.ok(value.trim(), key);
    assert.deepEqual(placeholders(value),placeholders(values[0]), key + ' ' + value);
    assert.doesNotMatch(value,/\s-\s\{(?:count|total|length)\}/,key);
  }
}
assert.equal(run('uiLanguage()'),'en');
const expected = ['Files: 1','Файлы: 1','文件：1','Dateien: 1','Fichiers : 1','الملفات: 1','Archivos: 1'];
for (const [i,lang] of ['en','ru','zh','de','fr','ar','es'].entries()) {
  sandbox.localStorage.language=lang;
  run('translatePage()');
  assert.equal(sandbox.document.documentElement.dir,lang === 'ar'?'rtl':'ltr');
  assert.equal(run("t('ui.fileCount',{count:1})"),expected[i]);
  assert.ok(run("t('ui.fileCount',{count:'{count}'})").includes('{count}'));
}
sandbox.localStorage.language='unknown';
assert.equal(run('uiLanguage()'),'en');
for (const file of fs.readdirSync(ui).filter(f => /\.(js|html)$/.test(f) && !f.startsWith('lang-'))) {
  const source=read(file);
  for (const [,key] of source.matchAll(/(?:\bt\(\s*|data-i18n(?:-[a-z-]+)?=)["']([\w.]+)["']/g)) {
    assert.ok(keys.has(key),file+' missing '+key);
  }
}
console.log(keys.size+' desktop messages checked in seven languages');

async function checkLanguageChoice() {
  const localStorage = {};
  const sessionStorage = {};
  let choice = 'auto', system = 'de', reloads = 0;
  const context = vm.createContext({
    navigator:{language:'zh-CN'}, localStorage, sessionStorage,
    document:{documentElement:{}, querySelectorAll:()=>[]},
    window:{__TAURI__:{}, location:{reload(){ reloads++; }}},
    async invoke(command,args) {
      if (command === 'language_choice') return choice;
      if (command === 'language') return choice === 'auto' ? system : choice;
      assert.equal(command,'language_save');
      choice = args.lang;
    },
  });
  vm.runInContext(read('i18n.js'), context);
  vm.runInContext(read('lang-ui.js'), context);
  assert.equal(vm.runInContext('uiLanguage()',context), 'zh');
  assert.equal(await context.languageChoice(), 'auto');
  assert.equal(await context.syncLanguage({path:'/example'}), true);
  assert.equal(localStorage.language, 'de');
  assert.equal(JSON.parse(sessionStorage.egitTransfer).path, '/example');
  assert.equal(await context.syncLanguage(), false);
  assert.equal(reloads, 1);
  assert.equal(await context.saveLanguage('de'), false);
  assert.equal(choice, 'de');
  system = 'ar';
  assert.equal(await context.syncLanguage(), false);
  assert.equal(await context.saveLanguage('auto'), true);
  assert.equal(localStorage.language, 'ar');
  assert.equal(await context.languageChoice(), 'auto');
  await assert.rejects(context.saveLanguage('invalid'), /لغة غير مدعومة/);
  assert.equal(choice, 'auto');
  delete context.window.__TAURI__;
  assert.equal(await context.syncLanguage(), true);
  assert.equal(localStorage.language, 'zh');
  context.navigator.language = 'ja-JP';
  assert.equal(await context.syncLanguage(), true);
  assert.equal(localStorage.language, 'en');
}
checkLanguageChoice().then(() => console.log('System language, explicit overrides and session transfer passed'));
