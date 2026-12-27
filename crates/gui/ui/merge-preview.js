// Read-only local checks, shared by desktop and terminal command windows.
async function previewMerge(path, base, head, remote = false, expected = '') {
  const source = remote
    ? t('ops.remotePreview')
    : t('ops.localPreview');
  const context = [t('ops.route', {from: head, to: base}), source];
  try {
    const raw = await invoke('action', {
      path, op: 'merge-preview', value: JSON.stringify({ base, head, remote }),
    });
    const result = JSON.parse(raw);
    if (typeof result.clean !== 'boolean' || !Array.isArray(result.files) ||
        !result.files.every(file => typeof file === 'string') ||
        ![result.head, result.base].every(hash => /^(?:[\da-f]{40}|[\da-f]{64})$/i.test(hash)))
      throw Error(t('ops.invalidPreview'));
    context.push(t('ops.route', {from: result.head.slice(0, 10), to: result.base.slice(0, 10)}));
    if (expected && result.head.toLowerCase() !== expected.toLowerCase())
      throw Error(t('ops.staleOrigin'));
    const clean = result.clean && result.files.length === 0;
    const status = clean ? t('ops.clean') : t('ops.risk');
    return { clean, base:result.base, head:result.head, files:result.files, fastForward:clean && result.fast_forward===true, text: [status, ...context, ...result.files].join('\n') };
  } catch (error) {
    return { clean: false, text: [t('ops.unchecked'), ...context, String(error)].join('\n') };
  }
}

async function previewRequest(path, args) {
  if (args.op === 'create') return previewMerge(path, args.base, args.head, true);
  try {
    const list = JSON.parse(await invoke('hosting', {
      provider: args.provider, project: args.project, op: 'reviews', base: '', head: '', value: '',
    }));
    const item = list.find(review => String(review.number) === String(args.head));
    if (!item?.to || !item.from) throw Error(t('ops.missingRefs'));
    if (item.sha && item.sha.toLowerCase() !== args.value.toLowerCase())
      throw Error(t('ops.staleCommit'));
    return await previewMerge(path, item.to, item.from, true, args.value);
  } catch (error) {
    return { clean: false, text: t('ops.uncheckedRequest') + '\n' + String(error) };
  }
}

async function confirmMerge(title, detail, label, checks) {
  const reports = await Promise.all(checks);
  const clean = reports.every(report => report.clean);
  return dialog(title, [detail, ...reports.map(report => report.text)].join('\n\n'),
    clean ? label : t('ops.acceptRisk', {action: label}));
}

function inspectMerge(ctx) {
  const {path,branch}=state, id=revision;
  const pair=window.tagHost ? [repo.a?.hash,repo.b?.hash] : state.pair || [];
  const selected=window.tagHost ? currentCommit() : entries()[state.commit];
  const anchor=document.querySelector('.pair [data-do="mergePreview"]');
  const field=(name,label,value)=>'<label>'+esc(t(label))+
    '<input required autocomplete="off" name="'+name+'" value="'+esc(value)+'" spellcheck="false"></label>';
  const hash=ctx?.hash || pair[1] || pair[0] || selected?.hash;
  const base=!ctx && pair[1] ? pair[0] : 'HEAD';
  const sourceRow=(window.tagHost ? repo.log : entries()).find(row=>row.hash===hash);
  const from=ctx?.from || (sourceRow && commitNames(sourceRow)[0]) || hash?.slice(0,8) || '';
  const targetRow=(window.tagHost ? repo.log : entries()).find(row=>row.hash===base);
  const to=base==='HEAD' ? branch : (targetRow && commitNames(targetRow)[0]) || base.slice(0,8);
  const panel=auditPanel(t('ops.checkMerge'),
    '<form id="mergeCheck">'+field('head','ops.sourceRef',from)+field('base','ops.targetRef',to)+
    '<button class="outline">'+icon('check',14)+esc(t('ops.check'))+'</button>'+
    '<pre role="status"></pre><div class="mergeFiles"></div></form>',anchor);
  const form=panel.querySelector('form'), output=form.querySelector('pre');
  const files=form.querySelector('.mergeFiles');
  let token=0;
  form.oninput=()=>{
    ++token;
    output.textContent='';
    files.replaceChildren();
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    const current=++token;
    const source=form.elements.head.value.trim(), target=form.elements.base.value.trim();
    if (!source || !target || path!==state.path || revision!==id) return;
    files.replaceChildren();
    output.textContent=t('ops.checking');
    const report=await previewMerge(path,target===to?base:target,source===from?hash:source);
    if (current!==token || !panel.isConnected || path!==state.path || revision!==id) return;
    if (!report.files) {showErrorText(output,report.text);return;}
    output.textContent=[t(report.clean?'ops.clean':'ops.risk'),
      t('ops.route',{from:report.head.slice(0,10),to:report.base.slice(0,10)}),t('ops.localPreview')].join('\n');
    for (const file of report.files) {
      const button=document.createElement('button');
      button.type='button';
      button.className='outline';
      button.innerHTML=icon('file',14)+'<bdi>'+esc(file)+'</bdi>';
      button.dataset.tip=t('ui.compare')+' / '+file;
      button.onclick=()=>{
        if (path!==state.path || revision!==id || pending) return;
        panel.dismiss();
        if (window.tagHost) repo.requested=file;
        tagContext().compare({hash:report.base,tag:target},{hash:report.head,tag:source},file).catch(failure);
      };
      files.append(button);
    }
  };
  if (hash) form.requestSubmit();
}
