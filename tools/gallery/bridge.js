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
  data.history.forEach((c,i) => {
    c.title = c[lang];
    c.author = ['Alex Kim','Maya Lee','Leon Park','Anna Fox','Alex Kim'][i%5];
    c.email = c.author.toLowerCase().replace(' ','.') + '@example.org';
    c.date = new Date(now - 3600000 - i*42341000).toISOString();
  });
  const catalog = data.folders.map((path,i) => ({
    name:path.split('/').pop(), path:'D:/Demo/'+path,
    branch:path==='EGit'?'main':['develop','main','feature/checkout','release/2.5','fix/cache','main'][i%6],
    files:data.status.files.slice(0,i%3===0?i%5+1:0), ahead:i%4===0?2:0,
    behind:i%5===0?3:0, last_commit:Math.floor(now/1000)-i*i*320,
  }));
  data.cached = data.scan = catalog;
  if (['projects','light'].includes(scene)) {
    data.root = 'D:/Demo';
    data.launch = {view:'projects'};
  }
  if (scene.endsWith('compare')) data.launch = {view:'compare',a:data.history[7].hash,b:data.history[0].hash,file:''};
  if (['changes','menu'].includes(scene)) data.launch = {view:'changes',file:'src/graph.rs'};
  if (scene==='edit') data.status.files=[];
  if (scene.endsWith('conflicts')) {
    data.launch = {view:'stage',file:'src/history.rs'};
    for (const f of data.status.files.slice(0,2)) f.index=f.worktree='U';
  }
  if (terminal) sessionStorage.egitTransfer=JSON.stringify({...data.launch,path:data.root,root:'D:/Demo'});
  const summary = path => {
    const row=catalog.find(r=>r.path===path);
    return row && {...row,upstream:'origin/'+row.branch,remote:'origin',changed:row.files.length,conflicts:0};
  };
  window.__TAURI__={event:{listen:async()=>()=>{}}};
  window.invoke=async(cmd,p={})=>{
    switch(cmd) {
      case 'commit_details': return data.history.find(c=>c.hash===p.hash);
      case 'branch_refs': return data.history.flatMap(c => {
        if (!c.refs || c.refs.startsWith('tag: ')) return [];
        const name = c.refs.replace(/^HEAD -> /,'');
        return [{name,hash:c.hash,remote:name.startsWith('origin/'),upstream:name==='main'?'origin/main':'',
          ahead:name==='main'?data.status.ahead:0,behind:name==='main'?data.status.behind:0}];
      });
      case 'window_control': return false;
      case 'language': return lang;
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
        if(p.op==='rewrite-plan') return JSON.stringify({branch:'main',target:p.value,count:1,author:'Alex Kim',email:'alex@example.org',message:data.history[0].title,index:'tree',staged:[]});
        return data.action[p.op]||'';
      default:
        if(Object.hasOwn(data,cmd)) return data[cmd];
        throw Error(cmd);
    }
  };
})();
