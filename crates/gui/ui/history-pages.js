'use strict';
const historyBatch = 300;
async function historyRequest(path,file,offset=0,version='',bulk=false) {
  const page = await invoke(file?'file_history':'history',{path,file,offset,version,bulk});
  // The offline gallery provides a complete, fixed array.
  return Array.isArray(page) ? {rows:page,total:page.length,offset:0,version:''} : page;
}
function pageState(page) {
  return {version:page.version,total:page.total,limit:historyBatch,busy:false};
}
function orderedHistory(rows,sort) {
  if (!sort) return rows;
  const {key,desc} = sort;
  const collator = new Intl.Collator(uiLanguage(), {sensitivity:'base',numeric:key!=='hash'});
  return rows.sort((a,b)=>{
    const delta=key==='date' ? Date.parse(a.date)-Date.parse(b.date) : collator.compare(a[key],b[key]);
    return desc ? -delta : delta;
  });
}
function historyCount(pager,loaded,matches) {
  const total=pager?.total ?? loaded;
  const count=loaded+' / '+total;
  return (matches===loaded?'':matches+' (' )+count+(matches===loaded?'':')')+(pager?.busy?' …':'');
}
function nearHistoryEnd(element) {
  return element.scrollTop+element.clientHeight>=element.scrollHeight-280;
}
// Keep navigation responsive, release the lock on errors and discard stale pages.
async function extendHistory(target, rows, active, full, prepare, paint, reset) {
  const pager=target.pager;
  if (!pager || pager.busy || rows.length>=pager.total) return;
  const current=()=>active() && target.pager===pager;
  pager.busy=true;
  pager.failed=false;
  try {
    do {
      const page=await historyRequest(target.path,target.historyFile || '',rows.length,pager.version,full());
      if (!current()) return;
      if (page.offset!==rows.length || page.version!==pager.version || !page.rows.length) {
        pager.failed=true;
        return reset();
      }
      for(const row of page.rows) rows.push(prepare(row,rows.length));
      if(!full()) break;
    } while(rows.length<pager.total);
  } catch(error) {
    pager.failed=true;
    if(current()) message(String(error));
  } finally {
    pager.busy=false;
    if(current()) paint();
  }
}
function parseHistoryPaths(raw) {
  const paths=new Map();
  let sha;
  for (const line of raw.split(/\r?\n/)) {
    if (/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(line)) {
      sha=line;
      paths.set(sha,[]);
    } else if (sha && line) paths.get(sha).push(line);
  }
  return paths;
}
