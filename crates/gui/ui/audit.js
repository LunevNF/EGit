async function approveIndexChange(rows,staged) {
  const paths = [...new Set(rows.filter(r=>r.partial).map(r=>r.path))];
  if (!paths.length) return true;
  const path = state.path;
  const label = t(staged?'ui.stage':'ui.unstage');
  return await dialog(label,t('audit.partial')+'\n\n'+paths.join('\n'),label) && path===state.path;
}

// Non-modal contextual tools. Keep the underlying view and its scroll position.
function auditPanel(title, html, anchor) {
  document.querySelector('.auditPanel')?.dismiss();
  const panel = document.createElement('section');
  panel.className = 'auditPanel';
  panel.popover = 'manual';
  panel.setAttribute('role','region');
  panel.setAttribute('aria-label',title);
  panel.innerHTML = '<div class="auditTop"><strong>'+esc(title)+'</strong><button type="button" data-dismiss data-tip="'+
    esc(t('ui.close'))+'" aria-label="'+esc(t('ui.close'))+'">'+icon('close')+'</button></div>'+html;
  const opener = anchor || document.activeElement;
  const controller = new AbortController();
  const events = {signal:controller.signal};
  panel.dismiss = (restore=true) => {
    if (!panel.isConnected) return;
    controller.abort();
    panel.remove();
    panel.onDismiss?.();
    if (restore && opener?.isConnected) opener.focus({preventScroll:true});
  };
  panel.querySelector('[data-dismiss]').onclick = () => panel.dismiss();
  panel.onkeydown = e => {
    e.stopPropagation();
    if (e.key==='Escape') { e.preventDefault(); panel.dismiss(); }
  };
  document.addEventListener('pointerdown', e => {
    if (!panel.contains(e.target) && !e.target.closest('.egOptions,.egDropdown,.egSelectMenu,.filePicker,[role=listbox],dialog[open]:not(#workspace)')) panel.dismiss(false);
  },events);
  const host = document.querySelector('dialog[open]#workspace') || document.body;
  host.append(panel);
  if (host!==document.body) host.addEventListener('close',()=>panel.dismiss(false),events);
  panel.showPopover();
  function position() {
    if (!anchor?.isConnected || !anchor.getClientRects().length) return;
    const rect = anchor.getBoundingClientRect();
    panel.style.right = 'auto';
    panel.style.left = Math.max(6,Math.min(innerWidth-panel.offsetWidth-6,rect.left))+'px';
    panel.style.top = Math.max(6,Math.min(innerHeight-panel.offsetHeight-6,rect.bottom+5))+'px';
  }
  position();
  window.addEventListener('resize',position,events);
  panel.querySelector('input,textarea,button:not([data-dismiss])')?.focus({preventScroll:true});
  if (!panel.contains(document.activeElement)) panel.querySelector('[data-dismiss]').focus();
  return panel;
}
const loggedActions = new Map();
function auditResult(title,text,options={}) {
  const entry = title+'\n'+text;
  state.log.unshift(entry);
  if (options.folder || options.run) loggedActions.set(entry, {...options,path:state.path});
  return showAuditLog([entry]);
}
function showAuditLog(entries=state.log) {
  const panel = auditPanel(t('ui.operationsLabel').replace(/[:：]\s*$/, ''),'<input type="search" aria-label="'+esc(t('ui.search'))+'" placeholder="'+esc(t('ui.search'))+'"><div class="auditItems"></div>');
  const list = panel.querySelector('.auditItems');
  const input = panel.querySelector('input');
  input.oninput = () => {
    list.replaceChildren();
    const query = input.value.toLowerCase();
    for (const entry of entries) {
      if (!entry || !entry.toLowerCase().includes(query)) continue;
      const item = document.createElement('div');
      const body = document.createElement('pre');
      showErrorText(body,entry);
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'inlineIcon';
      copy.dataset.tip = t('about.copy');
      copy.setAttribute('aria-label',copy.dataset.tip);
      copy.innerHTML = icon('copy',16);
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(entry);
          copy.innerHTML = icon('check',16);
          setTimeout(()=>{copy.innerHTML=icon('copy',16);},1200);
        } catch {
          const range = document.createRange();
          range.selectNodeContents(body);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
      };
      item.append(copy,body);
      const opts = loggedActions.get(entry);
      if (opts && opts.path===state.path) {
        const button = document.createElement('button');
        button.textContent = opts.folder ? t('audit.downloads') : opts.label;
        button.onclick = async () => {
          if (opts.path!==state.path || pending) return;
          try {
            if (opts.folder) return await invoke('open_downloads');
            panel.dismiss();
            await opts.run();
            loggedActions.delete(entry);
          } catch(error) { failure(error); }
        };
        item.append(button);
      }
      list.append(item);
    }
    if (!list.childElementCount) list.textContent = t(query?'ui.noResultsTryPartOf':'ui.noActionsInThisSession');
  };
  input.oninput();
  if (entries!==state.log) panel.querySelector('pre')?.scrollIntoView({block:'nearest'});
  return panel;
}
function suggestDraft(field,text,append) {
  if (!field?.isConnected) return;
  document.querySelector('.auditDraft')?.remove();
  const choice = document.createElement('div');
  choice.className = 'auditDraft';
  choice.innerHTML = '<pre>'+esc(text)+'</pre><button type="button">'+t('ui.addToDraft')+'</button><button type="button">'+t('audit.ignore')+'</button>';
  field.before(choice);
  choice.onclick = e => {
    if (!e.target.closest('button')) return;
    if (e.target===choice.querySelector('button')) append();
    choice.remove();
    field.focus();
  };
}
