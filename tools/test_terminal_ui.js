// Load all classic scripts into one JS realm, as in terminal.html.
// Only test renderer and IPC contracts, without a browser or a real repository.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '../crates/gui/ui', file), 'utf8');
const scripts = [...read('terminal.html').matchAll(/<script (?:defer )?src="([^"]+)"/g)].map(m => m[1]);
const normalize = text => text.replaceAll('\r\n','\n');
assert.equal(normalize(read('terminal.css')), normalize(read('../../../prototype/terminal.css')));
// Structural checks only. Browser screenshots verify the resulting pixel grid.
const controls = normalize(read('terminal-tools.css')).replace(/\/\*[\s\S]*?\*\//g, '');
function sharedRule(selectors) {
  const rules = [...controls.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const rule = rules.find(([, group]) =>
    selectors.every(selector => group.split(',').map(s => s.trim()).includes(selector)));
  assert.ok(rule, 'Missing common sizing rule for ' + selectors.join(', '));
  return rule[2];
}
const sharedSearch = sharedRule(['#searchBox', '#compareBar']);
assert.match(sharedSearch, /height:\s*var\(--term-control\)/);
assert.match(sharedSearch, /margin:\s*0 var\(--term-inset\) var\(--term-gap\)/);
assert.match(sharedSearch, /font-size:\s*1rem/);
assert.match(sharedRule(['#search', '#commitQuery']), /min-height:\s*0/);
assert.match(sharedRule(['header > .tools > *', '#pair button', '#stage button', '#hint button']),
  /height:\s*var\(--term-control\)/);
assert.match(sharedRule(['#tree .row', '#commits .historyRow', '#files .row']), /height:\s*var\(--term-row\)/);
assert.match(sharedRule(['#tree', '#commits']), /border-top:\s*1px solid var\(--line\)/);
assert.match(sharedRule(['header #theme']), /width:\s*calc\(12ch \+/);
assert.match(controls, /@media \(max-width:\s*540px\)\s*\{\s*#compareBar\s*\{[^}]*flex-wrap:\s*wrap/);
assert.match(controls, /--term-control:\s*44px/);
assert.match(controls, /,\s*\(orientation:portrait\) and \(min-width:701px\) and \(min-height:960px\)\s*\{\s*:root\[data-history-density="compact"\] main/);
assert.match(controls, /\[data-history-density="compact"\] #commits\s*\{[^}]*--term-row:\s*22px/);
assert.match(controls, /\[data-history-density="compact"\] :is\(#repos,#changes,#files\)\s*\{[^}]*--term-row:\s*22px/);
assert.equal(read('terminal.js').match(/\bgui\(/g).length, 2, 'Only the explicit GUI link can navigate');
assert.doesNotMatch(read('terminal-tools.js'), /location\.|index\.html/);

const patch = 'diff --git a/a b/a\nindex abc..def 100644\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-old\n+<script>\n';
function create(view, conflict = false, terminalPath = '') {
  const calls = [], nodes = new Map();
  let fileLayout = 'list';
  function element(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {
      value: '', dataset: {}, style:{}, innerHTML: '', classList: { add(){}, toggle(){}, contains(){return false;} },
      querySelector: element, querySelectorAll: () => [], focus(){}, scrollIntoView(){},
      showModal(){ this.open = true; }, close(){ this.open = false; },
      addEventListener(){}, removeEventListener(){}, setAttribute(){},
    });
    return nodes.get(selector);
  }
  const context = vm.createContext({
    TextEncoder, TextDecoder,
    localStorage: {language:'ru',root:'/catalog'}, setInterval(){},
    sessionStorage:{terminalPath,egitTransfer:view && JSON.stringify({view,path:'/test',file:'a'}),removeItem(key){delete this[key];}},
    document:{
      body:element('body'),documentElement:element('html'),querySelector:element,
      querySelectorAll:()=>[],addEventListener(){},
    },
  });
  context.window = context;
  context.addEventListener = () => {};
  context.__TAURI__ = {core:{invoke:async (command,args) => {
    calls.push({command,args});
    switch (command) {
      case 'window_control': return false;
      case 'file_view': return fileLayout;
      case 'file_view_save': fileLayout = args.mode; return;
      case 'root': return '/launch';
      case 'cached': case 'scan': return [{path:'/test',name:'test',branch:'main'}];
      case 'status': return {branch:'main',files:[{path:'a',index:conflict?'U':view === 'partial'?'M':' ',worktree:conflict?'U':'M'}],ahead:0,behind:0};
      case 'history': case 'file_history': return ['a','b'].map((token,index) => ({
        hash:token.repeat(40),title:'Title ' + token, refs:'', author:'test',lane:0,date:'2026-01-01',
        parents:index === 0 ? ['b'.repeat(40),'c'.repeat(40)] : [],
      }));
      case 'diff': return patch;
      case 'hosting':
        if (args.op === 'reviews') return JSON.stringify([{number:42, title:'Fix <x>',from:'feature',to:'main',status:'open'}]);
        if (args.op === 'review-diff') return patch;
        if (args.op === 'detail') return 'Title\n' + 'a'.repeat(40);
        if (args.op === 'comments') return '<script>';
        throw Error('Unexpected hosting command ' + args.op);
      case 'action':
        if (args.op === 'rebase-apply') return 'Остановка для edit';
        if (args.op === 'conflicts') return 'a';
        if (args.op === 'conflict') return JSON.stringify({result:'<x>',ours:'ours',theirs:'theirs',base:'base'});
        if (args.op === 'branches') return 'main\ndevelop';
        return '';
      case 'stage': return;
      default: throw Error('Unexpected request ' + command);
    }
  }}};
  const run = text => vm.runInContext(text,context);
  for (const name of scripts) {
    new vm.Script(read(name).replace(/^start\(\).catch\(failure\);/m,''),{filename:name}).runInContext(context);
  }
  return {calls,run,element};
}

async function verify() {
  const files = create('changes');
  await files.run('launchTerminal()');
  files.run(`
    repo.files = workingRows([
      {path:'root',index:' ',worktree:'M'},
      {path:'src/lib/a<&>.js',index:'M',worktree:'M'},
      {path:'src/api/a.js',index:' ',worktree:'M'}
    ]);
    repo.staged = new Set(repo.files.filter(row => row.mode === 'staged'));
    repo.file = 2;
    renderFiles();
  `);
  const filePanel = files.element('#files');
  assert.equal(filePanel.dataset.layout,'list');
  assert.match(filePanel.innerHTML,/a&lt;&amp;&gt;\.js<\/span><small dir="ltr">src\/lib<\/small>/);
  assert.doesNotMatch(filePanel.innerHTML,/data-action="folder-/);
  await files.run("run('layout-tree')");
  assert.equal(filePanel.dataset.layout,'tree');
  assert.equal(files.run("visibleFiles.map(r => r.action).join(',')"),'folder-0,folder-1,file-1,file-2,folder-4,file-3,file-0');
  assert.match(filePanel.innerHTML,/row file selected" style="--depth:2"><button[^>]*data-action="stage-2" aria-pressed="true"/);
  assert.doesNotMatch(filePanel.innerHTML,/dir="ltr">src\/lib/);
  await files.run("run('folder-1')");
  assert.doesNotMatch(filePanel.innerHTML,/stage-2/);
  assert.match(filePanel.innerHTML,/data-action="folder-1" aria-expanded="false"/);
  assert.equal(files.run('repo.file'),2);
  files.run("trigger = action => run(action)");
  await files.run("navigateFiles('ArrowRight','folder-1')");
  await files.run("navigateFiles('ArrowDown','folder-1')");
  assert.equal(files.run('repo.file'),1);
  await files.run("navigateFiles('ArrowDown','file-1')");
  assert.equal(files.run('repo.file'),2);
  assert.equal(files.calls.filter(c=>c.command==='diff').at(-1).args.mode,'staged');
  await files.run("run('folder-0')");
  assert.equal(files.run("visibleFiles.map(r=>r.action).join(',')"), 'folder-0,file-0');
  await files.run("navigateFiles('ArrowDown','folder-0')");
  assert.equal(files.run('repo.file'),0);
  files.run(`
    [repo.a,repo.b] = repo.log;
    repo.comparison = [{path:'src/lib/a.js',added:3,removed:1}];
    renderFiles();
  `);
  assert.match(filePanel.innerHTML,/data-action="patch-0".*\+3.*−1/);
  assert.doesNotMatch(filePanel.innerHTML,/data-action="stage-/);
  await files.run("run('folder-0')");
  assert.doesNotMatch(filePanel.innerHTML,/patch-0/);
  await files.run("run('layout-list')");
  assert.match(filePanel.innerHTML,/a\.js<\/span><small dir="ltr">src\/lib/);
  await files.run("localStorage.fileLayout='tree'; loadFileLayout()");
  assert.equal(files.run('localStorage.fileLayout'),'list');
  assert.equal(files.calls.some(c=>c.command==='stage'),false);
  const sync = create('history');
  await sync.run('launchTerminal()');
  assert.match(sync.element('#termSync').innerHTML, /data-action="publish"/);
  const bar = sync.run("syncBar({branch:'main', upstream:'team/stable', ahead:12, behind:3})");
  assert.match(bar, /data-do="fetch"/);
  assert.match(bar, /incoming".*<\/svg>3<\/small>/);
  assert.match(bar, /outgoing".*<\/svg>12<\/small>/);
  assert.doesNotMatch(sync.run("syncBar({branch:'main',upstream:'team/stable',ahead:0,behind:0})"), /syncCount/);
  assert.equal(sync.run("syncBar({branch:'main',upstream:'team/stable',upstream_gone:true}).split(' disabled').length"),3);
  sync.run("Object.assign(repo,{upstream:'team/stable',remote:'team'});dialog=async () => false");
  await sync.run("run('push')");
  assert.ok(!sync.calls.some(call => call.args?.op === 'push'));
  sync.run("dialog=async () => true");
  for (const op of ['push','pull','fetch']) {
    sync.run("repo.upstream='team/stable'");
    await sync.run("run('" + op + "')");
    assert.equal(sync.calls.find(call => call.args?.op === op).args.value, op === 'fetch' ? '' : 'team/stable');
  }
  const search = create('history');
  await search.run('launchTerminal()');
  assert.match(search.run('graph(0)'), /viewBox="0 0 78 22"/);
  search.run("localStorage.historyDensity = 'original';applyHistoryDensity()");
  assert.match(search.run('graph(0)'), /viewBox="0 0 78 32"/);
  search.run("delete localStorage.historyDensity;applyHistoryDensity()");
  const filter = value => search.element('#commitQuery').oninput({target:{value}});
  await search.run("run('pinA')");
  filter('missing-revision');
  assert.equal(search.run('currentCommit()'), undefined);
  assert.match(search.element('#diff').textContent, /Нет подходящих/);
  const count = search.calls.length;
  await search.run('pick()');
  assert.equal(search.calls.length, count);
  filter('bbbbbbbb');
  assert.equal(search.run('currentCommit().hash'), 'b'.repeat(40));
  assert.equal(search.run('repo.a.hash'), 'a'.repeat(40));
  await search.run("run('pinB')");
  assert.equal(search.run('comparing()'), true);
  const partial = create('partial');
  await partial.run('launchTerminal()');
  await partial.run('repo.file = 1; load(repo.path)');
  assert.equal(partial.run('repo.files[repo.file].mode'), 'staged', 'Keep the staged side after refresh');
  for (const [view,path,expected] of [['changes','/other','/test'],['','/current','/current'],['','','/launch']]) {
    const refresh = create(view,false,path);
    await refresh.run('launchTerminal()');
    assert.equal(refresh.run('sessionStorage.terminalPath'), expected);
    assert.equal(refresh.calls.some(c=>c.command==='stage'),false);
  }
  const rebase = create('changes');
  await rebase.run('launchTerminal()');
  await rebase.run("mutate('action',{path:repo.path,op:'rebase-apply'},'Готово')");
  assert.equal(rebase.element('#message').textContent,'Остановка для edit');
  const {run,element} = create('changes');
  await run('launchTerminal()');
  assert.match(element('#diff').innerHTML,/&lt;script&gt;/);
  assert.equal(run('canStageHunk(repo.cache.patches[0])'),true);
  const tricky = patch + '+a\r@@ -0 +0 @@\u2028@@ -1 +1 @@\n@@ -8 +8 @@\n-b\n+c\n';
  const choices = run('hunkChoices(parse(' + JSON.stringify(tricky) + ')[0])');
  assert.equal(choices.length, 2);
  assert.match(choices[1], /^@@ -8 \+8 @@/);
  assert.equal(run('canStageHunk({...repo.cache.patches[0],editable:false})'),false);
  const rename = patch.replace('a/a b/a', 'a/old b/new').replace('--- a/a','--- a/old').replace('+++ b/a','+++ b/new');
  assert.equal(run('parse(' + JSON.stringify(rename) + ')[0].path'),'new');
  const renamedOnly = 'diff --git a/old b/b/new\nsimilarity index 100%\nrename from old\nrename to b/new\n';
  assert.equal(run('parse(' + JSON.stringify(renamedOnly) + ')[0].path'),'b/new');
  const binary = 'diff --git "a/\\320\\260.png" "b/\\320\\260.png"\nBinary files differ\n';
  assert.equal(run('parse(' + JSON.stringify(binary) + ')[0].path'),'а.png');
  assert.equal(run('workingRows([{path:"a",index:"U",worktree:"D"}])[0].partial'),false);
  await run('run("flow")');
  assert.match(element('form').innerHTML,/Git Flow/);
  await run('run("server")');
  assert.match(element('.operations').innerHTML,/data-op="fetch"/);
  await run('routeTerminal("operations")');
  assert.match(element('.operations').innerHTML,/data-op="branch"/);
  await run('routeTerminal("conflict")');
  assert.match(element('#confirm').innerHTML,/Разрешение конфликтов/);
  await run('routeTerminal("rebase")');
  assert.match(element('#confirm').innerHTML,/Интерактивный/);
  await run('prefs["host:/test"]="gitlab";prefs["host:/test:gitlab"]="group/project";run("review")');
  assert.match(element('#body').innerHTML,/reviewNew/);
  assert.match(element('.cards').innerHTML,/Fix &#60;x&#62;/);
  await run('routeTerminal("discussion:0")');
  assert.match(element('#confirm').innerHTML,/По строкам/);
  assert.doesNotMatch(element('#confirm').innerHTML,/<script>/);
  await run('routeTerminal("review:0")');
  assert.match(element('#body').innerHTML,/reviewFile/);
  assert.equal(run('state.snapshot.number'),42);
  await run('routeTerminal("back")');
  assert.equal(run('state.view'),'reviews');
  await run('run("palette")');
  assert.match(element('#actions').innerHTML,/Оболочка по умолчанию/);
  assert.match(element('#actions').innerHTML,/Проверить слияние/);
  await run('routeTerminal("mergePreview")');
  assert.match(element('#confirm').innerHTML,/mergeCheck/);
  element('#confirm').close();
  element('input').value = 'test main';
  element('input').oninput();
  assert.match(element('#actions').innerHTML,/repo-0/);
  const setup = create('new');
  await setup.run('window.startSetup = (existing,options) => { window.setupState = {existing,options}; }; launchTerminal()');
  assert.equal(setup.run('setupState.options.path'),'/test');
  assert.equal(setup.calls.some(call => call.command === 'status'),false);
  const transfer = create('history');
  await transfer.run('Object.assign(session, {draft:"draft",filter:"Title",historyFile:"a",selectedSha:"b".repeat(40)});launchTerminal()');
  assert.ok(transfer.calls.some(c => c.command === 'diff' && c.args.mode === 'commit' && c.args.file === 'a' && c.args.a === 'b'.repeat(40)));
  const fromTerminal = transfer.run('window.location = {}; gui();JSON.parse(sessionStorage.egitTransfer)');
  assert.equal(fromTerminal.selectedSha,'b'.repeat(40));
  assert.equal(fromTerminal.historyFile,'a');
  assert.equal(fromTerminal.filter,'Title');
  assert.equal(fromTerminal.draft,'draft');
  for (const [view,op] of [['head','diff'],['history','file_history'],['blame','action']]) {
    const test = create(view);
    await test.run('launchTerminal()');
    assert.ok(test.calls.some(({command,args}) => command===op &&
      (view==='blame' ? args.op==='blame' : view==='head' ? args.mode==='head' : args.file==='a')),view);
  }
  for (const view of ['stage','unstage']) {
    const conflict = create(view,true);
    await conflict.run('launchTerminal()');
    assert.match(conflict.element('#confirm').innerHTML,/Разрешение конфликтов/);
    assert.match(conflict.element('#confirm').innerHTML,/Оба по порядку/);
    assert.equal(conflict.calls.some(c => c.command === 'stage'),false);
    for (const allow of [false,true]) {
      const test = create(view);
      await test.run('dialog = async () => ' + allow + ';launchTerminal()');
      const writes = test.calls.filter(c => c.command === 'stage');
      assert.equal(writes.length,Number(allow));
      if (allow) assert.equal(writes[0].args.staged,view==='stage');
    }
  }
  console.log('EGit terminal - scripts, dialogs, commands, context launch and write confirmation OK');
}
verify().catch(error => {console.error(error);process.exitCode=1;});
