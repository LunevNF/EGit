// Replaces the native IPC bridge only in a temporary copy of the bundled UI.
(() => {
  const data = window.galleryData;
  const params = new URLSearchParams(location.search);
  const scene = params.get('scene');
  const lang = params.get('lang');
  const terminal = location.pathname.endsWith('terminal.html');
  localStorage.clear();
  sessionStorage.clear();
  Object.assign(localStorage, {
    language:lang, mode:'pro', theme:scene === 'light' ? 'light' : 'dark',
    terminalTheme:scene === 'console-compare' ? 'Матрица' : 'Кибер',
    historyDensity:scene === 'original' ? 'original' : 'compact', fileLayout:'tree',
  });
  const now = Date.now();
  // A connected demo history spanning three pages. The search frame finds
  // a real record beyond the initially visible 300 commits.
  const oldest = data.history.pop();
  const topics = lang==='ru'
    ? ['Обновить переводы','Уточнить подсказки','Проверить сборку','Добавить тесты']
    : ['Update translations','Clarify tooltips','Verify build','Add tests'];
  const tail = Array.from({length:625-data.history.length-1},(_,i)=>{
    const hash = Math.imul(i+1, 0x9e3779b1) >>> 0;
    const title = i===420 ? (lang==='ru'?'Исправить импорт патча':'Fix patch import')
      : topics[i%topics.length]+' #'+(600-i);
    return {hash:hash.toString(16).padStart(8,'0').repeat(5),[lang]:title,refs:'',lane:0};
  });
  const chain=[data.history.at(-1),...tail,oldest];
  chain.slice(0,-1).forEach((c,i)=>{c.parents=[chain[i+1].hash];c.edges=[[0,0]];});
  data.history.push(...tail,oldest);
  data.history.forEach((c,i) => {
    c.title = c[lang];
    c.author = i===0 || i===12 ? 'EGit Bot' : ['Alex Kim','Maya Lee','Leon Park','Anna Fox','Alex Kim'][i%5];
    c.email = c.author.toLowerCase().replace(' ','.') + '@example.org';
    c.date = new Date(now - 3600000 - i*42341000).toISOString();
  });
  const catalog = data.folders.map((path,i) => ({
    provider:path==='EGit'?'github':['gitlab','github','forgejo'][i%3],
    other_branches:i%3===0 ? [
      {name:'origin/release/next',local:'release/next',author:'Maya Lee',behind:2,ahead:0,time:Math.floor(now/1000)-7200},
      {name:'origin/feature/review',author:'Leon Park',time:Math.floor(now/1000)-10800},
    ] : [],
    name:path.split('/').pop(), path:'D:/Demo/'+path,
    branch:path==='EGit'?'main':['develop','main','feature/checkout','release/2.5','fix/cache','main'][i%6],
    files:data.status.files.slice(0,i%3===0?i%5+1:0), ahead:i%4===0?2:0,
    behind:i%5===0?3:0, activity:Math.floor(now/1000)-(i%3===0?Math.min(i*i*320,7200):i*i*320),
  }));
  data.cached = data.scan = catalog;
  const {files, ahead, behind} = data.status;
  Object.assign(catalog.find(row=>row.path===data.root), {
    files, ahead, behind, activity:Math.floor(Date.parse(data.history[0].date)/1000),
  });
  if (scene.endsWith('compare')) data.launch = {view:'compare',a:data.history[7].hash,b:data.history[0].hash,file:''};
  if (['changes','menu'].includes(scene)) data.launch = {view:'changes',file:'src/graph.rs'};
  if (scene==='edit') data.status.files=[];
  if (scene.endsWith('conflicts')) {
    data.launch = {view:'stage',file:'src/history.rs'};
    for (const f of data.status.files.slice(0,2)) f.index=f.worktree='U';
  }
  if (terminal) sessionStorage.egitTransfer=JSON.stringify({...data.launch,path:data.root,root:'D:/Demo'});
  else data.launch.root='D:/Demo';
  const summary = path => {
    const row=catalog.find(r=>r.path===path);
    return row && {...row,upstream:'origin/'+row.branch,remote:'origin',changed:row.files.length,conflicts:0};
  };
  window.__TAURI__={event:{listen:async()=>()=>{}}};
  window.invoke=async(cmd,p={})=>{
    switch(cmd) {
      case 'audit_start': return 1;
      case 'audit_poll': return {scanned:158, report:lang==='ru' ?
`Репозитории 4    Папки 158    Пропущено 2
В индексе 3    Вне индекса 5    Новые 49

## Основные изменения (57 / 16.0 MiB)
api/dist    36    14.0 MiB
web/src    13    1.5 MiB
mobile/android    8    512 KiB

## Категории
Сборки и бинарные файлы    36    14.0 MiB
Исходный код    16    1.8 MiB
Конфигурация и тексты    5    205 KiB

## Локальные копии (1)
api (+3) / api-backup (+0)
main    Первая копия впереди.

## Замечания (1)
### [Внимание] Возможные файлы сборки и кеши (36)
Проверьте содержимое и добавьте в .gitignore только воспроизводимые файлы.
api/dist (файлов 36)

## Структура
### api (Независимый репозиторий)    36    14.0 MiB
Ветка main    Отслеживание origin/main    Серверы origin

## Пропущено (2)
### dist (2)
api/dist
web/dist` : `Repositories 4    Folders 158    Skipped 2
Staged 3    Unstaged 5    Untracked 49

## Largest changes (57 / 16.0 MiB)
api/dist    36    14.0 MiB
web/src    13    1.5 MiB
mobile/android    8    512 KiB

## Categories
Build outputs and binaries    36    14.0 MiB
Source code    16    1.8 MiB
Configuration and text    5    205 KiB

## Local clones (1)
api (+3) / api-backup (+0)
main    The first copy is ahead.

## Findings (1)
### [Warning] Possible build outputs and caches (36)
Inspect these files and add only reproducible outputs to .gitignore.
api/dist (36 files)

## Structure
### api (Independent repository)    36    14.0 MiB
Branch main    Upstream origin/main    Remotes origin

## Skipped (2)
### dist (2)
api/dist
web/dist`};
      case 'audit_cancel': return;
      case 'history': {
        const offset=p.offset||0;
        return {offset,version:'demo',total:data.history.length,
          rows:data.history.slice(offset,offset+(p.bulk?3000:300))};
      }
      case 'cached_avatar': return null;
      case 'commit_avatar':
        return data.history.find(c=>c.hash===p.hash)?.author==='EGit Bot' ? window.demoAvatar : null;
      case 'commit_details': return data.history.find(c=>c.hash===p.hash);
      case 'branch_refs': return data.history.flatMap(c => {
        if (!c.refs || c.refs.startsWith('tag: ')) return [];
        const name = c.refs.replace(/^HEAD -> /,'');
        return [{name,hash:c.hash,remote:name.startsWith('origin/'),upstream:['main','develop'].includes(name)?'origin/'+name:'',
          ahead:name==='main'?data.status.ahead:0,behind:name==='main'?data.status.behind:name==='develop'?2:0}];
      });
      case 'window_control': return false;
      case 'language': return lang;
      case 'git_info': return {source:'auto',path:'C:\\Program Files\\Git\\cmd\\git.exe',version:'2.56.0.windows.4'};
      case 'author_book': return {
        version:'demo',
        authors:[['Alex Kim','alex@example.org',184],['Alex','alex@work.example.org',31],
          ['Maya Lee','maya@example.org',121],['Leon Park','leon@example.org',84],['Ana Fox','ana@example.org',63]],
        profiles:[{name:'Alex Kim',email:'alex@example.org',aliases:['alex@work.example.org']}],
      };
      case 'shell_default': return 'gui';
      case 'file_view': return 'tree';
      case 'diff': return ['pair','commit'].includes(p.mode)?data.pair:data.diff;
      case 'explorer_load': return {
        stars:['D:/Demo/Northstar','D:/Demo/Cinema'],
        roots:['Atlas','Cinema','Northstar','Northstar/reports','Studio'].map(n=>'D:/Demo/'+n),
        folded:[],closed:[],order:'name',mode:'folders',
      };
      case 'explorer_save': case 'folders': case 'folder_list': return [];
      case 'scan_start': return {projects:catalog,cancelled:false,visited:120,skipped:0};
      case 'removed_checkouts': return [];
      case 'cached_statuses': return p.paths.map(path=>({...summary(path),cached_at:Math.floor(now/1000)-120}));
      case 'project_status': return summary(p.path);
      case 'repo_profile': return {provider:'github',project:'LunevNF/EGit'};
      case 'hosting': {
        const profile={provider:'github',host:'https://github.com',connected:true};
        return JSON.stringify(p.op==='profiles'?[profile]:p.op==='profile'?profile:[]);
      }
      case 'action':
        if(p.op==='author') return 'Alex Kim\nalex@example.org';
        if(p.op==='hub-log') {
          const rows = p.value==='incoming' ? data.history.slice(10,12)
            : data.history.slice(0,p.value==='outgoing'?4:10);
          return rows.map(c=>[c.hash.slice(0,7),c.title,c.author,Math.floor(Date.parse(c.date)/1000)].join('\0')).join('\n');
        }
        if(p.op==='rewrite-plan') return JSON.stringify({branch:'main',target:p.value,count:1,author:data.history[0].author,email:data.history[0].email,message:data.history[0].title,index:'tree',staged:[]});
        return data.action[p.op]||'';
      default:
        if(Object.hasOwn(data,cmd)) return data[cmd];
        throw Error(cmd);
    }
  };
})();
