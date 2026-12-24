// Pure renderer and contract tests. No browser, filesystem mutations or Git writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ui = path.join(__dirname, '../crates/gui/ui');
const read = (file) => fs.readFileSync(path.join(ui, file), 'utf8');
const sandbox = vm.createContext({
  TextEncoder,
  TextDecoder,
  window: {},
  innerWidth: 1366,
  localStorage: {},
  document: {
    querySelectorAll: () => [],
    querySelector: () => null,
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
for (const file of ['desktop.css', 'history.css', 'setup.css']) {
  assert.equal(
    read(file).replaceAll('\r\n', '\n'),
    read('../../../prototype/' + file).replaceAll('\r\n', '\n'),
  );
}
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
assert.match(sandbox.rails(rows)[0], /C13 38/);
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
  const changed = [];
  sandbox.invoke = async (command, args) => {
    assert.equal(command, 'stage');
    assert.equal(args.path, '/first');
    if (args.file === 'b') throw Error('index.lock');
    changed.push(args.file);
  };
  const batch = [{path: 'a'}, {path: 'b'}, {path: 'c'}];
  await assert.rejects(sandbox.stageFiles('/first', [...batch, {conflict: true}], true), /конфликты/);
  assert.deepEqual(changed, []);
  await assert.rejects(sandbox.stageFiles('/first', batch, true), /1 из 3.*файле b/);
  assert.deepEqual(changed, ['a']);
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
verifyPendingRead().then(verifyLazyDiff).then(() => {
  console.log('EGit GUI - styles, IPC, diff, staging, blame, graph, search, pending reads OK');
}).catch(error => { console.error(error); process.exitCode = 1; });
