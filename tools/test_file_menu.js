'use strict';
// Exercise the menu's event handlers and operations with the native boundary mocked.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=file=>fs.readFileSync(path.join(__dirname,'../crates/gui/ui',file),'utf8');

function fixture(mode='worktree', code='M', view='changes') {
  const calls=[], choices=[], listeners={}, globals={};
  const row={path:'src/branch [2].rs',mode,code,conflict:code==='U',deleted:code==='D'};
  const state={path:'/repo',view,working:[row],currentFiles:new Map(),log:[]};
  const context=vm.createContext({
    loggedActions:new Map(),localStorage:{language:'ru'}, state, patches:[row], revision:1, pending:false, box:{open:false,querySelector:()=>null},
    innerWidth:700,innerHeight:400,main:{contains:()=>true,querySelector:()=>null},
    addEventListener:(name,cb)=>globals[name]=cb,removeEventListener:name=>delete globals[name],
    action:async (op,value,repo)=>{
      calls.push([op,value,repo]);
      if(context.error) throw context.error;
      return op==='file-delete'||op==='file-discard'?'/repo/.git/egit-trash/temp/file':'';
    },
    lock:value=>context.pending=value,
    stageRow:index=>calls.push(['stage',index]),route:id=>calls.push(['route',id]),
    advanced:(kind,data)=>calls.push([kind,data.file]), fileHistory:file=>calls.push(['history',file]),
    failure:e=>calls.push(['failure',String(e)]),message:text=>calls.push(['message',text]),
    navigator:{clipboard:{writeText:file=>calls.push(['copy',file])}},
    dialog:async (title,text,label)=>{ calls.push(['dialog',title,text,label]);return choices.shift(); },
    openRepo:async (repo,initial,options)=>calls.push(['refresh',repo,options.view]),
    document:{
      documentElement:{},body:{append:node=>context.menu=node},
      querySelectorAll:()=>[],querySelector:()=>null,
      addEventListener:(name,cb)=>listeners[name]=cb,
      createElement:()=>({
        style:{},offsetWidth:260,offsetHeight:220,remove(){context.menu=null;},
        setAttribute(){},showPopover(){},contains:()=>false,
        set innerHTML(html) {
          this.html=html;
          this.children=[...html.matchAll(/data-file-command="([^"]+)">([\s\S]*?)<\/button>/g)].map(([,fileCommand,content])=>({
            textContent:content.replace(/<[^>]*>/g,''),dataset:{fileCommand},closest(){return this;},focus(){context.document.activeElement=this;},
          }));
        }
      }),
    }
  });
  context.window=context;
  for(const name of ['i18n.js','lang-ui.js','lang-files.js','explorer-icons.js','hub-icons.js','common.js','file-menu.js'])
    vm.runInContext(source(name),context,{filename:name});
  vm.runInContext('window.hubIcon=name=>hubIcons[name]||explorerIcon(name,16)',context);
  const anchor={
    isConnected:true,dataset:{do:'file:0'},closest:()=>item,
    focus(){context.document.activeElement=this;},
    getBoundingClientRect:()=>({left:600,top:370,right:660}),
    setAttribute(){},removeAttribute(){},
  };
  const item={querySelector:()=>anchor,contains:n=>n===anchor,classList:{add(){},remove(){}}};
  const event={preventDefault(){},stopPropagation(){}};
  anchor.focus();
  function open(keyboard=false){
    if(keyboard)listeners.keydown({...event,target:anchor,key:'F10',shiftKey:true});
    else listeners.contextmenu({...event,target:anchor,clientX:680,clientY:395});
    return context.menu.children.map(b=>b.dataset.fileCommand);
  }
  async function click(cmd){
    const target=context.menu.children.find(b=>b.dataset.fileCommand===cmd);
    assert.ok(target,cmd);
    context.menu.onclick({...event,target});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(context.pending,false);
  }
  const key=key=>context.menu.onkeydown({...event,key,target:context.document.activeElement});
  return {context,calls,choices,open,click,key,anchor,globals};
}

async function verify(){
  const m=fixture();
  assert.deepEqual(m.open(true),['view','edit','index','history','copy','discard','delete']);
  assert.equal((m.context.menu.html.match(/<svg\b/g)||[]).length,7);
  assert.ok(parseInt(m.context.menu.style.left)<=434);
  assert.ok(parseInt(m.context.menu.style.top)<=174);
  m.key('ArrowUp');
  assert.equal(m.context.document.activeElement.dataset.fileCommand,'delete');
  m.key('Home');
  assert.equal(m.context.document.activeElement.dataset.fileCommand,'view');
  m.key('д');
  assert.equal(m.context.document.activeElement.dataset.fileCommand,'index');
  m.key('Escape');
  assert.equal(m.context.document.activeElement,m.anchor);
  assert.deepEqual(Object.keys(m.globals),[]);
  m.open(); await m.click('delete');
  assert.deepEqual(m.calls.map(c=>c[0]),['dialog']);
  m.calls.length=0;
  m.choices.push(true);
  m.open(); await m.click('delete');
  assert.deepEqual(m.calls.map(c=>c[0]),['dialog','file-delete','refresh']);
  await m.context.loggedActions.get(m.context.state.log[0]).run();
  assert.deepEqual(m.calls.map(c=>c[0]),['dialog','file-delete','refresh','file-recover','refresh']);
  assert.deepEqual(JSON.parse(m.calls[3][1]),{file:'src/branch [2].rs',backup:'/repo/.git/egit-trash/temp/file'});
  m.calls.length=0;
  m.choices.push(true,false);
  m.open(); await m.click('discard');
  assert.deepEqual(m.calls.map(c=>c[0]),['dialog','file-discard','refresh']);
  assert.match(m.context.state.log[0],/egit-trash/);
  const conflict=fixture('worktree','U');
  assert.deepEqual(conflict.open(),['view','edit','resolve','history','copy']);
  await conflict.click('resolve');
  assert.deepEqual(conflict.calls[0],['conflict','src/branch [2].rs']);
  const newer=fixture('untracked','?');
  assert.deepEqual(newer.open(),['view','edit','index','copy','delete']);
  await newer.click('edit');
  assert.deepEqual(newer.calls[0],['file-edit','src/branch [2].rs','/repo']);
  const staged=fixture('staged');
  assert.ok(!staged.open().includes('discard'));
  assert.match(staged.context.menu.html,/Убрать из индекса/);
  await staged.click('index');
  assert.deepEqual(staged.calls,[['stage',0]]);
  assert.deepEqual(fixture('worktree','D').open(),['view','index','history','copy','discard']);
  for(const view of ['history','pair','revision','reviewDiff','head']){
    const read=fixture('worktree','M',view);
    assert.deepEqual(read.open(),['view','history','copy']);
    await read.click('copy');
    assert.deepEqual(read.calls[0],['copy','src/branch [2].rs']);
  }
  const file=fixture();
  file.open();
  await file.click('history');
  assert.deepEqual(file.calls[0],['history','src/branch [2].rs']);
  file.open();
  await file.click('view');
  assert.deepEqual(file.calls.at(-1),['route','file:0']);
  file.open();
  file.globals.pointerdown({target:file.anchor});
  assert.equal(file.context.menu,null);
  const stale=fixture();
  stale.open();
  stale.context.revision++;
  await stale.click('delete');
  assert.deepEqual(stale.calls.map(c=>c[0]),['message']);
  const failed=fixture();
  failed.context.error='EGIT_FILE_IO\n/backup';
  failed.open();failed.choices.push(true);
  await failed.click('delete');
  assert.match(failed.calls.at(-1)[1],/права доступа.*\n\/backup/);
  const multi=fixture();
  const ui=multi.context;
  const rows=ui.state.working;
  rows.push({mode:'worktree',path:'a',code:'D',deleted:true},{mode:'staged',path:'a',code:'M'},
    {mode:'untracked',path:'new',code:'?'},{mode:'worktree',path:'conflict',conflict:true});
  ui.patches=rows;
  ui.state.picked=new Set();
  ui.pickFile(0,[],false,false);
  ui.pickFile(1,[0,3,1,2],true,false);
  assert.deepEqual([...ui.state.picked],[0,3,1]);
  ui.pickFile(3,[],false,true);
  assert.deepEqual([...ui.state.picked],[0,1]);
  ui.pickAllFiles(true);
  assert.deepEqual(multi.open(),['stage','unstage','copy','discard','delete']);
  assert.match(ui.menu.html,/вне индекса \(2\)/);
  multi.choices.push(false);
  await multi.click('discard');
  assert.deepEqual(multi.calls.map(c=>c[0]),['dialog']);
  multi.choices.push(true);
  multi.open();
  await multi.click('discard');
  assert.deepEqual(multi.calls.filter(c=>c[0]==='file-discard').map(c=>c[1]),['src/branch [2].rs','a']);
  assert.equal(multi.calls.filter(c=>c[0]==='refresh').length,1);
  multi.calls.length=0;
  multi.open();
  ui.revision++;
  await multi.click('delete');
  assert.deepEqual(multi.calls.map(c=>c[0]),['message']);
  multi.calls.length=0;
  multi.open();
  ui.error='EGIT_FILE_IO';
  multi.choices.push(true);
  await multi.click('discard');
  assert.deepEqual(multi.calls.map(c=>c[0]),['dialog','file-discard','refresh','failure']);
  assert.match(multi.calls.at(-1)[1],/0 \/ 2/);
  console.log('File menu - worktree, snapshots, keyboard, stale rows, confirmation and restore passed');
}
verify().catch(e=>{ console.error(e);process.exitCode=1; });
