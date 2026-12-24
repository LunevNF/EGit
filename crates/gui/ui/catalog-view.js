'use strict';

window.catalogToolbar = (root, actions) => `
  <div class="catalogTools">
    <div class="catalogRoot"><h1>${t('ui.projects')}</h1>${root}</div>
    <div class="catalogNavigation">
      <label class="catalogSearch">${icon('search',15)}<input type="search" id="query" aria-label="${t('catalog.scope')}" placeholder="${t('ui.nameBranchPath')}"></label>
      <div class="catalogActions">${actions}</div>
    </div>
  </div>`;

window.mountCatalog = (container, options) => {
  const model = {query: '', selected: options.root, ...options};
  const key = window.projectKey;
  const collapsed = new Set(model.collapsed || []);
  let folders = [], rows = [];
  let tree;
  container.classList.add('catalogView');
  container.innerHTML = `
    <aside class="catalogFolders">
      <div class="catalogLabel">${icon('tree')} <b></b></div>
      <div class="catalogNodes"></div>
    </aside>
    <section class="catalogRepos">
      <div class="catalogSync"></div>
      <div class="catalogRows"></div>
    </section>`;
  const find = selector => container.querySelector(selector);
  const nodes = find('.catalogNodes'), list = find('.catalogRows'), query = container.parentElement.querySelector('#query');
  query.value = model.query;
  const sync = window.catalogSync(container, model, () => update({}));
  function paint() {
    const chosen = key(model.selected || model.root);
    const current = folders.find(f => key(f.path) === chosen) || tree;
    const words = model.query.trim().toLowerCase().replaceAll('\\', '/').split(/\s+/).filter(Boolean);
    const filtered = new Set(!words.length ? model.items : model.items.filter(p => {
      const data = [p.name,sync.branch(p),p.path,p.kind].join(' ').toLowerCase().replaceAll('\\', '/');
      return words.every(w => data.includes(w));
    }));
    const matches = current.items.filter(p => filtered.has(p));
    sync.paint(current, matches);
    function folder(node, depth) {
      const count = node.items.filter(p => filtered.has(p)).length;
      if (words.length && !count && node !== tree && node !== current) return '';
      const closed = collapsed.has(key(node.path));
      const i = node.index;
      const label = node === tree ? t('ui.allProjects') : node.name;
      return `<div class="catalogNode${node === current ? ' selected' : ''}" style="--level:${depth}">
        ${node.children.length ? `<button class="catalogArrow" data-fold="${i}" aria-label="${esc(label)}" aria-expanded="${!closed}">${icon('down',14)}</button>` : '<span></span>'}
        <button data-folder="${i}" title="${esc(node.path)}" aria-pressed="${node === current}">
          ${icon(node === tree ? 'tree' : 'folder',16)}<span dir="auto">${esc(label)}</span><small>${count}</small>
        </button></div>` + (closed ? '' : node.children.map(child => folder(child, depth + 1)).join(''));
    }
    const html = folder(tree, 0) + (tree.other ? folder(tree.other, 0) : '');
    if (nodes.innerHTML !== html) nodes.innerHTML = html;
    const title = find('.catalogLabel b');
    title.textContent = current === tree ? t('catalog.folders') : current === tree.other ? current.name :
      current.path.slice(tree.path.length).replace(/^[\\/]+/, '') || current.name;
    title.title = current === tree.other ? current.name : current.path;
    const sections = window.projectSections(current === tree.other ? '' : current.path,
      matches.filter(sync.match));
    rows = sections.map(row => row.project);
    sync.visible(rows);
    const empty = model.busy ? 'ui.findingProjects' : words.length ? 'ui.noResultsTryPartOf' :
      current.items.length ? 'ui.noResultsTryPartOf' : model.scanned ? 'catalog.none' : 'catalog.empty';
    let group = '';
    const rendered = sections.map(({project:p,folder:relative},i) => {
      const heading = relative && relative !== group ? `<div class="catalogGroup">${icon('folder',15)}<bdi>${esc(relative)}</bdi></div>` : '';
      group = relative;
      return heading + `<div class="catalogRepo${key(p.path) === key(model.active || '') ? ' active' : ''}">
        <label class="repoSelect"><input type="checkbox" data-index="${i}" data-view="select" aria-label="${esc(p.path)}" ${sync.checked(p) ? 'checked' : ''}></label>
        <button data-index="${i}" data-view="history" title="${esc(p.path)}">${icon('box',16)}<bdi>${esc(p.name)}</bdi>
          <span class="catalogBranch">${icon('branch',14)}<bdi>${esc(sync.branch(p) || '?')}</bdi></span></button>
        ${sync.row(p)}
        <button data-index="${i}" data-view="history" title="${t('ui.history')}" aria-label="${t('ui.history')}">${icon('clock',15)}<span>${t('ui.history')}</span></button>
        <button data-index="${i}" data-view="changes" title="${t('ui.changes')}" aria-label="${t('ui.changes')}">${icon('file',15)}<span>${t('ui.changes')}</span></button>
      </div>`;
    }).join('');
    list.innerHTML = rendered || `<div class="empty">${t(empty)}</div>`;
  }
  function update(data) {
    const finishedScan = model.busy && data.busy === false;
    const loadedCache = (data.restored || !model.items.length) && data.items?.length && !data.busy;
    Object.assign(model,data);
    tree = window.projectTree(model.root, model.items);
    if (tree.outside.length) tree.other = {name:t('catalog.other'),path:'@outside',children:[],items:tree.outside};
    folders = [];
    function index(node) {
      node.index = folders.push(node) - 1;
      node.children.forEach(index);
    }
    index(tree);
    if (tree.other) index(tree.other);
    const focused = container.contains(document.activeElement) ? document.activeElement : null;
    const focusedPath = folders.length && focused?.dataset.index !== undefined ? rows[focused.dataset.index]?.path : null;
    const previous = list.scrollTop;
    paint();
    list.scrollTop = previous;
    if ((finishedScan && !model.cancelled) || loadedCache) sync.auto();
    if (focusedPath) {
      const i = rows.findIndex(p => p.path === focusedPath);
      list.querySelector(`[data-index="${i}"][data-view="${focused.dataset.view}"]`)?.focus({preventScroll:true});
    }
  }
  nodes.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    const {folder,fold} = button.dataset;
    const path = folders[folder ?? fold].path;
    if (fold !== undefined) {
      const id = key(path);
      if (collapsed.has(id)) collapsed.delete(id);
      else collapsed.add(id);
      model.onFold?.([...collapsed]);
    } else {
      model.selected = path;
      model.onSelect?.(path);
      list.scrollTop = 0;
    }
    paint();
    if (folder !== undefined) sync.select();
    nodes.querySelector(folder !== undefined ? `[data-folder="${folder}"]` : `[data-fold="${fold}"]`)?.focus({preventScroll:true});
  };
  list.onchange = e => {
    if (e.target.dataset.view === 'select') sync.toggle(rows[e.target.dataset.index],e.target.checked);
  };
  list.onclick = e => {
    const b = e.target.closest('button[data-index]');
    if (b) model.onOpen(rows[b.dataset.index],b.dataset.view);
  };
  query.oninput = () => {
    model.query = query.value;
    model.onQuery?.(query.value);
    paint();
    list.scrollTop = 0;
  };
  query.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const first = list.querySelector('button');
      if (e.key === 'Enter') first?.click();
      else first?.focus();
    }
  };
  container.onkeydown = e => {
    if (!['ArrowDown','ArrowUp'].includes(e.key) || e.target === query) return;
    const selector = nodes.contains(e.target) ? '[data-folder]' : e.target.dataset.view === 'select' ? '.repoSelect input' : '.catalogRepo > button:first-of-type';
    const choices = [...container.querySelectorAll(selector)];
    const i = choices.indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    choices[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
  };
  update({});
  nodes.querySelector('.selected')?.scrollIntoView({block:'nearest'});
  sync.auto();
  return {update,stop:sync.stop};
};
