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
assert.doesNotMatch(read('terminal.html') + read('terminal.js') + read('terminal-projects.js'), /[⌘⚙⇄✓▁└]/);
assert.match(read('terminal.js'), /icon\('swap',17\)/);
assert.match(read('terminal.js'), /icon\(glyph,18\)/);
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
  const hubEvents = {};
  let script = '';
  function element(selector) {
    if(selector==='dialog[open]:not(#workspace)' || selector==='.pair [data-do="mergePreview"]')return null;
    if (selector==='dialog[open]#workspace') return element('#workspace').open ? element('#workspace') : null;
    if (selector==='.auditPanel'||selector==='.conflictWorkspace') return nodes.get(selector) || null;
    if (!nodes.has(selector)) nodes.set(selector, {
      append(child){child.parentElement=this; if(child.className) nodes.set('.'+child.className,child);},
      remove(){this.isConnected=false; nodes.delete('.'+this.className);},
      closest(key){return key===".conflictWorkspace"?element(key):null;}, contains(){return false;}, showPopover(){this.visible=true;},
      replaceChildren(){}, requestSubmit(){this.submitted=this.onsubmit({preventDefault(){}});},
      value: '', dataset: {}, style:{}, innerHTML: '', isConnected:true, classList: { add(){}, toggle(){}, contains(){return false;} },
      querySelector: element, querySelectorAll: () => [], focus(){}, scrollIntoView(){},
      showModal(){ this.open = true; }, close(){ this.open = false; },
      addEventListener(){}, removeEventListener(){}, setAttribute(){},
    });
    return nodes.get(selector);
  }
  const context = vm.createContext({
    TextEncoder, TextDecoder, AbortController, innerWidth:1366,
    localStorage: {language:'ru',root:'/catalog'}, setInterval(){},
    sessionStorage:{terminalPath,egitTransfer:view && JSON.stringify({view,path:'/test',file:'a'}),removeItem(key){delete this[key];}},
    document:{
      createElement:tag=>element(Symbol(tag)),
      body:element('body'),documentElement:element('html'),querySelector:element,
      querySelectorAll:()=>[],addEventListener(type, cb){
        if(script==='hub.js'||script==='hub-library.js')hubEvents[script+':'+type]=cb;
      },
    },
  });
  context.window = context;
  Object.assign(context,{setTimeout,clearTimeout});
  context.addEventListener = () => {};
  const listeners = new Set();
  context.__TAURI__ = {event:{listen:async (key,fn) => {
    assert.equal(key,'scan-progress');
    listeners.add(fn);
    return () => listeners.delete(fn);
  }},core:{invoke:async (command,args) => {
    calls.push({command,args});
    switch (command) {
      case 'window_control': return false;
      case 'file_view': return fileLayout;
      case 'file_view_save': fileLayout = args.mode; return;
      case 'root': return '/launch';
      case 'cached': return [{path:'/test',name:'test',branch:'main'}];
      case 'scan_start': {
        const projects = [{path:'/test',name:'test',branch:'main'}];
        const payload = {id:args.id, projects, visited:20, skipped:1, found:1};
        for (const fn of listeners) {
          fn({payload});
          fn({payload:{...payload,id:'other',visited:999}});
        }
        return context.delayScan || {...payload,cancelled:false};
      }
      case 'scan_cancel': return true;
      case 'removed_checkouts': return [];
      case 'cached_statuses': return args.paths.map(path=>context.statusCache?.[path] || null);
      case 'project_status':
        if (context.holdStatus) return context.holdStatus;
      case 'project_sync':
      case 'project_fetch': {
        if (command === 'project_fetch' && context.offline) throw Error('Server unavailable');
        if (args.path.endsWith('broken')) throw Error('Cannot read <x>');
        const tracked = !args.path.endsWith('local');
        return {branch:'main',changed:2,conflicts:1,ahead:3,behind:command==='project_fetch'?7:4,
          upstream:tracked?'team/main':null,upstream_gone:false,remote:tracked?'team':null,has_remote:tracked,
          pull_id:args.path.includes('/a/')?'pull-a':null,
          push_id:args.path.includes('/b/')?'push-b':null,
          fetch_id:tracked?'id'+args.path:null,filters_disabled:!tracked};
      }
      case 'status': return {branch:'main',files:[{path:'a',index:conflict?'U':(view==='partial'||context.partialFile)?'M':' ',worktree:conflict?'U':'M'}],ahead:0,behind:0};
      case 'history': case 'file_history': return ['a','b'].map((token,index) => ({
        hash:token.repeat(40),title:'Title ' + token, refs:'', author:'test',lane:0,date:'2026-01-01',
        parents:index === 0 ? ['b'.repeat(40),'c'.repeat(40)] : [],
      }));
      case 'diff': return patch;
      case 'repo_profile': return {provider:'gitlab:work',project:'group/project',explicit:true};
      case 'hosting':
        if (args.op === 'profiles') return JSON.stringify(args.provider==='gitlab'?[{provider:'gitlab:work',host:'https://git.example',connected:true}]:[]);
        if (args.op === 'release-list') return JSON.stringify([{tag:'v2.1',title:'Client <v2>'}]);
        if (args.op === 'reviews') return JSON.stringify([{number:42, title:'Fix <x>',from:'feature',to:'main',status:'open'}]);
        if (args.op === 'review-diff') return patch;
        if (args.op === 'detail') return 'Title\n' + 'a'.repeat(40);
        if (args.op === 'comments') return '<script>';
        throw Error('Unexpected hosting command ' + args.op);
      case 'action':
        if (args.op === 'merge-preview')
          return JSON.stringify({head:'a'.repeat(40),base:'b'.repeat(40),clean:true,files:[],fast_forward:true});
        if (args.op === 'remotes') return context.hasRemote?'origin':'';
        if (args.op === 'origin') return 'git@git.example:group/project.git';
        if (args.op === 'author') return 'Alex <test>\nalex@example.org';
        if (args.op === 'hub-log') return ['914fdea','Commit <x>','User',1700000000].join('\0');
        if (args.op === 'rebase-apply') return 'Остановка для edit';
        if (args.op === 'conflicts') return 'a';
        if (args.op === 'conflict') return JSON.stringify({result:'<x>',ours:'ours',theirs:'theirs',base:'base'});
        if (args.op === 'branches') return 'main\ndevelop';
        return '';
      case 'explorer_save':
      case 'explorer_load':
      case 'stage': return;
      default: throw Error('Unexpected request ' + command);
    }
  }}};
  const run = text => vm.runInContext(text,context);
  for (const name of scripts) {
    script=name;
    new vm.Script(read(name).replace(/^start\(\).catch\(failure\);/m,''),{filename:name}).runInContext(context);
  }
  async function hubKey(code) {
    let handled=false;
    hubEvents['hub.js:keydown']({code,target:{closest:()=>null},preventDefault(){handled=true;},stopImmediatePropagation(){}});
    assert.ok(handled,code);
    await new Promise(resolve=>setImmediate(resolve));
  }
  async function libraryClick(library) {
    const button={dataset:{library}};
    hubEvents['hub-library.js:click']({target:{closest:()=>button}});
    await new Promise(resolve=>setImmediate(resolve));
  }
  return {calls,run,element,listeners,hubKey,libraryClick};
}

async function verifyProjects() {
  const {calls,run,element,listeners} = create('changes');
  run(`
    root = 'D:/Home';
    synchronize(['D:/Home/A/test','d:/Home/A/Test','D:/Home/B/test','D:/Home/B/test/deep','D:/Other/test']
      .map(path => ({path,name:path.split('/').pop(),branch:'main'})));
    trigger = action => run(action)
  `);
  assert.equal(run('repos.length'),4);
  const rows = () => run("visibleProjectRows.filter(r => r.repo).map(r => r.repo.path).join(',')");
  run(`
    const savedRules=window.catalogExclusions;
    window.catalogExclusions={...savedRules,allowed:(root,path)=>!path.endsWith('/deep')};
    renderTree();
  `);
  assert.equal(element('#count').textContent,'3 / 3');
  assert.doesNotMatch(rows(),/test\/deep/);
  run('window.catalogExclusions=savedRules;renderTree()');
  assert.equal(rows(),'d:/Home/A/Test,D:/Home/B/test,D:/Home/B/test/deep,D:/Other/test');
  await run("run('group-1')");
  assert.doesNotMatch(rows(),/Home\/A/);
  element('#search').value='Home/A';
  run('renderTree()');
  assert.equal(rows(),'d:/Home/A/Test');
  await run("run('group-1')");
  assert.equal(rows(),'');
  element('#search').value='';
  run('renderTree()');
  assert.doesNotMatch(rows(),/Home\/A/);
  await run("navigateProjects('ArrowRight','group-1')");
  await run("run('scope-2')");
  assert.equal(rows(),'D:/Home/B/test,D:/Home/B/test/deep');
  assert.equal(run("prefs.projectFolder"),'D:/Home/B');
  run("projectScope='';repo=empty('D:/Home/B/test');restoreProjectScope();renderTree()");
  assert.equal(rows(),'D:/Home/B/test,D:/Home/B/test/deep');
  assert.match(element('#tree').innerHTML,/Все группы/);
  await run("navigateProjects('ArrowDown','group-0')");
  assert.equal(run('repo.path'),'D:/Home/B/test');
  await run("navigateProjects('ArrowLeft','group-1')");
  assert.equal(rows(),'D:/Home/B/test');
  assert.equal(run('projectGroups[1].items.length'),2);
  await run("navigateProjects('ArrowRight','group-1')");
  assert.equal(rows(),'D:/Home/B/test,D:/Home/B/test/deep');
  await run("navigateProjects('ArrowDown','group-1')");
  assert.equal(run('repo.path'),'D:/Home/B/test/deep');
  await run("run('repo-0')");
  assert.equal(run("prefs.projectFolder"),'D:/Home');
  assert.match(rows(),/Home\/A/);
  await run("run('scope-2')");
  await run("run('allGroups')");
  assert.match(rows(),/Home\/A/);
  assert.equal(run("prefs.projectFolder"),'D:/Home');
  run(`
    window.delayScan = new Promise(resolve => window.finishScan = resolve);
    window.scanning = scanProjects('/new');
  `);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(listeners.size,1);
  assert.equal(element('#scanStatus').hidden,false);
  assert.match(element('#scanStatus span').textContent,/Папки: 20/);
  await run("run('stopScan')");
  assert.equal(calls.find(c => c.command === 'scan_start').args.id,
               calls.find(c => c.command === 'scan_cancel').args.id);
  await run("finishScan({projects:[],cancelled:false});scanning");
  assert.equal(listeners.size,0);
  assert.equal(run('root'),'D:/Home');
  assert.equal(element('#scanStatus').hidden,true);
  assert.match(rows(),/Home\/A/);
  const startCount = calls.length;
  await run("window.early = EGitDiscovery.start('/pending'); early.cancel(); early.result");
  assert.equal(calls.length,startCount);
  assert.equal(listeners.size,0);
  await run("window.delayScan = null;scanProjects('/new')");
  assert.equal(run('root'),'/new');
  assert.equal(listeners.size,0);
}

async function verifyExplorer() {
  const {calls,run,element} = create('projects');
  await run("loadTerminalExplorer()");
  run(`
    root = '/work';
    synchronize(['A/repo','A/repo/api','B/repo'].map((path,i) =>
      ({path:'/work/'+path,name:path.split('/').pop(),branch:'dev',activity:[12,19,30][i]})));
  `);
  const rows = () => run("visibleProjectRows.filter(r => r.repo).map(r => r.repo.path).join(',')");
  assert.match(element('#tree').innerHTML,/treeLines/);
  await run("run('rootMark-1')");
  await run("run('mode-roots')");
  assert.equal(rows(),'/work/A/repo,/work/A/repo/api');
  await run("run('starRepo-1')");
  await run("run('mode-stars')");
  assert.equal(rows(),'/work/A/repo/api');
  await run("run('report-0')");
  assert.equal(run("groupReport.rows.length"),1);
  run("workspace.close()");
  await run("run('mode-folders')");
  await run("run('order-recent')");
  assert.equal(rows(),'/work/B/repo,/work/A/repo,/work/A/repo/api');
  await run("run('order-feed')");
  assert.equal(rows(),'/work/B/repo,/work/A/repo/api,/work/A/repo');
  await run("run('collapse')");
  assert.equal(rows(),'');
  await run("run('expand')");
  assert.equal(calls.findLast(c=>c.command==='explorer_save').args.settings.order,'feed');
  await run("run('branches-0')");
  assert.equal(run("repo.path"),'/work/A/repo');
  assert.ok(calls.some(c => c.command === 'action' && c.args.op === 'branches' && c.args.path === '/work/A/repo'));
  assert.ok(!calls.some(c => c.command === 'action' && c.args.op === 'switch'));
}

async function verifyBackgroundTreeRefresh() {
  const {run,element} = create('projects');
  await run(`
    root='/work';
    window.statusCache={'/work/B/repo':{cached_at:123,changed:5,branch:'old',upstream:'origin/old',ahead:2,behind:4}};
    termExplorer.order='recent';
    repos=['A','B'].map((folder,i)=>({name:'repo',path:'/work/'+folder+'/repo',branch:'old',activity:20-i}));
    renderTree();
    document.activeElement={closest:()=>$('#tree'),dataset:{action:'group-2'}};
    window.refocused=false;
    $('#tree [data-action="group-1"]').focus=()=>window.refocused=true;
    window.holdStatus=Promise.resolve({branch:'feature/current',changed:3,activity:100});
    refreshTreeStatuses(repos)
  `);
  assert.equal(run("repos[1].branch"),'feature/current');
  assert.equal(run("repos[1].activity"),100);
  assert.equal(run("projectGroups[1].path"),'/work/B');
  assert.ok(run("refocused"));
  assert.match(element('#tree').innerHTML,/feature\/current/);
  await run(`
    termExplorer.order='name';
    window.holdStatus=Promise.resolve({branch:'feature/next',changed:2,activity:200});
    refreshTreeStatuses(repos)
  `);
  assert.equal(element('span').textContent,'feature/next');
  assert.equal(run("repos[1].activity"),200);
}

async function verifyCachedStatuses() {
  const {calls,run,element} = create('projects');
  run(`
    root='/root';
    window.statusCache={'/root/known':{cached_at:123,changed:5,branch:'old',remote:'origin',
      fetch_id:'must-not-run',pull_id:'forbidden',upstream:'origin/old',ahead:2,behind:4,conflicts:0}};
    window.holdStatus=new Promise(resolve=>window.releaseStatus=resolve);
    synchronize(['known','new'].map(name=>({name,path:'/root/'+name,branch:'main'})));
  `);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.filter(c=>c.command==='project_status').length,1);
  assert.equal(calls.find(c=>c.command==='project_status').args.path,'/root/known');
  const untracked = run("projectCounters({path:'/untracked',files:[],branch:'main'})");
  assert.match(untracked,/lucide-unlink/);
  assert.doesNotMatch(untracked,/lucide-git-branch/);
  assert.match(run("projectCounters(repos[0])"),/Кеш/);
  assert.match(run("projectCounters(repos[0])"),/incoming/);
  assert.match(run("projectCounters(repos[0])"),/outgoing/);
  assert.equal(run("groupTicket(statusCache['/root/known'],'fetch')"),undefined);
  run("window.background=run('report-0'); void 0");
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(element('#groupRow0').innerHTML,/Кеш/);
  assert.doesNotMatch(element('#groupTotals').innerHTML,/Файлы: 5/);
  await run("selectGroupRows(0,true);runGroupReport('pull')");
  assert.equal(run("groupReport.rows[0].selected"),true);
  assert.equal(calls.filter(c=>c.command==='project_sync').length,0);
  await run("releaseStatus({changed:2,branch:'main',remote:'origin',fetch_id:'fresh',conflicts:0});background");
  assert.doesNotMatch(element('#groupRow0').innerHTML,/Кеш/);
  assert.equal(run("groupTicket(groupReport.rows[0].status,'fetch')"),'fresh');
  assert.equal(run("projectSnapshots.get('/root/known').fetch_id"),undefined);
  assert.equal(calls.filter(c=>c.command==='project_status').length,3);
  await run(`
    window.holdStatus = null;
    statusCache['/root/broken'] = statusCache['/root/known'];
    openGroupReport({name:'Errors',items:[{path:'/root/broken',branch:'main'}]})
  `);
  assert.match(element('#groupRow0').innerHTML,/Кеш/);
  assert.match(element('#groupRow0').innerHTML,/Cannot read/);
  await run("selectGroupRows(null,true);runGroupReport('fetch')");
  assert.equal(calls.filter(c=>c.command==='project_fetch').length,0);

}

async function verifyGroupReport() {
  const {calls,run,element} = create('changes');
  await run(`
    root = '/r';
    synchronize(['team/a/test','team/b/test','team/local','team/broken','other/test']
      .map(path=>({path:'/r/'+path,name:path.split('/').pop(),branch:'dev'})));
    run('report-2')
  `);
  assert.equal(calls.filter(c=>c.command.startsWith("project_")).length,4);
  assert.equal(run("groupReport.rows.length"),4);
  assert.equal(calls.filter(c=>c.command==='project_status').length,4);
  assert.match(element('#groupRow0').innerHTML,/incoming/);
  assert.match(element('#groupRow0').innerHTML,/outgoing/);
  assert.match(element('#groupTotals').innerHTML,/Файлы: 6/);
  assert.match(element('#groupRow2').innerHTML,/Фильтры Git/);
  assert.match(element('#groupRow2').innerHTML,/Локальный/);
  assert.match(element('#repos .problemCount').title,/Ошибки репозиториев: 1/);
  assert.match(run("projectCounters(repos.find(r=>r.path.endsWith('broken')))"),/Cannot read/);
  assert.match(element('#groupRow3').innerHTML,/Cannot read/);
  assert.doesNotMatch(element('#groupRow3').innerHTML,/<x>/);
  assert.equal(element('#groupAll').checked,false);
  assert.equal(element('#groupReport [data-do=groupFetch]').disabled,false);
  await run("dialog = async () => {throw Error('unexpected confirmation')}; routeTerminal('groupFetch')");
  const fetches = calls.filter(c=>c.command==='project_fetch');
  assert.equal(fetches.length,2);
  assert.equal(fetches[0].args.remote,'team');
  assert.equal(fetches[0].args.fetchId,'id/r/team/a/test');
  assert.equal(fetches[1].args.path,'/r/team/b/test');
  assert.equal(run("groupReport.rows[0].status.behind"),7);
  assert.equal(run('groupReport.skipped'),2);
  await run("selectGroupRows(null,false);selectGroupRows(0,true);routeTerminal('groupPush')");
  assert.equal(element('#groupAll').indeterminate,true);
  assert.equal(calls.filter(c=>c.command==='project_sync').length,0);
  await run("dialog = async () => { throw Error('unexpected confirmation'); }; routeTerminal('groupPull')");
  await run("selectGroupRows(null,true);routeTerminal('groupPush')");
  const syncs = calls.filter(c=>c.command==='project_sync');
  assert.equal(syncs.length,2);
  assert.equal(syncs[0].args.action,'pull');
  assert.equal(syncs[0].args.syncId,'pull-a');
  assert.equal(syncs[1].args.action,'push');
  assert.equal(syncs[1].args.syncId,'push-b');
  assert.equal(run('groupReport.skipped'),3);
  await run("window.job=runGroupReport(false);stopGroupReport();job");
  assert.equal(calls.filter(c=>c.command==='project_status').length,5);
  await run("selectGroupRows(null,false);selectGroupRows(0,true);window.offline=true;runGroupReport('fetch')");
  assert.match(element('#groupRow0').innerHTML,/Server unavailable/);
  await run("window.offline=false;runGroupReport(null)");
  assert.match(element('#groupRow0').innerHTML,/Server unavailable/);
  assert.match(element('#groupReport .problemCount').title,/Ошибки репозиториев: 2/);
  const before = calls.length;
  await run("runGroupReport(null,false,[groupReport.rows[0]])");
  assert.deepEqual(calls.slice(before).map(c=>c.command),['project_status','project_fetch']);
  assert.doesNotMatch(element('#groupRow0').innerHTML,/Server unavailable/);
  assert.match(element('#groupReport .problemCount').title,/Ошибки репозиториев: 1/);
}

async function verify() {
  await verifyProjects();
  await verifyExplorer();
  await verifyBackgroundTreeRefresh();
  await verifyCachedStatuses();
  await verifyGroupReport();
  const graph = create('history');
  await graph.run('launchTerminal()');
  graph.run("repo.log[1].ref='tag: v1.2.0, tag: v1.3.0-rc.1'; renderHistory()");
  assert.match(graph.element('#commits').innerHTML,/data-version="v1.2.0"/);
  assert.match(graph.element('#commits').innerHTML,/data-version="v1.3.0-rc.1"/);
  assert.match(graph.element('#pair').innerHTML,/data-action="commitActions"/);
  graph.run("tagHost.select(repo.log[1].hash)");
  await graph.run("tagHost.compare({hash:'c'.repeat(40),tag:'v1.0.0'},{hash:repo.log[1].hash,tag:'v1.2.0'})");
  assert.equal(graph.run("repo.a.hash"),'c'.repeat(40));
  assert.equal(graph.run("repo.b===repo.log[1]"),true);
  graph.run('clearPair()');
  assert.equal(graph.run('repo.commit'),1);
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
  assert.match(filePanel.innerHTML,/row file selected"><i class="treeLines"[^>]*><i[^>]*><\/i><i class="[^"]*bend"><\/i><\/i><button[^>]*data-action="stage-2" aria-pressed="true"/);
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
  const indexed = await sync.run(`(async()=>{
    const old=window.invoke;
    try {
      window.invoke=async()=>[
        {name:'local',hash:'a',upstream:'team/topic',behind:24,ahead:0},
        {name:'team/topic',hash:'b',remote:true},
        {name:'team/remote',hash:'b',remote:true},
      ];
      const branchIndex=await readBranchIndex('/test');
      return [localDelta({branchIndex},'local'),historyChips({branchIndex},{hash:'b',ref:'team/topic, team/remote',lane:0},'detail'),branchIndex.tips.get('b').size,historyChips({branchIndex},{hash:'a',ref:'local',lane:0})];
    } finally {window.invoke=old;}
  })()`);
  assert.match(indexed[0],/lucide-arrow-down[\s\S]*24/);
  assert.match(indexed[1],/team\/topic[\s\S]*24/);
  assert.equal(indexed[2],2);
  assert.equal(indexed[1].match(/lucide-server/g).length,1);
  assert.equal(indexed[1].match(/class="tag"/g).length,2);
  assert.doesNotMatch(indexed[3],/lucide-arrow-down/);
  for (const mode of ['detail','terminal']) {
    const chips = sync.run("historyChips({}, {hash:'abc',lane:0,ref:'HEAD -> main, tag: v1.2.3'}, '"+mode+"')");
    assert.match(chips,/data-version="v1.2.3"/);
    assert.match(chips,/data-sha="abc"/);
    assert.match(chips,/refDirection/);
    assert.doesNotMatch(chips,/HEAD ->|HEAD -&#62;/);
  }
  assert.equal(sync.run("versionColor('v1.4.0-rc.1')"),'purple');
  assert.equal(sync.run("versionColor('v1.4.0')"),'gold');
  assert.equal(sync.run("versionColor('stable')"),'blue');
  assert.doesNotMatch(sync.run("versionChip('<img>', 'abc', 'row')"),/<img>/);
  for (const mode of ['row','terminal']) {
    const overflow = sync.run("historyChips({}, {hash:'abc',lane:1,ref:'HEAD -> main, origin/main, origin/dev, origin/HEAD, dev'}, '"+mode+"')");
    assert.match(overflow, /class="extraRefs tag"[^>]+aria-expanded="false"/);
    assert.doesNotMatch(overflow, /class="extraRefs tag"[^>]+data-tip/);
    assert.match(overflow, /class="refOverflow"[^>]*>.*data-ref-name="origin\/HEAD".*data-ref-name="dev"/s);
  }
  const orderedRefs = branch => {
    const markup = sync.run(`historyChips({branch:${JSON.stringify(branch)}},
      {hash:'test',lane:0,ref:'HEAD -> main, origin/main, origin/LunevNF/dev, origin/HEAD, LunevNF/dev, local'})`);
    return Array.from(markup.matchAll(/data-ref-name="([^"]+)"/g), m=>m[1]);
  };
  const gitOrder = ['main','origin/main','origin/LunevNF/dev','origin/HEAD','LunevNF/dev','local'];
  assert.deepEqual(orderedRefs('absent'),gitOrder);
  assert.deepEqual(orderedRefs('main'),gitOrder);
  assert.deepEqual(orderedRefs('LunevNF/dev'),['main','LunevNF/dev','origin/main','origin/LunevNF/dev','origin/HEAD','local']);
  const withoutHead = sync.run("historyChips({branch:'dev'}, {hash:'test',lane:0,ref:'origin/dev, local, origin/main, dev'})");
  assert.match(withoutHead,/data-ref-name="dev".*data-ref-name="origin\/dev".*data-ref-name="local"/s);
  const delta = sync.run("branchDelta({behind:41,ahead:3})");
  assert.match(delta, /lucide-arrow-down[\s\S]*<\/svg>41[\s\S]*lucide-arrow-up[\s\S]*<\/svg>3/);
  assert.doesNotMatch(sync.run("branchDelta({behind:0,ahead:3})"), /lucide-arrow-down/);
  assert.doesNotMatch(sync.run("branchDelta({behind:null})"), /<svg/);
  const bar = sync.run("syncBar({branch:'main', upstream:'team/stable', ahead:12, behind:3})");
  assert.match(bar, /data-do="fetch"/);
  assert.match(bar, /data-do="refresh"/);
  assert.match(bar, /data-do="pull" data-tip-detail="[^"]*3[^"]*team\/stable/);
  assert.match(bar, /data-do="push" data-tip-detail="[^"]*12[^"]*team\/stable/);
  assert.equal(bar.match(/<svg /g).length,4);
  assert.deepEqual([...bar.matchAll(/class="syncBadge" aria-hidden="true">(\d+)/g)].map(m=>m[1]),['3','12']);
  assert.doesNotMatch(sync.run("syncBar({branch:'main',upstream:'origin/main',ahead:0,behind:0})"), /syncBadge/);
  assert.doesNotMatch(sync.run("syncBar({branch:'main',upstream:'origin/main',upstream_gone:true,ahead:1})"), /syncBadge/);
  assert.doesNotMatch(sync.run("syncBar({branch:'main',upstream:'team/stable',ahead:0,behind:0})"), /syncCount/);
  assert.equal(sync.run("syncBar({branch:'main',upstream:'team/stable',upstream_gone:true}).split(' disabled').length"),3);
  sync.run("Object.assign(repo,{upstream:'team/stable',remote:'team'});dialog=async () => false");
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
  const {run,element,hubKey,libraryClick} = create('changes');
  run('window.hasRemote=true');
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
  const hub=()=>element('.remoteHub').innerHTML;
  assert.match(element('#body').innerHTML,/remoteHub term/);
  assert.match(hub(),/Git Flow/);
  assert.match(hub(),/data-hub="feature"/);
  assert.doesNotMatch(hub(),/data-hub="finish"/);
  assert.match(hub(),/<kbd>4<\/kbd>/);
  await run('run("server")');
  assert.match(hub(),/data-hub="fetch"/);
  assert.match(hub(),/git@git.example:group\/project.git/);
  assert.match(hub(),/Alex &#60;test&#62;/);
  assert.match(element('.hubLog').innerHTML,/Commit &#60;x&#62;/);
  await hubKey('Digit3');
  assert.equal(run('state.view'),'releases');
  assert.match(hub(),/data-library="publish"/);
  assert.match(hub(),/Client &#60;v2&#62;/);
  await hubKey('Digit4');
  assert.equal(run('state.view'),'flow');
  await hubKey('Digit1');
  assert.equal(run('state.view'),'server');
  await run('routeTerminal("operations")');
  const branches = element('.auditPanel');
  assert.ok(branches.visible);
  assert.match(branches.innerHTML,/data-tool="branch"/);
  assert.match(branches.innerHTML,/data-local="develop"/);
  await run('routeTerminal("operations")');
  assert.equal(branches.isConnected,false,'A second panel must replace the first');
  element('.auditPanel').onkeydown({key:'Escape',stopPropagation(){},preventDefault(){}});
  assert.equal(element('.auditPanel'),null);
  await run('routeTerminal("conflict")');
  assert.match(element('.conflictWorkspace').innerHTML,/Разрешение конфликтов/);
  element('.conflictWorkspace').onkeydown({key:'Escape',stopPropagation(){},preventDefault(){}});
  assert.equal(element('.conflictWorkspace'),null);
  await run('routeTerminal("rebase")');
  assert.match(element('#confirm').innerHTML,/Интерактивный/);
  await run('prefs["host:/test"]="gitlab";prefs["host:/test:gitlab"]="group/project";run("review")');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(hub(),/data-library="create"/);
  assert.match(hub(),/Fix &#60;x&#62;/);
  assert.match(hub(),/MR !42/);
  await libraryClick('discussion');
  assert.match(element('.libDiscussion').innerHTML,/По строкам/);
  assert.doesNotMatch(element('.libDiscussion').innerHTML,/<script>/);
  await libraryClick('diff');
  assert.equal(run('state.profile.provider'),'gitlab:work');
  assert.match(element('#body').innerHTML,/reviewFile/);
  assert.equal(run('state.snapshot.number'),42);
  await run('routeTerminal("back")');
  assert.equal(run('state.view'),'reviews');
  await run('run("palette")');
  assert.match(element('#actions').innerHTML,/Оболочка по умолчанию/);
  assert.match(element('#actions').innerHTML,/Проверить слияние/);
  element('form').elements = {head:{value:'develop'},base:{value:'main'}};
  await run('routeTerminal("mergePreview")');
  assert.match(element('.auditPanel').innerHTML,/mergeCheck/);
  await element('form').submitted;
  assert.match(element('pre').textContent,/aaaaaaaaaa/);
  assert.match(element('pre').textContent,/bbbbbbbbbb/);
  element('form').oninput();
  assert.equal(element('pre').textContent,'','Changing revisions must invalidate the preview');
  element('.auditPanel').dismiss();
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
    assert.match(conflict.element('.conflictWorkspace').innerHTML,/Разрешение конфликтов/);
    assert.match(conflict.element('.conflictWorkspace').innerHTML,/Оба по порядку/);
    assert.equal(conflict.calls.some(c => c.command === 'stage'),false);
    const ordinary = create(view);
    await ordinary.run("dialog=async()=>{throw Error('unexpected confirmation')};launchTerminal()");
    const actions = ordinary.calls.filter(c=>c.command==='stage');
    assert.equal(actions.length,1);
    assert.equal(actions[0].args.staged,view==='stage');
    assert.equal(actions[0].args.file,'a');
    for (const allow of [false,true]) {
      const test = create(view);
      test.run('window.partialFile=true;window.prompts=0');
      await test.run('dialog = async () => {++window.prompts;return ' + allow + '};launchTerminal()');
      assert.equal(test.run('window.prompts'),1,'Partially staged files require confirmation');
      const writes = test.calls.filter(c => c.command === 'stage');
      assert.equal(writes.length,Number(allow));
      if (allow) assert.equal(writes[0].args.staged,view==='stage');
    }
  }
  console.log('EGit terminal - scripts, dialogs, commands, context launch and write confirmation OK');
}
verify().catch(error => {console.error(error);process.exitCode=1;});
