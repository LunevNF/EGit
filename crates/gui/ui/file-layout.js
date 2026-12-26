function fileLayoutSwitch() {
  const tree = localStorage.fileLayout === 'tree';
  const option = (mode, key, active) =>
    `<button type="button" class="symbol ${active ? 'on' : ''}" aria-pressed="${active}" title="${t(key)}" aria-label="${t(key)}" data-do="fileLayout:${mode}">${icon(mode)}</button>`;
  return '<span class="layoutSwitch">' + option('list', 'ui.fileListMode', !tree) +
    option('tree', 'ui.fileTreeMode', tree) + '</span>';
}

// Retain patch indices even for partially staged files with identical paths.
function fileRows(ids, renderRow, pathOf, selected, collapsed = new Set()) {
  const order = [];
  const row = (id, depth, flat) => {
    order.push(id);
    return renderRow(id, Math.min(depth, 6), flat);
  };
  if (localStorage.fileLayout !== 'tree')
    return { html: ids.map(id => row(id, 0, true)).join(''), order };

  const root = new Map();
  for (const id of ids) {
    const parts = pathOf(id).split('/');
    parts.pop();
    let dir = root;
    for (const part of parts) {
      if (!dir.has(part)) dir.set(part, new Map());
      dir = dir.get(part);
    }
    dir.set(id, null);
  }
  function draw(dir, prefix, depth) {
    let html = '';
    for (const [part, children] of dir) {
      if (!children) {
        html += row(part, depth, false);
        continue;
      }
      const path = prefix + part;
      const expanded = !collapsed.has(path) || pathOf(selected)?.startsWith(path + '/');
      html += `<details data-folder="${esc(path)}" ${expanded ? 'open' : ''}>
        <summary class="folder" data-depth="${Math.min(depth, 6)}" title="${esc(path)}">${icon('down', 13)}${icon('folder', 16)}<span class="ell">${esc(part)}</span></summary>
        ${draw(children, path + '/', depth + 1)}</details>`;
    }
    return html;
  }
  return { html: draw(root, '', 0), order };
}

// Keep the native select available for type-ahead and use its original indices.
function attachFilePicker(select) {
  if (!select.length || select.length < 2) return;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'browseFiles';
  trigger.title = t('ui.filesLabel');
  trigger.setAttribute('aria-label', trigger.title);
  trigger.innerHTML = icon('folder');
  const field = document.createElement('div');
  field.className = 'filePickerField';
  select.replaceWith(field);
  field.append(trigger, select);
  trigger.onclick = () => {
    if (select.disabled) return;
    const files = Array.from(select.options, option => option.text);
    const picker = document.createElement('dialog');
    picker.className = 'filePicker';
    picker.onkeydown = e => e.stopPropagation();
    const previous = localStorage.fileLayout;
    function paint() {
      const row = (i, depth, flat) => {
        const path = files[i], split = path.lastIndexOf('/');
        const folder = flat && split >= 0 ? '<small>' + esc(path.slice(0, split)) + '</small>' : '';
        return `<button data-index="${i}" data-depth="${depth}" title="${esc(path)}" aria-current="${select.selectedIndex === i}">
          <span>${esc(path.slice(split + 1))}</span>${folder}</button>`;
      };
      const {html} = fileRows(files.map((_, i) => i), row, i => files[i], select.selectedIndex);
      picker.innerHTML = `<div><strong>${t('ui.fileCount', { count: files.length })}</strong>${fileLayoutSwitch()}
        <button data-close>${t('ops.close')}</button></div><section>${html}</section>`;
      if (picker.search) { picker.prepend(picker.search); picker.search.oninput(); }
      picker.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
    }
    picker.onclick = async e => {
      e.stopPropagation();
      const button = e.target.closest('button');
      if (!button) return;
      if (button.dataset.do) {
        try {
          await setFileLayout(button.dataset.do.split(':')[1]);
          paint();
          picker.querySelector('[aria-pressed=true]').focus();
        } catch (error) {
          picker.close();
          failure(error);
        }
        return;
      }
      const index = Number(button.dataset.index);
      picker.close();
      if (Number.isInteger(index) && select.selectedIndex !== index) {
        select.selectedIndex = index;
        select.dispatchEvent(new Event('change'));
      }
    };
    picker.onclose = () => {
      picker.remove();
      trigger.focus({preventScroll:true});
      if (previous !== localStorage.fileLayout) {
        if (document.querySelector('#fileToolbar')) renderFiles();
        else if (document.querySelector('.fileTree')) openEditor();
        else if (document.querySelector('.commitFiles')) detail();
      }
    };
    document.body.append(picker);
    picker.popover = 'auto';
    picker.ontoggle = event=>{if(event.newState==='closed') picker.onclose();};
    picker.close = ()=>picker.hidePopover();
    picker.showPopover();
    const rect = trigger.getBoundingClientRect();
    picker.style.margin = '0';
    picker.style.left = Math.max(6,Math.min(innerWidth-picker.offsetWidth-6,rect.left))+'px';
    picker.style.top = Math.max(6,Math.min(innerHeight*.28-8,rect.bottom+4))+'px';
    paint();
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = t('ui.search');
    search.setAttribute('aria-label',search.placeholder);
    picker.prepend(search);
    search.oninput=()=>{
      const q=search.value.trim().toLowerCase();
      for (const item of picker.querySelectorAll('[data-index]')) item.hidden=!files[item.dataset.index].toLowerCase().includes(q);
      for (const group of picker.querySelectorAll('details')) {
        group.hidden=!group.querySelector('[data-index]:not([hidden])');
        if (q && !group.hidden) group.open=true;
      }
    };
    picker.search=search;
    picker.querySelector('[aria-current=true]')?.focus();
  };
}
