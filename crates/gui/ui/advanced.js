// Advanced workflows share the project context and dialog from app.js.
const resolutionDrafts = new Map();
async function advanced(kind, opts = {}) {
  const path = state.path;
  const call = (op, value = '') => invoke('action', { path, op, value });
  const button = (key, label, primary = false) =>
    '<button type="button" class="' + (primary ? 'primary' : '') + '" data-adv="' + key + '">' + label + '</button>';
  function show(title, html, handler) {
    let block;
    if (kind==='conflict') {
      const parent = window.tagHost ? ($('#workspace').open ? main : $('#diff')) : main;
      parent.querySelector('.conflictWorkspace')?.remove();
      const pane = document.createElement('section');
      pane.className = 'conflictWorkspace';
      pane.innerHTML = '<div class="block"><div class="row"><strong>'+esc(title)+'</strong><button data-dismiss aria-label="'+
        esc(t('ui.close'))+'">'+icon('close')+'</button></div>'+html+'</div>';
      parent.append(pane);
      pane.querySelector('[data-dismiss]').onclick = ()=>pane.remove();
      pane.onkeydown = e=>{
        e.stopPropagation();
        if (e.key==='Escape') { e.preventDefault(); pane.remove(); }
      };
      block = pane.querySelector('.block');
    } else {
      modal(title, html);
      block = box.querySelector('.block');
    }
    block.onclick = async (e) => {
      const key = e.target.closest('[data-adv]')?.dataset.adv;
      if (!key || block.inert) return;
      block.inert = true;
      try {
        await handler(key);
      } catch (error) {
        const node = block.querySelector('[role=alert]');
        if (block.isConnected && node) node.textContent = String(error);
        else failure(error);
      } finally {
        block.inert = false;
      }
    };
  }
  const alert = '<pre role="alert" style="white-space:pre-wrap;max-height:14vh;overflow:auto"></pre>';
  const option = (s) => '<option>' + esc(s) + '</option>';
  if (kind === 'rewrite') {
    const title = t('ops.editCommit');
    const explain = error => ({
      EGIT_REWRITE_INVALID:t('ops.editInvalid'), EGIT_REWRITE_STALE:t('ops.editStale'),
      EGIT_REWRITE_UNSUPPORTED:t('ops.unsupportedEdit'),
    })[String(error)] || String(error);
    let plan;
    lock(true);
    try { plan = JSON.parse(await call('rewrite-plan',opts.hash)); }
    catch (error) { return failure(explain(error)); }
    finally { lock(false); }
    if (path !== state.path) return;
    const impact = t('ops.rewriteImpact',{n:plan.count}) + (plan.upstream ? ' '+t('ops.rewriteWarn') : '');
    const files = plan.index ? '<label><input type="checkbox" id="includeIndex"> ' +
      t('ops.editIndex') + ' (' + plan.staged.length + ')</label><pre>' + esc(plan.staged.join('\n')) + '</pre>' : '';
    show(title, '<section class="rewriteForm"><code>' + esc(plan.branch + ' / ' + plan.target.slice(0,10)) +
      '</code><label>' + t('ui.commitMessage') + '<textarea rows="4" id="editMessage"></textarea></label>' +
      '<div><label>' + t('ui.author') + '<input id="editAuthor"></label><label>Email<input id="editEmail"></label></div>' +
      files + '<p>' + impact + '</p></section>' + alert + button('apply',t('ops.applyLocal'),true),async () => {
      const change = {plan,author:$('#editAuthor').value,email:$('#editEmail').value,
        message:$('#editMessage').value,include_index:!!$('#includeIndex')?.checked};
      let receipt;
      try { receipt = JSON.parse(await call('rewrite-apply',JSON.stringify(change))); }
      catch (error) { throw explain(error); }
      const u = receipt.upstream;
      const saved = receipt.branch + '  ' + t('ops.route',{from:receipt.old.slice(0,10),to:receipt.head.slice(0,10)}) + '\n' + receipt.backup;
      state.log.unshift(saved);
      box.close();
      lock(true);
      try {
        if (u && await dialog(t('ops.savedLocal'), saved + '\n\n' + u.remote + '/' + u.branch +
          '  ' + t('ops.route',{from:u.expected.slice(0,10),to:receipt.head.slice(0,10)}) + '\n' + t('ops.rewriteWarn'),t('ops.rewriteRemote'))) {
          await call('rewrite-publish',JSON.stringify(receipt));
          message(t('ui.push') + ': ' + u.remote + '/' + u.branch);
        } else if (!u) message(t('ops.savedLocal'));
      } catch (error) { failure(t('ops.savedLocal') + '\n' + saved + '\n' + explain(error)); }
      finally {
        lock(false);
        if (state.pair) state.pair = [];
        await openRepo(path,false,{view:'history',selectedSha:receipt.head});
      }
    });
    $('#editMessage').value = plan.message.trimEnd();
    $('#editAuthor').value = plan.author;
    $('#editEmail').value = plan.email;
    return;
  }
  if (kind === 'conflict') {
    const files = (await call('conflicts')).split('\n').filter(Boolean);
    if (!files.length) return message(t('ops.noConflicts'));
    const file = files.includes(opts.file) ? opts.file : files[0];
    const data = JSON.parse(await call('conflict', file));
    if (path !== state.path) return;
    const draftKey = JSON.stringify([path,file]);
    let choose;
    const versions = [['base',t('ops.base')],['ours',t('ops.ours')],['theirs',t('ops.theirs')]];
    const panes = versions.map(([key,label]) =>
      '<div style="min-width:0">' + button(key, t('ops.wholeFile', {side: label})) +
      '<textarea readonly aria-label="' + label + '" spellcheck="false" style="margin-top:8px;height:25vh;font:14px/1.5 monospace;white-space:pre;overflow:auto">' +
      esc(data[key]) + '</textarea></div>').join('');
    show(t('ops.conflicts') + '. ' + t('ops.fileCount', {count: files.length}),
      '<select id="conflicted" aria-label="' + t('ops.file') + '">' + files.map(option).join('') + '</select>' +
      '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">' + panes + '</div>' +
      resolutionTools(button) +
      '<div class="row"><strong>' + t('ops.result') + '</strong>' + button('reset',t('ops.original')) + '<div class="spacer"></div>' +
      button('save',t('ops.saveStage'), true) + '</div>' +
      '<textarea id="resolution" spellcheck="false" aria-label="' + t('ops.result') + '" style="height:25vh;font:14px/1.5 monospace;white-space:pre;overflow:auto"></textarea>' + alert,
      async (key) => {
        const editor = $('#resolution');
        if (key !== 'save') return choose(key);
        if (conflictBlocks(editor.value, data.markerSize ?? 7).length)
          throw Error(t('ops.remaining'));
        const result = resolutionText(data.result, editor.value);
        await call('resolve', JSON.stringify({file, original: data.result, result}));
        editor.disabled=true;
        resolutionDrafts.delete(draftKey);
        editor.closest('.conflictWorkspace').remove();
        await openRepo(path, false, {view:'changes'});
        if (files.length > 1) return advanced('conflict');
        message(t('ops.resolved'));
      });
    const draft = resolutionDrafts.get(draftKey);
    const original = data.result.replace(/\r\n/g,'\n');
    const editor = $('#resolution');
    editor.value = draft?.original === data.result ? draft.result : data.result;
    if(draft?.original === data.result) message(t('ops.restored'));
    function rememberDraft() {
      if (editor.value === original) resolutionDrafts.delete(draftKey);
      else resolutionDrafts.set(draftKey, {original:data.result,result:editor.value});
    }
    choose = resolutionEditor(editor, data, rememberDraft);
    editor.focus();
    $('#conflicted').value = file;
    attachFilePicker($('#conflicted'));
    $('#conflicted').onchange = async (e) => {
      const next = e.target.value;
      rememberDraft();
      editor.closest('.conflictWorkspace').remove();
      try { await advanced('conflict',{file:next}); } catch (err) { failure(err); }
    };
    return;
  }
  if (kind === 'rebase') {
    const branches = (await call('branches')).trim().split('\n').filter(b=>b && b!==state.branch);
    if (path !== state.path) return;
    const choices = [
      ['rebase',t('ops.rebase')],['rebase-merges',t('ops.preserve')],
      ['rebase-autosquash',t('ops.autosquash')],['interactive',t('ops.plan')],['continue',t('ops.continue')],
      ['rebase-amend',t('ops.amend')],
      ['rebase-skip',t('ops.skip')],['abort',t('ops.cancel')],
    ];
    show(t('ops.rebaseTitle') + ': ' + state.branch, '<label>' + t('ops.baseBranch') + '<select id="onto">' + branches.map(option).join('') +
      '</select></label><select aria-label="' + t('ops.action') + '" id="strategy">' +
      choices.map(([op,text])=>'<option value="'+op+'">'+text+'</option>').join('') +
      '</select><textarea id="amendTitle" hidden aria-label="' + t('ops.newMessage') + '" placeholder="' + t('ops.keepMessage') + '"></textarea><p>' + t('ops.rebaseHint') + '</p>' +
      button('apply',t('ops.checkOperation'),true)+alert, async () => {
        const op = $('#strategy').value;
        if (op === 'interactive') {
          const plan = JSON.parse(await call('rebase-plan', $('#onto').value));
          if (state.path !== path || !box.open || !$('#strategy')) return;
          return editRebasePlan(plan, path);
        }
        const to = op === 'rebase-amend' ? $('#amendTitle').value : choices.slice(0,3).some(c=>c[0]===op) ? $('#onto').value : '';
        const title = $('#strategy').selectedOptions[0].textContent;
        box.close();
        if (op==='continue' || await dialog(title + '?', [path,state.branch,to,
          op==='rebase-skip'?t('audit.skip'):op==='abort'?t('audit.abort'):op==='rebase-amend'?t('ops.includeIndex'):t('ops.rebaseHint')
        ].filter(Boolean).join('\n'), title))
          await mutate('action',{path,op,value:to},title,'branches');
      });
    if (branches.includes(opts.base)) $('#onto').value = opts.base;
    $('#strategy').onchange = e => {
      $('#amendTitle').hidden = e.target.value !== 'rebase-amend';
      $('#onto').disabled = e.target.selectedIndex >= 4;
    };
    return;
  }
  if (kind === 'oauth') return window.openAccounts(opts.provider || state.profile?.provider);
  const provider = opts.provider || state.profile?.provider;
  const profile = {provider,project:opts.project};
  const head = String(opts.head);
  const api = (op, value='', ref=head) => invoke('hosting',{...profile,op,value,head:ref,base:''});
  const inline = document.querySelector('.libDiscussion');
  const panel = inline || auditPanel(opts.project+' #'+head,'<div class="libDiscussion"></div>').querySelector('.libDiscussion');
  const token = panel.request = {};
  const active = () => panel.isConnected && panel.request===token && state.path===path;
  panel.textContent=t('ops.loading');
  let detail, comments;
  try {
    [detail,comments] = await Promise.all([api('detail'),api('comments')]);
  } catch(e) { if(active())panel.textContent=String(e);return; }
  if (!active()) return;
  const sha = detail.split('\n')[1]?.match(/\b([0-9a-f]{40}|[0-9a-f]{64})\b/i)?.[0];
  const draftKey=JSON.stringify([provider,opts.project,head]);
  panel.innerHTML='<pre class="libBody">'+esc((inline?'':detail+'\n\n')+(comments||t('ops.noReplies')))+'</pre>'+
    '<textarea aria-label="'+esc(t('ops.comment'))+'" placeholder="'+esc(t('ops.reply'))+'"></textarea>'+
    '<div class="libActions">'+button('comment',t('ops.send'),true)+button('lines',t('ops.lines'))+
    (sha&&!opts.closed?button('approve',t('ops.approve'))+button('merge',t('ops.runMerge')):'')+'</div>'+alert;
  const reply=panel.querySelector('textarea'), output=panel.querySelector('[role=alert]');
  reply.value=reviewDrafts.get(draftKey)||'';
  reply.oninput=()=>reply.value ? reviewDrafts.set(draftKey,reply.value) : reviewDrafts.delete(draftKey);
  reply.focus({preventScroll:true});
  if (inline) panel.scrollIntoView({block:'nearest'});
  panel.onclick=async event=>{
    const op=event.target.closest('[data-adv]')?.dataset.adv;
    if (!active() || !op || pending || panel.inert) return;
    if (op==='lines') return window.openLineReview({...profile,head,invoke});
    const value=op==='comment'?reply.value.trim():sha;
    if (!value) return reply.focus();
    panel.inert=true;
    output.textContent=t('ops.loading');
    try {
      if(op!=='comment'){
        const review=JSON.parse(await api('review-state'));
        if(!active())return;
        if(!review.open || review.sha!==sha || (opts.expected && opts.expected!==sha))throw Error(t('ops.staleCommit'));
        if(op==='merge' || review.automatic!==false){
          const destination=await hostingDestination(profile);
          const title=t(op==='merge'?'ops.runMerge':'ops.approveChanges');
          const details=[destination+' #'+head,t('ops.route',{from:review.from,to:review.to}),sha];
          const reports=[];
          if(op==='merge'){
            const [preview,checks]=await Promise.all([
              previewMerge(path,review.to,review.from,true,sha),api('checks','',sha).catch(String)
            ]);
            reports.push(preview);
            details.push(checks||t('ops.noChecks'));
          }else details.push(t('audit.autoMerge'));
          output.textContent='';
          if(!active() || !await confirmMerge(title,details.join('\n'),title,reports) || !active())return;
          const fresh=JSON.parse(await api('review-state'));
          if(!fresh.open || fresh.sha!==sha || fresh.to!==review.to || fresh.from!==review.from)throw Error(t('ops.staleCommit'));
        }
      }
      if(!active())return;
      lock(true);
      try {
        const result=await api(op,value);
        if(op==='comment')reviewDrafts.delete(draftKey);
        if(!active())return;
        if(op==='comment'){
          reply.value='';
          panel.querySelector('.libBody').textContent=await api('comments')||value;
          output.textContent=result||t('ops.done');
        }else await render('reviews');
      } finally {lock(false);}
    } catch (e) { if(active())output.textContent=String(e); }
    finally {panel.inert=false;}
  };
}

const reviewDrafts = new Map();

function editRebasePlan(plan, path) {
  const steps = plan.steps;
  const types = {pick:t('ops.pick'), edit:t('ops.edit'), squash:t('ops.squash'), fixup:t('ops.fixup'), drop:t('ops.drop')};
  modal(t('ops.interactive'), '<p>' + esc(t('ops.route', {from: plan.branch, to: plan.base}) + ' (' + plan.onto.slice(0,10) + ')') +
    '</p><p>' + t('ops.planHint') + '</p>' +
    '<div id="sequence" style="overflow:auto;max-height:46vh"></div>' +
    '<p role="status" id="planInfo"></p><button class="primary" type="button" id="applySequence">' + t('ops.checkPlan') + '</button>');
  const list = $('#sequence'), submit = $('#applySequence'), info = $('#planInfo');
  let confirmed = false;
  function draw() {
    confirmed = false;
    submit.textContent = t('ops.checkPlan');
    list.innerHTML = steps.map(({sha,title,action},i) =>
      '<div style="display:grid;align-items:center;gap:6px;grid-template-columns:minmax(170px,30%) 1fr auto auto;padding:5px 0;border-bottom:1px solid var(--line)">' +
      '<select aria-label="' + esc(t('ops.actionFor', {sha: sha.slice(0,8)})) + '" data-index="'+i+'">' +
      Object.entries(types).map(([id,label]) => '<option value="'+id+'" '+(id===action?'selected':'')+'>'+id+': '+label+'</option>').join('') +
      '</select><span style="overflow-wrap:anywhere;'+(action==='drop'?'text-decoration:line-through;color:var(--muted)':'')+'"><code>' +
      esc(sha.slice(0,8)) + '</code> ' + esc(title) + '</span>' +
      '<button data-move="-1" data-index="'+i+'" aria-label="' + t('ops.up') + '" '+(!i?'disabled':'')+'>'+icon('up',16)+'</button>' +
      '<button data-move="1" data-index="'+i+'" aria-label="' + t('ops.down') + '" '+(i===steps.length-1?'disabled':'')+'>'+icon('down',16)+'</button></div>').join('');
    const first = steps.find(s=>s.action!=='drop');
    submit.disabled = !['pick','edit'].includes(first?.action);
    info.textContent = submit.disabled ? t('ops.firstAction') :
      t('ops.planCounts', {count: steps.length, dropped: steps.filter(s=>s.action==='drop').length});
  }
  list.onchange = e => {
    const i = Number(e.target.dataset.index);
    steps[i].action = e.target.value;
    draw();
    list.querySelectorAll('select')[i].focus();
  };
  list.onclick = e => {
    const b = e.target.closest('[data-move]');
    if (!b || b.disabled) return;
    const i = Number(b.dataset.index), j = i + Number(b.dataset.move);
    [steps[i],steps[j]] = [steps[j],steps[i]];
    draw();
    const target = list.querySelector('[data-index="'+j+'"][data-move="'+b.dataset.move+'"]');
    (target.disabled ? list.querySelectorAll('select')[j] : target).focus();
  };
  submit.onclick = async () => {
    if (!confirmed) {
      confirmed = true;
      info.textContent += '. ' + t('ops.planWarning', {branch: plan.branch});
      submit.textContent = t('ops.rewrite');
      return;
    }
    if (path !== state.path || pending) return;
    submit.disabled = true;
    box.close();
    try {
      await mutate('action',{path,op:'rebase-apply',value:JSON.stringify(plan)},t('ops.afterRebase'),'branches');
    } catch (e) { failure(e); }
  };
  draw();
  list.querySelector('select')?.focus();
}
