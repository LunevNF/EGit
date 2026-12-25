'use strict';

function pickedFiles() {
  return state.working.filter((_, i) => state.picked.has(i));
}

function pickFile(index, order, range, toggle) {
  const {picked, pickAnchor} = state;
  const start = order.indexOf(pickAnchor ?? state.file);
  const end = order.indexOf(index);
  if (!toggle) picked.clear();
  if (range && start >= 0 && end >= 0) {
    for (const id of order.slice(Math.min(start,end), Math.max(start,end)+1)) picked.add(id);
    return;
  }
  state.pickAnchor = index;
  if (picked.has(index)) picked.delete(index);
  else picked.add(index);
}

function syncFileSelection() {
  const master = main.querySelector('[data-pick-all]');
  if (!master) return;
  const {picked,working} = state;
  const count = picked.size;
  master.checked = count === working.length;
  master.indeterminate = count > 0 && !master.checked;
  master.setAttribute('aria-label', t(master.checked ? 'ui.clearAll' : 'ui.selectAll'));
  master.parentElement.dataset.tip = master.getAttribute('aria-label') + ' (Ctrl+A)';
  master.nextElementSibling.textContent = count + '/' + working.length;
  main.querySelector('[data-batch]').disabled = !count;
  for (const input of main.querySelectorAll('[data-pick]')) {
    input.checked = picked.has(Number(input.dataset.pick));
    input.closest('.item').classList.toggle('picked', input.checked);
  }
  const rows = count ? pickedFiles() : working;
  for (const add of [true,false]) {
    const op = add ? 'stageAll' : 'unstageAll';
    const button = main.querySelector('[data-do="'+op+'"]');
    const eligible = rows.filter(row => (row.mode !== 'staged') === add);
    button.disabled = !eligible.length || eligible.some(row => row.conflict);
    const label = t(count ? (add ? 'ui.stage' : 'ui.unstage') : (add ? 'ui.stageAll' : 'ui.unstageAll'));
    button.setAttribute('aria-label', label);
    button.dataset.tip = label + ' (' + eligible.length + ')';
    button.querySelector('span').textContent = label;
  }
}

function pickAllFiles(all) {
  state.pickAnchor = null;
  state.picked = new Set(all ? state.working.keys() : []);
  syncFileSelection();
}

function bindFileSelection(tree) {
  syncFileSelection();
  const master = main.querySelector('[data-pick-all]');
  master.onchange = () => pickAllFiles(master.checked);
  // Shift may leave Chromium in keyboard focus mode during a mouse range.
  tree.onmousedown = event => {
    if (event.button === 0 && (event.shiftKey || event.ctrlKey || event.metaKey) &&
        event.target.closest('.item')) {
      event.preventDefault();
      if (tree.contains(document.activeElement)) document.activeElement.blur();
    }
  };
  tree.onclick = event => {
    const input = event.target.closest('.item')?.querySelector('[data-pick]');
    if (!input || pending) return;
    const checkbox = event.target === input;
    const toggle = event.ctrlKey || event.metaKey;
    // Shift follows the displayed tree order and skips closed subtrees.
    const order = event.shiftKey ? [...tree.querySelectorAll('[data-pick]')]
      .filter(el => !el.closest('details:not([open])')).map(el => Number(el.dataset.pick)) : [];
    pickFile(Number(input.dataset.pick), order, event.shiftKey, toggle || (checkbox && !event.shiftKey));
    syncFileSelection();
    if (checkbox || toggle || event.shiftKey) event.stopPropagation();
  };
}


(() => {
  const selector = 'button[data-do^="file:"]';
  const errors = {
    EGIT_FILE_UNSAFE:'files.unsafe', EGIT_FILE_STALE:'files.stale',
    EGIT_FILE_EDITOR:'files.editorError', EGIT_FILE_IO:'files.ioError',
  };
  let dismiss;

  // A commit, comparison or PR can describe a different file from the local
  // checkout. Never offer working-tree operations from a snapshot.
  function commandsFor(row, working) {
    const choices = [['view','ui.diffAction','file']];
    if (working && !row.deleted) choices.push(['edit','files.edit','edit']);
    if (working) {
      if (row.conflict) choices.push(['resolve','ui.resolveConflicts','git-merge']);
      else choices.push(row.mode === 'staged'
        ? ['index','ui.unstageFile','list-minus']
        : ['index','ui.stageFile','list-plus']);
    }
    if (row.mode !== 'untracked') choices.push(['history','ui.fileHistory','history']);
    choices.push(['copy','files.copy','copy']);
    if (working && !row.conflict) {
      if (row.mode === 'worktree' && ['M','D'].includes(row.code))
        choices.push(['discard','files.discard','undo-2']);
      if (!row.deleted) choices.push(['delete','files.delete','trash-2']);
    }
    return choices;
  }

  function showError(reason) {
    const [code,...rest] = String(reason).split('\n');
    failure(Object.hasOwn(errors,code) ? [t(errors[code]), ...rest].join('\n') : reason);
  }

  function restoreFocus(path, file, mode) {
    if (state.path !== path || state.view !== 'changes' || box.open) return;
    let index = state.working.findIndex(row => row.path === file && row.mode === mode);
    if (index < 0) index = state.working.findIndex(row => row.path === file);
    const target = main.querySelector('.item [data-do="file:' + (index < 0 ? state.file : index) + '"]');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'nearest'});
  }

  async function change(path, op, file, value=file) {
    lock(true);
    try {
      const backup = await action(op,value,path);
      const note = t(op === 'file-delete' ? 'files.deleted' : 'files.restored');
      state.log.unshift(note + ': ' + file + (backup ? '\n' + backup : ''));
      await openRepo(path,false,{view:'changes'});
      return backup;
    } finally { lock(false); }
  }

  async function execute(command, target) {
    const {path,index,row,version} = target;
    const file = row.path;
    const valid = () => !pending && state.path === path && version === revision && patches[index] === row;
    if (!valid()) return message(t('files.stale'));
    switch (command) {
      case 'view': return route('file:' + index);
      case 'history': return fileHistory(file);
      case 'copy':
        try {
          await navigator.clipboard.writeText(file);
          return message(t('files.copied'));
        } catch {
          return dialog(t('files.copy'),file);
        }
      case 'edit': return action('file-edit',file,path);
      case 'resolve': return advanced('conflict',{file});
      case 'index':
        await stageRow(index);
        return restoreFocus(path,file,row.mode==='staged'?'worktree':'staged');
      case 'discard':
      case 'delete': break;
      default: return;
    }
    const remove = command === 'delete';
    const title = t(remove?'files.delete':'files.discard');
    const warning = t(remove?'files.confirmDelete':'files.confirmDiscard');
    const confirm = dialog(title, file+'\n\n'+warning, title);
    box.querySelector('button[value=no]')?.focus();
    if (!await confirm) return;
    if (!valid()) return message(t('files.stale'));
    state.currentFiles.set('changes',index);
    const backup = await change(path, 'file-' + command, file);
    if (state.path !== path || box.open) return;
    if (backup) {
      const result = dialog(t(remove?'files.deleted':'files.restored'),
        file+'\n\n'+t('files.backup')+'\n'+backup, remove ? t('files.recover') : '');
      const close = box.querySelector('button[value=no]');
      if (close) close.textContent = t('ui.close');
      const recover = await result;
      if (remove && recover && state.path === path && !pending)
        await change(path,'file-recover',file,JSON.stringify({file,backup}));
    } else message(t('files.restored'));
    restoreFocus(path,file,'worktree');
  }

  function groups(rows) {
    const safe = rows.filter(row => !row.conflict);
    return {
      stage: safe.filter(row => row.mode !== 'staged'),
      unstage: safe.filter(row => row.mode === 'staged'),
      copy: [...new Map(rows.map(row => [row.path,row])).values()],
      discard: safe.filter(row => row.mode === 'worktree' && ['M','D'].includes(row.code)),
      delete: safe.filter(row => row.mode !== 'staged' && !row.deleted),
    };
  }

  const bulkCommands = [
    ['stage','ui.stage','list-plus'], ['unstage','ui.unstage','list-minus'],
    ['copy','files.paths','copy'], ['discard','files.discard','undo-2'],
    ['delete','files.removeMany','trash-2'],
  ];

  async function runGroup(command, target) {
    const {path, version, batch, working} = target;
    const valid = () => !pending && state.path === path && state.working === working &&
      state.view === 'changes' && revision === version;
    if (!valid()) return message(t('files.stale'));
    const rows = batch[command];
    if (!rows?.length) return;
    const names = rows.map(row => row.path).join('\n');
    if (command === 'copy') {
      try {
        await navigator.clipboard.writeText(names);
        return message(t('files.copied'));
      } catch { return dialog(t('files.paths'),names); }
    }
    if (command === 'stage' || command === 'unstage') return stageAll(command === 'stage', rows);
    const remove = command === 'delete';
    const title = t(remove ? 'files.removeMany' : 'files.discard') + ' (' + rows.length + ')';
    const confirm = dialog(title, t('files.keepIndex') + '\n\n' + names, title);
    box.querySelector('button[value=no]')?.focus();
    if (!await confirm) return;
    if (!valid()) return message(t('files.stale'));
    lock(true);
    const backups = [];
    let done = 0, error;
    try {
      for (const row of rows) {
        const backup = await action('file-' + command, row.path, path);
        if (backup) backups.push(backup);
        done++;
      }
    } catch (reason) {
      error = String(reason);
    } finally {
      try { await openRepo(path, false, {view:'changes'}); }
      finally { lock(false); }
    }
    const report = t('ui.processed') + ' ' + done + ' / ' + rows.length +
      (backups.length ? '\n\n' + t('files.backup') + '\n' + backups.join('\n') : '');
    state.log.unshift(title + '\n' + report);
    if (error) return showError(error + '\n' + rows[done].path + '\n' + report);
    dialog(title, report);
  }

  function open(event, keyboard, toolbar = null) {
    const item = toolbar || event.target.closest('.item');
    const anchor = toolbar || item?.querySelector(selector);
    if (!anchor || !main.contains(anchor) || pending || box.open) return;
    const index = toolbar ? state.picked.values().next().value : Number(anchor.dataset.do.slice(5));
    const row = patches[index];
    if (!row?.path) return;
    const working = state.view === 'changes' && row === state.working[index];
    if (working && state.picked && !state.picked.has(index)) {
      pickFile(index, [], false, false);
      syncFileSelection();
    }
    const target = {path:state.path,index,row,version:revision};
    if (working && state.picked?.size > 1) {
      target.batch = groups(pickedFiles());
      target.working = state.working;
    }
    event.preventDefault();
    event.stopPropagation();
    dismiss?.();
    const menu = document.createElement('div');
    menu.className='projectMenu fileMenu';
    menu.popover='manual';
    menu.setAttribute('role','menu');
    menu.setAttribute('aria-label',target.batch ? t('files.actions') : row.path);
    const choices = target.batch ? bulkCommands.filter(([id]) => target.batch[id].length) : commandsFor(row,working);
    menu.innerHTML=choices.map(([id,label,glyph]) =>
      `<button type="button" role="menuitem" tabindex="-1" data-file-command="${id}">${window.hubIcon(glyph)}${esc(t(label))}${target.batch ? ' (' + target.batch[id].length + ')' : ''}</button>`
    ).join('');
    const buttons = Array.from(menu.children);
    const origin = keyboard && item.contains(document.activeElement) ? document.activeElement : anchor;
    const outside = e => { if (e.target===window || !menu.contains(e.target)) close(); };
    function close(refocus=false) {
      if (dismiss !== close) return;
      dismiss=undefined;
      window.removeEventListener('pointerdown',outside,true);
      window.removeEventListener('scroll',outside,true);
      window.removeEventListener('resize',outside);
      window.removeEventListener('blur',outside);
      item.classList.remove('fileMenuTarget');
      anchor.removeAttribute('aria-expanded');
      anchor.removeAttribute('aria-haspopup');
      menu.remove();
      if (refocus && origin.isConnected) origin.focus({preventScroll:true});
    }
    dismiss=close;
    menu.onkeydown=e=>{
      e.stopPropagation();
      if (e.key==='Escape'||e.key==='Tab') {
        if (e.key==='Escape') e.preventDefault();
        close(true);
        return;
      }
      const n=buttons.indexOf(e.target), count=buttons.length;
      const to={ArrowDown:(n+1)%count,ArrowUp:(n+count-1)%count,Home:0,End:count-1};
      if (Object.hasOwn(to,e.key)) {
        e.preventDefault();
        buttons[to[e.key]].focus();
      } else if (e.key.length === 1 && e.key !== ' ' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const letter=e.key.toLocaleLowerCase();
        const next=buttons.slice(n+1).concat(buttons.slice(0,n+1));
        next.find(button=>button.textContent.trim().toLocaleLowerCase().startsWith(letter))?.focus();
      }
    };
    menu.onclick=e=>{
      const button=e.target.closest('button');
      if (!button) return;
      e.stopPropagation();
      close(true);
      if (!main.contains(anchor) && target.working !== state.working) return message(t('files.stale'));
      const run = target.batch ? runGroup : execute;
      run(button.dataset.fileCommand,target).catch(showError);
    };
    document.body.append(menu);
    menu.showPopover?.();
    item.classList.add('fileMenuTarget');
    anchor.setAttribute('aria-haspopup','menu');
    anchor.setAttribute('aria-expanded','true');
    const rect=anchor.getBoundingClientRect();
    const gap=6;
    const x=keyboard ? rect.right+gap : event.clientX;
    const y=keyboard ? rect.top : event.clientY;
    const right=innerWidth-menu.offsetWidth-gap;
    const bottom=innerHeight-menu.offsetHeight-gap;
    const left=(keyboard ? rect.left : x)-menu.offsetWidth-gap;
    menu.style.left=Math.max(gap,Math.min(right,x<=right?x:left))+'px';
    menu.style.top=Math.max(gap,Math.min(bottom,y<=bottom||keyboard?y:y-menu.offsetHeight-gap))+'px';
    buttons[0].focus({preventScroll:true});
    window.addEventListener('pointerdown',outside,true);
    window.addEventListener('scroll',outside,true);
    window.addEventListener('resize',outside);
    window.addEventListener('blur',outside);
  }

  document.addEventListener('click', e => {
    const button = e.target.closest('[data-batch]');
    if (button && state.view === 'changes' && state.picked.size) open(e,true,button);
  });
  document.addEventListener('contextmenu',e=>open(e,!e.clientX&&!e.clientY));
  document.addEventListener('keydown',e=>{
    if ((e.key === 'Escape' || e.code === 'KeyA') && state.view === 'changes' &&
        state.picked && !box.open && !pending && !dismiss && !editorOptions.focus &&
        !document.querySelector('dialog[open],.projectMenu,.dropdownMenu') && main.querySelector('[data-pick-all]') &&
        !e.target.closest('.canvas,[role=textbox]') &&
        !e.target.closest('textarea,input:not([type=checkbox]),[contenteditable]')) {
      const all = (e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyA';
      if (all || (e.key === 'Escape' && state.picked.size)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        pickAllFiles(all);
        return;
      }
    }
    if (e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')) open(e,true);
  },true);
})();
