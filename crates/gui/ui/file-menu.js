'use strict';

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

  function open(event, keyboard) {
    const item = event.target.closest('.item');
    const anchor = item?.querySelector(selector);
    if (!anchor || !main.contains(anchor) || pending || box.open) return;
    const index = Number(anchor.dataset.do.slice(5));
    const row = patches[index];
    if (!row?.path) return;
    const working = state.view === 'changes' && row === state.working[index];
    const target = {path:state.path,index,row,version:revision};
    event.preventDefault();
    event.stopPropagation();
    dismiss?.();
    const menu = document.createElement('div');
    menu.className='projectMenu fileMenu';
    menu.popover='manual';
    menu.setAttribute('role','menu');
    menu.setAttribute('aria-label',row.path);
    menu.innerHTML=commandsFor(row,working).map(([id,label,glyph]) =>
      `<button type="button" role="menuitem" tabindex="-1" data-file-command="${id}">${window.hubIcon(glyph)}${esc(t(label))}</button>`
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
      if (!anchor.isConnected) return message(t('files.stale'));
      execute(button.dataset.fileCommand,target).catch(showError);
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

  document.addEventListener('contextmenu',e=>open(e,!e.clientX&&!e.clientY));
  document.addEventListener('keydown',e=>{
    if (e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')) open(e,true);
  },true);
})();
