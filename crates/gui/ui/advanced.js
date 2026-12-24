// Advanced workflows share the project context and dialog from app.js.
const resolutionDrafts = new Map();
async function advanced(kind, opts = {}) {
  const path = state.path;
  const call = (op, value = '') => invoke('action', { path, op, value });
  const button = (key, label, primary = false) =>
    '<button type="button" class="' + (primary ? 'primary' : '') + '" data-adv="' + key + '">' + label + '</button>';
  function show(title, html, handler) {
    modal(title, html);
    const block = box.querySelector('.block');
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
  if (kind === 'conflict') {
    const files = (await call('conflicts')).split('\n').filter(Boolean);
    if (!files.length) return message('Нет неразрешённых конфликтов');
    const file = files.includes(opts.file) ? opts.file : files[0];
    const data = JSON.parse(await call('conflict', file));
    if (path !== state.path) return;
    const draftKey = JSON.stringify([path,file]);
    let choose;
    const versions = [['base','База'],['ours','Наша версия'],['theirs','Входящая версия']];
    const panes = versions.map(([key,label]) =>
      '<label style="min-width:0">' + button(key, 'Весь файл - ' + label) +
      '<textarea readonly spellcheck="false" style="margin-top:8px;height:25vh;font:14px/1.5 monospace;white-space:pre;overflow:auto">' +
      esc(data[key]) + '</textarea></label>').join('');
    show('Разрешение конфликтов - ' + files.length,
      '<select id="conflicted" aria-label="Файл">' + files.map(option).join('') + '</select>' +
      '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">' + panes + '</div>' +
      resolutionTools(button) +
      '<div class="row"><strong>Результат</strong>' + button('reset','Исходный текст') + '<div class="spacer"></div>' +
      button('save','Сохранить и добавить в индекс', true) + '</div>' +
      '<textarea id="resolution" spellcheck="false" aria-label="Результат" style="height:25vh;font:14px/1.5 monospace;white-space:pre;overflow:auto"></textarea>' + alert,
      async (key) => {
        const editor = $('#resolution');
        if (key !== 'save') return choose(key);
        if (conflictBlocks(editor.value, data.markerSize ?? 7).length)
          throw Error('Разрешите оставшиеся фрагменты');
        const result = resolutionText(data.result, editor.value);
        await call('resolve', JSON.stringify({file, original: data.result, result}));
        editor.disabled=true;
        resolutionDrafts.delete(draftKey);
        box.close();
        await openRepo(path, false, {view:'changes'});
        if (files.length > 1) return advanced('conflict');
        message('Все конфликты разрешены. Продолжите операцию в разделе веток.');
      });
    const draft = resolutionDrafts.get(draftKey);
    const editor = $('#resolution');
    editor.value = draft?.original === data.result ? draft.result : data.result;
    if(draft?.original === data.result) message('Восстановлен черновик');
    function rememberDraft() {
      if (editor.value === data.result.replace(/\r\n/g,'\n')) resolutionDrafts.delete(draftKey);
      else resolutionDrafts.set(draftKey, {original:data.result,result:editor.value});
    }
    choose = resolutionEditor(editor, data, rememberDraft);
    box.addEventListener('close', () => {
      if (!editor.isConnected || editor.disabled) return;
      if (editor.value === data.result.replace(/\r\n/g,'\n')) {
        resolutionDrafts.delete(draftKey);
        return;
      }
      if (!box.open && !editor.disabled) {
        resolutionDrafts.set(draftKey, {original:data.result,result:editor.value});
        message('Черновик сохранён в этом окне');
      }
    }, {once:true});
    $('#conflicted').value = file;
    $('#conflicted').onchange = async (e) => {
      const next = e.target.value;
      rememberDraft();
      box.close();
      try { await advanced('conflict',{file:next}); } catch (err) { failure(err); }
    };
    return;
  }
  if (kind === 'rebase') {
    const branches = (await call('branches')).trim().split('\n').filter(b=>b && b!==state.branch);
    if (path !== state.path) return;
    const choices = [
      ['rebase','Перенести коммиты'],['rebase-merges','Сохранить слияния'],
      ['rebase-autosquash','Объединить fixup! и squash!'],['interactive','Интерактивный план'],['continue','Продолжить'],
      ['rebase-amend','Изменить текущий коммит на паузе edit'],
      ['rebase-skip','Пропустить текущий коммит'],['abort','Отменить операцию'],
    ];
    show('Rebase - ' + state.branch, '<label>Базовая ветка <select id="onto">' + branches.map(option).join('') +
      '</select></label><select aria-label="Действие" id="strategy">' +
      choices.map(([op,text])=>'<option value="'+op+'">'+text+'</option>').join('') +
      '</select><textarea id="amendTitle" hidden aria-label="Новое сообщение" placeholder="Пустое поле сохранит текущее сообщение"></textarea><p>Rebase меняет SHA коммитов. Для общей ветки согласуйте перенос с командой. Пропуск исключит текущий коммит.</p>' +
      button('apply','Проверить операцию',true)+alert, async () => {
        const op = $('#strategy').value;
        if (op === 'interactive') {
          const plan = JSON.parse(await call('rebase-plan', $('#onto').value));
          if (state.path !== path || !box.open || !$('#strategy')) return;
          return editRebasePlan(plan, path);
        }
        const to = op === 'rebase-amend' ? $('#amendTitle').value : choices.slice(0,3).some(c=>c[0]===op) ? $('#onto').value : '';
        const title = $('#strategy').selectedOptions[0].textContent;
        box.close();
        if (await dialog(title + '?', [path,state.branch,to,op==='rebase-amend'?'В коммит войдёт весь индекс':''].filter(Boolean).join('\n'), 'Подтвердить'))
          await mutate('action',{path,op,value:to},title,'branches');
      });
    $('#strategy').onchange = e => {
      $('#amendTitle').hidden = e.target.value !== 'rebase-amend';
      $('#onto').disabled = e.target.selectedIndex >= 4;
    };
    return;
  }
  const provider = opts.provider || state.profile?.provider || 'forgejo';
  const api = (op, value='', service=provider) => invoke('hosting',{
    op, value, provider:service, project:opts.project || '', head:String(opts.head || ''), base:''
  });
  if (kind === 'oauth') return window.openAccounts(opts.provider || state.profile?.provider || 'github');
  const [detail,comments] = await Promise.all([api('detail'),api('comments')]);
  if (state.path !== path) return;
  const sha = detail.split('\n')[1]?.match(/\b([0-9a-f]{40}|[0-9a-f]{64})\b/i)?.[0];
  show(opts.project + ' - #' + opts.head,
    '<pre style="max-height:32vh;white-space:pre-wrap;overflow:auto">' + esc(detail+'\n\n'+(comments||'Пока без комментариев')) +
    '</pre><textarea aria-label="Комментарий" placeholder="Комментарий к ревью" id="reply"></textarea><div class="row">' +
    button('comment','Отправить',true)+button('lines','По строкам')+(sha?button('checks','Проверки CI')+button('approve','Одобрить')+button('merge','Слить'):'')+'</div>'+alert,
    async (op)=>{
      if (op === 'lines') return window.openLineReview({provider,project:opts.project,head:String(opts.head),invoke});
      if (op === 'checks') {
        const out = box.querySelector('[role=alert]');
        out.textContent = 'Загрузка проверок...';
        out.textContent = await invoke('hosting', {op, provider, project:opts.project, head:sha, base:'', value:''}) || 'Нет проверок';
        return;
      }
      const value = op==='comment' ? $('#reply').value.trim() : sha;
      if(!value) return;
      const title = {comment:'Опубликовать комментарий',approve:'Одобрить изменения',merge:'Выполнить слияние'}[op];
      const server=await api('server');
      const reports = op === 'merge' ? [await previewRequest(path, {
        provider, project: opts.project, op, head: opts.head, value,
      })] : [];
      if (state.path !== path || !box.open || !$('#reply')) return;
      box.close();
      if(!(await confirmMerge(title+'?',server+'\n'+opts.project+' #'+opts.head+'\n'+value,'Подтвердить',reports)))return;
      lock(true);
      try { message(await api(op,value)); await render('reviews'); }
      finally { lock(false); }
    });
}

function editRebasePlan(plan, path) {
  const steps = plan.steps;
  const types = {pick:'Оставить', edit:'Остановиться', squash:'Объединить', fixup:'Присоединить без сообщения', drop:'Убрать'};
  modal('Интерактивный rebase', '<p>' + esc(plan.branch + ' -> ' + plan.base + ' - ' + plan.onto.slice(0,10)) +
    '</p><p>Первым применяется верхний коммит. Объединение присоединяет изменения к предыдущему коммиту.</p>' +
    '<div id="sequence" style="overflow:auto;max-height:46vh"></div>' +
    '<p role="status" id="planInfo"></p><button class="primary" type="button" id="applySequence">Проверить план</button>');
  const list = $('#sequence'), submit = $('#applySequence'), info = $('#planInfo');
  let confirmed = false;
  function draw() {
    confirmed = false;
    submit.textContent = 'Проверить план';
    list.innerHTML = steps.map(({sha,title,action},i) =>
      '<div style="display:grid;align-items:center;gap:6px;grid-template-columns:minmax(170px,30%) 1fr auto auto;padding:5px 0;border-bottom:1px solid var(--line)">' +
      '<select aria-label="Действие для ' + esc(sha.slice(0,8)) + '" data-index="'+i+'">' +
      Object.entries(types).map(([id,label]) => '<option value="'+id+'" '+(id===action?'selected':'')+'>'+id+' - '+label+'</option>').join('') +
      '</select><span style="overflow-wrap:anywhere;'+(action==='drop'?'text-decoration:line-through;color:var(--muted)':'')+'"><code>' +
      esc(sha.slice(0,8)) + '</code> ' + esc(title) + '</span>' +
      '<button data-move="-1" data-index="'+i+'" aria-label="Выше" '+(!i?'disabled':'')+'>↑</button>' +
      '<button data-move="1" data-index="'+i+'" aria-label="Ниже" '+(i===steps.length-1?'disabled':'')+'>↓</button></div>').join('');
    const first = steps.find(s=>s.action!=='drop');
    submit.disabled = !['pick','edit'].includes(first?.action);
    info.textContent = submit.disabled ? 'Первым оставьте pick или edit' :
      'Коммитов в плане - '+steps.length+'     Будут удалены - '+steps.filter(s=>s.action==='drop').length;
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
      info.textContent += ' - Изменятся SHA ветки '+plan.branch+'. Проверьте порядок и действия.';
      submit.textContent = 'Переписать историю';
      return;
    }
    if (path !== state.path || pending) return;
    submit.disabled = true;
    box.close();
    try {
      await mutate('action',{path,op:'rebase-apply',value:JSON.stringify(plan)},'Интерактивный rebase - проверьте состояние ветки','branches');
    } catch (e) { failure(e); }
  };
  draw();
  list.querySelector('select')?.focus();
}
