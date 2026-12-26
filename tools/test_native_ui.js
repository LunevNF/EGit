// Pure renderer and contract tests. No browser, filesystem mutations or Git writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ui = path.join(__dirname, '../crates/gui/ui');
const read = (file) => fs.readFileSync(path.join(ui, file), 'utf8');
const header = {
  dataset: {}, addEventListener() {}, setAttribute() {},
  querySelector() { return this; },
};
const sandbox = vm.createContext({
  TextEncoder,
  TextDecoder,
  window: { addEventListener() {}, __TAURI__: {core: {invoke: async () => false}} },
  innerWidth: 1366,
  localStorage: {language:'ru'},
  document: {
    documentElement: {dataset:{}},
    querySelectorAll: () => [],
    querySelector: selector => selector === 'body > header' ? header : null,
    addEventListener() {},
  },
});
const sources = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const host = read('../src/main.rs');
for (const file of sources) {
  const script = new vm.Script(read(file).replace(/^start\(\).catch\(failure\);/m, ''), { filename: file });
  script.runInContext(sandbox);
  for (const [, name] of read(file).matchAll(/(?:invoke|mutate)\('([a-z_]+)'/g)) {
    assert.match(host, new RegExp('\\b' + name + '\\b'), name);
  }
}
require('./test_design_system');
{
const originalQuery = sandbox.document.querySelector;
const sourceStyle = {}, smaller = {dataset:{}}, larger = {dataset:{}};
sandbox.document.querySelector = s => s.includes('zoomOutCode') ? smaller : larger;
sandbox.document.elementFromPoint = () => null;
const zoomCanvas = {scrollLeft:50,scrollTop:35,querySelector:s => {
  assert.equal(s,'.source');
  return {style:sourceStyle};
},getBoundingClientRect:()=>({left:0,top:0})};
assert.equal(sandbox.codeSize(),80);
sandbox.localStorage.diffZoom = 'bad';
assert.equal(sandbox.codeSize(),80);
sandbox.zoomCode(zoomCanvas,1);
assert.equal(sourceStyle.fontSize,'90%');
assert.equal(sandbox.codeSize(),90);
sandbox.zoomCode(zoomCanvas,-1);
assert.equal(sourceStyle.fontSize,'80%');
sandbox.setEditorOption('inline');
sandbox.setEditorOption('wrap');
sandbox.setEditorOption('focus');
assert.deepEqual({...sandbox.readEditorOptions()},{layout:'inline',wrap:false,focus:true});
sandbox.setEditorOption('split');
sandbox.setEditorOption('wrap');
sandbox.setEditorOption('focus');
assert.deepEqual({...sandbox.readEditorOptions()},{layout:'split',wrap:true,focus:false});
for (const key of ['diffLayout','diffWrap','diffFocus']) delete sandbox.localStorage[key];
for(let n=0;n<16;n++) sandbox.zoomCode(zoomCanvas,-1);
assert.equal(smaller.disabled,true);
assert.equal(larger.disabled,false);
for(let n=0;n<16;n++) sandbox.zoomCode(zoomCanvas,1);
assert.equal(larger.disabled,true);
assert.equal(smaller.disabled,false);
delete sandbox.localStorage.diffZoom;
sandbox.document.querySelector = originalQuery;
delete sandbox.document.elementFromPoint;
}

sandbox.localStorage.language = 'ar';
assert.doesNotMatch(sandbox.shortCommitDate('2026-12-24'), /[\u200e\u200f\u061c]/);
sandbox.localStorage.language = 'ru';
assert.equal(sandbox.shortCommitDate('2026-12-24T05:04:03'), '24.12.26 05:04:03');
assert.equal(sandbox.shortCommitDate('2026-12-24'), '24.12.26');
assert.equal(sandbox.shortCommitDate('2026-12-24T05:04:03+05:30'), sandbox.shortCommitDate('2026-12-23T23:34:03Z'));
assert.equal(
  read('setup.css').replaceAll('\r\n', '\n'),
  read('../../../prototype/setup.css').replaceAll('\r\n', '\n'),
);
const patch = [
  'diff --git a/a b/a',
  'index abc..def 100644',
  '--- a/a',
  '+++ b/a',
  '@@ -1 +1 @@',
  '-old',
  '+<script>',
  '@@ -12 +12 @@',
  '-end',
  '+new',
  '',
].join('\n');
const files = sandbox.parsePatch(patch);
assert.equal(files[0].path, 'a');
assert.equal(files[0].editable, true);
assert.equal(files[0].added, 2);
assert.equal(files[0].removed, 2);
assert.equal(files[0].blocks, 2);
assert.equal(sandbox.parsePatch(patch + patch).length, 2);
for (const split of [true, false]) {
  const rendered = sandbox.renderPatch(files[0], split);
  assert.match(rendered, /&#60;script&#62;/);
  assert.equal((rendered.match(/class="line"/g) || []).length, split ? 2 : 4);
  assert.match(rendered, /<i>12<\/i>/);
}
const replacement = patch.replace('-old\n+<script>', '-old1\n-old2\n+fresh1\n+fresh2');
const inline = sandbox.renderPatch(sandbox.parsePatch(replacement)[0], false);
assert.match(inline, /old1.*old2.*fresh1.*fresh2/s, 'Unified diff must preserve Git line order');
const tricky = patch.replace('+<script>', '+a\rdiff --git a/x b/x\u2028diff --git a/y b/y');
assert.equal(sandbox.parsePatch(tricky).length, 1);
assert.equal(sandbox.parsePatch(tricky)[0].raw, tricky);
const binary = 'diff --git "a/\\320\\260.png" "b/\\320\\260.png"\nBinary files differ\n';
assert.equal(sandbox.parsePatch(binary)[0].path, 'а.png');
assert.equal(sandbox.parsePatch(patch.replace('--- a/a', '--- /dev/null'))[0].created, true);
assert.equal(sandbox.parsePatch(patch.replace('+++ b/a', '+++ /dev/null'))[0].deleted, true);
const blame = sandbox.formatBlame('^a123 (<x> 2026-01-01 1) <code>', 1);
assert.ok(blame.includes('&#60;x&#62;') && blame.includes('&#60;code&#62;'));
const rows = [
  { hash: 'a', lane: 0, parents: ['b', 'c'] },
  { hash: 'b', lane: 1, parents: [] },
  { hash: 'c', lane: 7, parents: [] },
];
assert.match(sandbox.rails(rows)[0], /height="22"/);
assert.match(sandbox.rails(rows)[0], /C13 17/);
sandbox.localStorage.historyDensity = 'original';
sandbox.applyHistoryDensity();
assert.match(sandbox.rails(rows)[0], /C13 38/);
delete sandbox.localStorage.historyDensity;
sandbox.applyHistoryDensity();
assert.ok(!sandbox.rails(rows).join('').includes('undefined'));
assert.equal(sandbox.ancestors(rows, 'a').size, 3);
assert.equal(sandbox.matches({ name: 'SDK', path: 'x', branch: 'release' }, 'sdk release'), true);
const partial = sandbox.workingRows([{ path: 'a', index: 'M', worktree: 'M' }]);
assert.equal(partial.length, 2);
assert.ok(partial[1].partial);
for (const code of ['UU','AA','DD','AU','UA','DU','UD']) {
  const rows = sandbox.workingRows([{path:'a',index:code[0],worktree:code[1]}]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].mode, 'worktree');
  assert.ok(rows[0].conflict);
}
assert.equal(sandbox.parsePatch('diff --git a/old b/new\nrename from old\nrename to new\n')[0].path,'new');
assert.equal(sandbox.parsePatch('diff --git a/a b/b\n--- a/a\n+++ b/b\n@@ -1 +1 @@\n-a\n+b\n')[0].path,'b');
for (const view of ['changes','stage','unstage','new','history','blame','head','projects','dirty','compare']) {
  const route = sandbox.window.shouldOpenConsole;
  assert.equal(route({view,shell:'console'}),true);
  assert.equal(route({view,shell:'gui'}),false);
  assert.equal(route({view,shell:'console'},'return'),false);
}
async function verifyQuietStaging() {
  const run = text => vm.runInContext(text, sandbox);
  const { lock, openRepo, invoke, message, failure } = sandbox;
  const notices = [], errors = [], writes = [], refreshes = [];
  try {
    sandbox.lock = busy => run('pending = ' + busy);
    sandbox.openRepo = async (path, initial, options) => refreshes.push(options.view);
    sandbox.message = note => notices.push(note);
    sandbox.failure = error => errors.push(error.message);
    sandbox.invoke = async (command, args) => writes.push([command, args.file, args.staged]);
    run("state = {path:'/repo', working:[{path:'a'}], currentFiles:new Map(), conflicts:new Set(), log:[]}");
    for (let i = 0; i < 100; i++) {
      run("state.working[0].mode = '" + (i % 2 ? 'staged' : 'worktree') + "'");
      await sandbox.stageRow(0);
      assert.deepEqual(writes[i], ['stage', 'a', i % 2 === 0]);
    }
    assert.deepEqual(notices, []);
    assert.equal(run('state.log.length'), 100);
    assert.deepEqual(refreshes, Array(100).fill('changes'));
    await sandbox.mutate('commit', {path:'/repo'}, 'OK', 'history');
    assert.deepEqual(notices, []);
    assert.equal(run('state.log[0]'),'OK');
    sandbox.invoke = async () => { throw Error('index.lock'); };
    await sandbox.stageRow(0);
    assert.deepEqual(errors, ['index.lock']);
    assert.equal(run('pending'), false);
  } finally {
    Object.assign(sandbox, { lock, openRepo, invoke, message, failure });
  }
}
async function verifyPendingRead() {
  let release;
  let redraws = 0;
  sandbox.invoke = () => new Promise(resolve => { release = resolve; });
  sandbox.openEditor = () => { redraws++; };
  const run = text => vm.runInContext(text, sandbox);
  run("state = { path: '/first', view: 'changes', working: [{path:'a'}], file: 0 }");
  const pending = run('readFile(state.working[0])');
  await run("revision++; readFile(state.working[0])");
  release(patch);
  await pending;
  assert.equal(redraws, 1, 'Reopening a loading file must not leave the editor stuck');
  const stale = run('readFile(state.working[0])');
  run("state = { path: '/other', view: 'changes', working: [{path:'a'}], file: 0 }");
  release(patch);
  await stale;
  assert.equal(redraws, 1, 'A stale reply must not replace the new project');
  const calls = [];
  sandbox.invoke = async (command, args) => calls.push({command, ...args});
  const batch = Array.from({length:22}, (_,i) => ({path:'a ' + i}));
  await assert.rejects(sandbox.stageFiles('/first', [...batch, {conflict: true}], true), /конфликты/);
  assert.equal(calls.length, 0);
  await sandbox.stageFiles('/first', batch, true);
  assert.deepEqual(calls, [{command:'stage_files', path:'/first', files:batch.map(r=>r.path), staged:true}]);
  sandbox.invoke = async () => { throw Error('index.lock'); };
  await assert.rejects(sandbox.stageFiles('/first', batch, false), /index.lock/);
}
async function verifyLazyDiff() {
  const run = text => vm.runInContext(text, sandbox);
  const files = sandbox.workingRows([
    { path: 'a', index: 'M', worktree: 'M' },
    { path: 'old', index: 'D', worktree: ' ' },
    { path: 'new', index: 'A', worktree: 'M' },
    { path: 'untracked', index: '?', worktree: '?' },
  ]);
  sandbox.testRows = files;
  run("state = { path: '/repo', view: 'changes', file: 1, working: testRows, log: [] }");
  let reading;
  const requests = [];
  sandbox.openEditor = () => {
    const row = run('state.working[state.file]');
    if (row.raw === undefined) reading = sandbox.readFile(row);
  };
  sandbox.invoke = async (command, args) => {
    assert.equal(args.path, '/repo');
    if (command === 'diff') {
      requests.push([args.file, args.mode]);
      return patch;
    }
    assert.equal(command, 'working_stats');
    requests.push([command, args.staged]);
    return args.staged ? [['a', 123, 123], ['old', 0, 3], ['new', 3, 0]] :
      [['a', 5, 1], ['new', 9, 7]];
  };
  sandbox.workingDiff();
  assert.deepEqual(requests, [['a', 'staged']], 'First frame only requests the chosen side');
  await reading;
  await new Promise(setImmediate);
  assert.deepEqual(requests.slice(1), [['working_stats', false], ['working_stats', true]]);
  assert.equal(files[1].added, 2, 'Patch counts take precedence over stats');
  assert.equal(files[0].added, 5);
  assert.equal(files[2].removed, 3);
  assert.equal(files[3].added, 9);
  assert.equal(files[4].added, 3);
  assert.equal(files[5].added, undefined);
  assert.equal(files[0].raw, undefined);
  run('state.file = 0; workingDiff()');
  await reading;
  assert.deepEqual(requests.slice(3), [['a', 'worktree']]);
  run('state.file = 1; workingDiff()');
  assert.equal(requests.length, 4, 'Revisit uses cached patch and statistics');

  let finish;
  sandbox.invoke = () => new Promise(resolve => { finish = resolve; });
  const stale = run("state.working = [{path:'a',mode:'worktree'}]; loadWorkingStats()");
  run("state.working = [{path:'a',mode:'worktree'}]");
  finish([['a', 900, 0]]);
  await stale;
  assert.equal(run('state.working[0].added'), undefined);
  sandbox.invoke = async () => { throw Error('stats unavailable'); };
  await sandbox.loadWorkingStats();
  assert.match(run('state.log[0]'), /stats unavailable/);
  assert.equal(run('state.working[0].error'), undefined);
}
async function verifyHistoryNavigation() {
  const parallel = [
    {by:'Z', title:'Change 2', hash:'a', date:'2026-01-03T08:30:01+03:00'},
    {by:'A', title:'Change 11', hash:'b', date:'2026-01-03T05:30:02Z'},
  ];
  for (const [key,desc,first] of [['by',false,'b'],['title',false,'a'],['hash',true,'b'],['date',false,'a'],['date',true,'b']]) {
    const rows = parallel.slice();
    sandbox.sortCommits(rows,{key,desc});
    assert.equal(rows[0].hash,first);
    assert.equal(parallel[0].hash,'a');
  }
  const run = text => vm.runInContext(text, sandbox);
  const a = '1'.repeat(40);
  const b = '2'.repeat(40);
  const requests = [];
  sandbox.invoke = (command, args) => new Promise((resolve, reject) => {
    requests.push({ command, args, resolve, reject });
  });
  sandbox.render = view => run(`state.view = '${view}'`);
  run("state = { path: '/first', view: 'history', historyFile: '', file: 5 }");
  const current = run('state');
  current.status = {files:[{path:'both.rs',index:'M',worktree:'M'}]};
  assert.match(sandbox.workingRow(), /data-do="changes"/);
  assert.match(sandbox.workingRow(), /Файлы: 1/);
  assert.doesNotMatch(sandbox.workingRow(), /data-do="pin:/);
  for (const key of ['filter','scope','historyFile']) {
    current[key] = 'filtered';
    assert.equal(sandbox.workingRow(), '');
    current[key] = '';
  }
  current.status.files = [];
  assert.equal(sandbox.workingRow(), '');
  current.commits = [{hash:a,title:'Parent',refs:'main'},{hash:b,title:'Selected',refs:'origin/topic'}];
  run('state').pair = [a, b];
  const count = sandbox.pairFiles(a, b);
  const opening = sandbox.openPair();
  assert.equal(requests.length, 1, 'Count and editor share a pending comparison');
  run('detailToken++');
  requests[0].resolve(patch);
  await Promise.all([count, opening]);
  assert.equal(run('state.view'), 'pair', 'Refreshing details does not cancel opening the editor');
  assert.equal(run('state.beforePair'), 5);
  run('patches = state.snapshot.files');
  const failed = sandbox.openPair(true);
  assert.equal(requests[1].args.a, b);
  assert.equal(requests[1].args.b, a);
  requests[1].reject(Error('Comparison failed'));
  await assert.rejects(failed, /Comparison failed/);
  assert.equal(run('state.pair[0]'), a, 'Failed reversal must leave the visible order intact');
  const reversed = sandbox.openPair(true);
  requests[2].resolve(patch.replaceAll('/a', '/other') + patch);
  await reversed;
  assert.equal(run('state.snapshot.a'), b);
  assert.equal(run('state.file'), 1, 'Reversal restores the same file even when its index changed');
  run("state.view = 'history'; state.historyFile = 'other'");
  const filtered = sandbox.openPair();
  assert.equal(requests[3].args.file, 'other');
  run('state.pair = []');
  requests[3].resolve(patch);
  await filtered;
  assert.equal(run('state.view'), 'history', 'Clearing A/B cancels pending navigation');
  const old = run('loadPaths(revision)');
  const latest = run('loadPaths(++revision)');
  requests[4].resolve(a + '\nold');
  await old;
  assert.equal(run('state.paths'), undefined);
  assert.equal(run('state.searchBusy === revision'), true);
  requests[5].resolve(b + '\nnew');
  await latest;
  assert.equal(run('state.paths').get(b)[0], 'new');
}
async function verifyMergePreview() {
  const head = 'a'.repeat(40), base = 'b'.repeat(40);
  const calls = [];
  let response = { head, base, clean: true, files: [] };
  sandbox.invoke = async (command, args) => {
    if (command === 'hosting') {
      assert.equal(args.op, 'reviews');
      return JSON.stringify([{ number: 10, to: 'main', from: 'feature', sha: head }]);
    }
    assert.equal(command, 'action');
    assert.equal(args.op, 'merge-preview');
    calls.push(JSON.parse(args.value));
    return JSON.stringify(response);
  };
  const report = await sandbox.previewMerge('/repo', 'HEAD', 'refs/heads/feature');
  assert.ok(report.clean);
  assert.deepEqual(calls.pop(), { base: 'HEAD', head: 'refs/heads/feature', remote: false });
  const request = { op: 'merge', project: 'demo/test', provider: 'github', head: '10', value: head };
  assert.ok((await sandbox.previewRequest('/repo', request)).clean);
  assert.deepEqual(calls.pop(), { base: 'main', head: 'feature', remote: true });
  response.head = base;
  assert.equal((await sandbox.previewRequest('/repo', request)).clean, false, 'Stale origin must not pass');
  response = { head, base, clean: false, files: ['src/change.js'] };
  const conflict = await sandbox.previewRequest('/repo', {op:'create', head:'release', base:'main'});
  assert.deepEqual(calls.pop(), { base:'main', head:'release', remote:true });
  assert.equal(conflict.clean, false);
  assert.match(conflict.text, /src\/change\.js/);
  sandbox.dialog = async (_, detail, label) => {
    assert.match(detail, /src\/change\.js/);
    assert.match(label, /несмотря на риск/);
    return false;
  };
  sandbox.lock = () => {};
  vm.runInContext("state = { path:'/repo', branch:'release/1', status: {branch:'release/1'} }", sandbox);
  await sandbox.perform('merge', 'feature');
  assert.deepEqual(calls.pop(), { base:'HEAD', head:'refs/heads/feature', remote:false });
  await sandbox.perform('finish');
  assert.deepEqual(calls.slice(-2).map(check => check.base), ['refs/heads/main', 'refs/heads/develop']);
  sandbox.invoke = async () => { throw Error('missing origin'); };
  const unavailable = await sandbox.previewMerge('/repo', 'main', 'branch', true);
  assert.equal(unavailable.clean, false);
  assert.match(unavailable.text, /missing origin/);
}
const firstConflict = '<<<<<<< HEAD\nours\n||||||| parent\nbase\n=======\ntheirs\n>>>>>>> other\n';
const secondConflict = '<<<<<<<< local\n========\nadded\n>>>>>>>> remote';
const conflicted = 'custom\n' + firstConflict + 'keep\n' + secondConflict;
const blocks = sandbox.conflictBlocks(conflicted, 8);
assert.equal(blocks.length, 2);
assert.equal(sandbox.chooseBlock(conflicted, blocks[0], 'both'), 'custom\nours\ntheirs\nkeep\n' + secondConflict);
assert.equal(sandbox.chooseBlock(conflicted, blocks[1], 'ours'), 'custom\n' + firstConflict + 'keep\n');
assert.equal(sandbox.conflictBlocks('<<<<<<< HEAD\n' + firstConflict).length, 0);
assert.equal(sandbox.conflictBlocks('<<<<<<< HEAD\nnot resolved').length, 0);
const shortMarkers = '<<< HEAD\na\n===\nb\n>>> other\n';
assert.equal(sandbox.conflictBlocks(shortMarkers).length, 0);
assert.equal(sandbox.conflictBlocks(shortMarkers, 3).length, 1);
assert.equal(sandbox.resolutionText('a\r\nb\r\n', 'x\ny\n'), 'x\r\ny\r\n');
assert.equal(sandbox.resolutionText('a\nb', 'x\ny'), 'x\ny');
assert.throws(() => sandbox.resolutionText('a\r\nb\n', 'x\ny'), /окончания строк/);
async function verifyGitSettings() {
  const fields = {};
  const querySelector = key => fields[key] ||= {value:'',textContent:'',setAttribute(k,v){this[k]=v;},focus(){},scrollIntoView(){}};
  const panel = {querySelector};
  const save = {};
  const input = querySelector('#git-path');
  const current = querySelector('#git-current');
  const status = querySelector('#git-status');
  const calls = [];
  let info = {source:'auto',path:'/usr/bin/git',version:'2.45.0'};
  let picked = null;
  sandbox.invoke = async (cmd, params) => {
    calls.push([cmd,params?.path]);
    if (cmd === 'git_info') {
      if (typeof info === 'string') throw Error(info);
      return info;
    }
    if (cmd === 'choose_git') return picked;
    if (params.path === 'missing') throw Error('Абсолютный путь');
    return {path:params.path || '/usr/bin/git',source:params.path ? 'custom' : 'auto',version:'2.45.0'};
  };
  const git = sandbox.gitPreferences(panel, save);
  await git.load();
  assert.equal(current.textContent,'2.45.0');
  assert.equal(querySelector('#git-source').textContent,'Автоматический поиск');
  assert.equal(querySelector('#git-location').textContent,info.path);
  assert.equal(querySelector('.pStatus').hidden,false);
  querySelector('#git-editor').hidden = true;
  querySelector('#git-edit').onclick();
  assert.equal(querySelector('#git-editor').hidden,false);
  assert.equal(input.value,'');
  await querySelector('#git-browse').onclick();
  await git.save();
  assert.deepEqual(calls.map(c => c[0]),['git_info','choose_git']);
  input.value = 'missing';
  input.oninput();
  await querySelector('#git-check').onclick();
  assert.match(querySelector('[role=alert]').textContent,/Абсолютный путь/);
  assert.equal(querySelector('.pStatus').hidden,true);
  await assert.rejects(git.save(),/Абсолютный путь/);
  assert.equal(save.disabled,false);
  picked = 'D:/Program Files/Git/cmd/git.exe';
  await querySelector('#git-browse').onclick();
  await querySelector('#git-check').onclick();
  assert.equal(input.value,picked);
  assert.equal(querySelector('.pStatus').hidden,false);
  assert.equal(querySelector('#git-location').textContent,picked);
  assert.equal(querySelector('[role=alert]').hidden,true);
  assert.match(status.textContent,/Проверено/);
  assert.deepEqual(calls.at(-1),['git_check',picked]);
  assert.equal(await git.save(),true);
  assert.deepEqual(calls.at(-1),['git_save',picked]);
  await querySelector('#git-auto').onclick();
  assert.deepEqual(calls.at(-1),['git_check','']);
  await git.save();
  assert.deepEqual(calls.at(-1),['git_save','']);
  for (info of ['Git не найден','Ошибка EGIT_GIT',{source:'env',path:'/opt/git',version:'2.52'}]) {
    const prefs = sandbox.gitPreferences(panel, save);
    await prefs.load();
    assert.equal(querySelector('fieldset').disabled,info !== 'Git не найден');
    if (prefs.locked) {
      input.oninput();
      await prefs.save();
      assert.equal(calls.at(-1)[0],'git_info');
    } else {
      await querySelector('#git-browse').onclick();
      await prefs.save();
      assert.deepEqual(calls.at(-1),['git_save',picked]);
    }
  }
}
function verifyFileLayouts() {
  const run = text => vm.runInContext(text, sandbox);
  run(`
    state = {file:299, staged:new Set([299]), collapsed:new Set(['src'])};
    patches = Array.from({length:300}, (_, i) => ({
      path: 'src/' + (i % 2 ? 'deep/<folder>' : 'other') + '/same.rs',
      partial: i === 297 || i === 299, mode:i === 299 ? 'staged' : 'worktree'
    }));
  `);
  const render = () => run('fileList(patches.map((_, i) => i), true)');
  const flat = render();
  assert.equal(flat.order.length, 300);
  assert.equal((flat.html.match(/class="indexed"/g) || []).length, 1, 'Mark only the staged side of a partial file');
  assert.equal(flat.order[299], 299);
  assert.match(flat.html, /<small class="ell" dir="auto">src\/deep\/&#60;folder&#62;<\/small>/);
  assert.doesNotMatch(flat.html, /<details/);
  sandbox.localStorage.fileLayout = 'tree';
  const tree = render();
  assert.equal(new Set(tree.order).size, 300);
  assert.equal(tree.order[1], 2);
  assert.match(tree.html, /data-folder="src" open/);
  assert.match(tree.html, /data-depth="3" class="item selected">\s*<input [^>]+data-pick="299"/);
  assert.equal(tree.html.match(/data-pick=/g).length, 300);
  assert.equal(tree.html.match(/data-folder="src\/deep"/g).length, 1);
  assert.doesNotMatch(tree.html, /<folder>|class="fileLabel"[^>]*>[^<]*<small class="ell"/);
  assert.ok(tree.html.includes('data-do="file:297"'));
  delete sandbox.localStorage.fileLayout;
}

async function verifyAssistantHint() {
  const calls = [];
  sandbox.notify = text => calls.push(text);
  vm.runInContext("message = notify; state.view = 'catalog'; state.path = '';",sandbox);
  sandbox.invoke = async (command, args) => {
    assert.equal(command, 'action');
    assert.equal(args.op, 'ai-server');
    throw new Error('EGIT_AI_URL');
  };
  await sandbox.ai();
  assert.match(calls.pop(), /EGIT_AI_URL/);
  sandbox.invoke = async () => 'https://example.test';
  await sandbox.ai();
  assert.equal(calls.pop(),sandbox.t('catalog.openFirst'));
  vm.runInContext("state.view = 'changes'; state.path = '/repo'; state.staged = new Set();",sandbox);
  await sandbox.ai();
  assert.equal(calls.pop(),sandbox.t('ui.stageChangesFirst'));
}


// Exercise the real frame, delegated clicks, IPC responses and asynchronous updates.
// The GUI has a div#workspace, unlike the terminal's dialog#workspace.
async function verifyRemoteHub() {
  const calls = [], nodes = new Map(), events = {};
  let script, resolveAuthor;
  function element(selector) {
    if (selector === 'dialog#workspace' || selector === 'dialog[open]:not(#workspace)') return null;
    if (!nodes.has(selector)) nodes.set(selector, {
      dataset:{},style:{},isConnected:true,innerHTML:'',value:'',
      classList:{toggle(){},add(){},remove(){},contains(){return false;}},
      replaceChildren(){}, querySelector:element,querySelectorAll:()=>[],
      setAttribute(){},addEventListener(){},focus(){},scrollIntoView(){},
      showModal(){this.open=true;},close(){this.open=false;},
    });
    return nodes.get(selector);
  }
  const context = vm.createContext({
    setTimeout,clearTimeout,TextEncoder,TextDecoder,innerWidth:1366,localStorage:{language:'ru'},addEventListener(){},
    document:{
      body:element('body'),documentElement:element('html'),querySelector:element,querySelectorAll:()=>[],
      addEventListener(type, cb){if(script==='hub.js')events[type]=cb;},
    },
    __TAURI__:{core:{invoke:async (cmd,args)=>{
      calls.push({cmd,...args});
      if(cmd==='window_control')return false;
      if(cmd==='repo_profile')return {provider:'forgejo:work',project:'org/repo',explicit:true};
      if(cmd==='hosting'){
        if(args.op==='profiles')return JSON.stringify(args.provider==='forgejo'?
          [{provider:'forgejo:work',host:'https://git.example',connected:true}]:[]);
        assert.equal(args.provider,'forgejo:work');
        assert.equal(args.project,'org/repo');
        if(args.op==='reviews')return JSON.stringify([{number:17,title:'Fix <x>',from:'feature/a',to:'develop'}]);
        if(args.op==='release-list')return JSON.stringify([{tag:'v2.0',title:'Desktop'}]);
      }
      if(cmd==='action'){
        if(args.op==='author'&&context.delayAuthor)return new Promise(resolve=>{resolveAuthor=resolve;});
        if(args.op==='author')return 'Dev <user>\nuser@example.org';
        if(args.op==='origin')return 'git@git.example:org/repo.git';
        if(args.op==='remotes')return 'origin';
        if(args.op==='hub-log')return ['0123456',args.value+' <commit>','<author>',1710000000].join('\0');
      }
      throw Error('Unexpected '+cmd+' '+args.op);
    }}},
  });
  context.window=context;
  for(script of sources)vm.runInContext(read(script).replace(/^start\(\).catch\(failure\);/m,''),context,{filename:script});
  const run = text=>vm.runInContext(text,context);
  const hub = ()=>element('.remoteHub').innerHTML;
  async function click(hub) {
    events.click({target:{closest:selector=>selector==='.remoteHub [data-hub]'?{dataset:{hub}}:null}});
    await new Promise(resolve=>setImmediate(resolve));
  }
  await run("Object.assign(state,{path:'/repo',branch:'main',status:{branch:'main',files:[],upstream:'origin/main',behind:2,ahead:1}});render('server')");
  assert.match(element('#body').innerHTML,/class="remoteHub/);
  assert.doesNotMatch(hub(),/hubKeys|<kbd>/);
  assert.match(hub(),/git@git.example:org\/repo.git/);
  assert.match(hub(),/Dev &#60;user&#62;/);
  for(const key of ['fetch','pull','push','refresh','identity','accounts'])
    assert.equal(hub().split('data-hub="'+key+'"').length,2,key);
  for(const [key,mode] of [['filter1','incoming'],['filter2','outgoing']]){
    await click(key);
    assert.equal(calls.at(-1).op,'hub-log');
    assert.equal(calls.at(-1).value,mode);
    assert.ok(element('.hubLog').innerHTML.includes(mode+' &#60;commit&#62;'));
    assert.doesNotMatch(element('.hubLog').innerHTML,/<author>/);
  }
  await click('page1');
  assert.equal(run('state.view'),'reviews');
  assert.match(hub(),/PR #17/);
  assert.match(hub(),/Fix &#60;x&#62;/);
  await click('page2');
  assert.equal(run('state.view'),'releases');
  assert.match(hub(),/v2\.0/);
  assert.match(hub(),/data-library="publish"/);
  await click('page3');
  assert.match(hub(),/Forgejo Actions/);
  assert.doesNotMatch(hub(),/data-hub="finish"/);
  for(const type of ['feature','release','hotfix']){
    run('state.branch='+JSON.stringify(type+'/example'));
    await click('page3');
    assert.match(hub(),/data-hub="finish"/);
  }
  context.delayAuthor=true;
  const stale=run("render('server')");
  context.delayAuthor=false;
  await click('page3');
  resolveAuthor('Stale');
  await stale;
  assert.equal(run('state.view'),'flow');
  assert.doesNotMatch(hub(),/Stale|data-hub="filter1"/);
}

async function verifyBranchPicker() {
  const run = text => vm.runInContext(text,sandbox);
  const {lock,openRepo,invoke,dialog} = sandbox;
  const key = 'branchFolds:/repo';
  const fold = JSON.stringify(['branch.paired','feature']);
  sandbox.localStorage[key] = JSON.stringify([fold]);
  const tree = (search,repo=key) => sandbox.pickerTree('branch.paired',
    [{name:'feature/one',remote:true,index:0}],search,sandbox.readBranchFolds(repo));
  assert.match(tree(false), /aria-expanded="false"/);
  assert.match(tree(true), /aria-expanded="true"/);
  assert.match(tree(false), /branchKids" hidden/);
  assert.match(tree(false,'branchFolds:/other'), /aria-expanded="true"/);
  sandbox.localStorage[key] = 'invalid';
  assert.match(tree(false), /aria-expanded="true"/);
  delete sandbox.localStorage[key];
  const actions = [], prompts = [];
  let files = [], accept = false;
  try {
    run("state = {path:'/repo',branch:'main',view:'history',status:{branch:'main',files:[{}]},log:[]}");
    sandbox.lock = busy => run('pending = ' + busy);
    sandbox.openRepo = async () => {};
    sandbox.dialog = async title => { prompts.push(title); return accept; };
    sandbox.invoke = async (command,args) => {
      if (command === 'status') return {branch:'main',files};
      actions.push(args.value);
      return 'OK';
    };
    await sandbox.perform('switch','dev');
    assert.deepEqual(prompts,[]);
    assert.deepEqual(actions,['dev']);
    run('state.status.files=[]');
    for (const index of ['M','?',' ']) {
      files = [{index,worktree:'M'}];
      await sandbox.perform('switch','other');
    }
    assert.equal(prompts.length,3);
    assert.deepEqual(actions,['dev']);
    accept = true;
    await sandbox.perform('switch','other');
    assert.deepEqual(actions,['dev','other']);
    sandbox.invoke = async () => { throw Error('status failed'); };
    await assert.rejects(sandbox.perform('switch','other'),/status failed/);
    assert.equal(run('pending'),false);
  } finally { Object.assign(sandbox,{lock,openRepo,invoke,dialog}); }
}

verifyRemoteHub().then(verifyBranchPicker).then(verifyQuietStaging).then(verifyPendingRead).then(verifyLazyDiff).then(verifyHistoryNavigation).then(verifyMergePreview).then(verifyGitSettings).then(verifyFileLayouts).then(verifyAssistantHint).then(() => {
  console.log('EGit GUI - styles, IPC, diff, staging, blame, graph, search, pending reads OK');
}).catch(error => { console.error(error); process.exitCode = 1; });
