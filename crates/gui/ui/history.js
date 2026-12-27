const short = (hash) => hash?.slice(0, 8) || '';
const entries = () => state.commits || [];
const validHash = (value) => /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(value);
let selectionToken = 0;
let detailToken = 0;
async function loadHistory(id, returnToGraph = false) {
  const { path, historyFile: file } = state;
  if (!state.commits) {
    main.innerHTML = '<div class="empty">' + t('ui.loadingHistory') + '</div>';
    const page = await historyRequest(path,file);
    if (id !== revision) return;
    state.pager = pageState(page);
    const commits = state.commits = page.rows.map(desktopCommit);
    if (page.total>commits.length && state.selected && !commits.some(c=>c.hash===state.selected)) {
      state.pager.seek=state.selected;
      state.pager.restore=state.graphScroll;
    }
    state.commit = Math.max(
      0,
      commits.findIndex((c) => c.hash === state.selected),
    );
    if (state.selected && !commits.some(c=>c.hash===state.selected)) state.graphScroll = 0;
    if (state.scope && !state.pager.seek && commits.length===page.total) {
      const match = state.scopeRef
        ? commits.find(c=>c.refs.split(', ').includes(state.scopeRef))
        : commits.find(c=>c.hash===state.scope && c.refs);
      state.scope = match?.hash || '';
    }
  }
  historyView();
  const scroll = $('.scroll');
  if (state.graphScroll != null) scroll.scrollTop = state.graphScroll;
  else $('#rows .on')?.scrollIntoView({ block: 'nearest' });
  if (returnToGraph) {
    requestAnimationFrame(() => {
      if (id === revision && document.activeElement === document.body)
        $('#rows .on')?.focus({ preventScroll: true });
    });
  }
  const target = state;
  scroll.onscroll = () => {
    if (!scroll.isConnected) return;
    target.graphScroll = scroll.scrollTop;
    if (nearHistoryEnd(scroll)) nextHistory(true);
  };
  if (!file && !state.paths && state.filter) loadPaths(id);
}
function desktopCommit(c) {
  return {...c,by:c.author,ref:c.refs,age:shortCommitDate(c.date)};
}
function nextHistory(scroll=false) {
  const target=state, pager=target.pager, rows=entries(), id=revision;
  if (!pager || pager.busy) return;
  if (scroll && pager.limit < (pager.matches || 0)) {
    pager.limit+=historyBatch;
    drawRows();
    return;
  }
  const full=()=>Boolean(target.filter?.trim() || target.historySort || target.scope || target.outsideFilter || pager.seek);
  if (!scroll && !full()) return;
  return extendHistory(target,rows,()=>target===state && revision===id,full,desktopCommit,()=>{
    if (pager.seek) {
      const found=rows.findIndex(c=>c.hash===pager.seek);
      if (found>=0) target.commit=found;
      pager.seek=null;
    }
    if (target.scope) {
      const match=rows.find(c=>target.scopeRef ? c.refs.split(', ').includes(target.scopeRef) : c.hash===target.scope && c.refs);
      target.scope=match?.hash || '';
    }
    const select=$('#scope');
    if(select) {
      select.innerHTML=scopeOptions(rows);
      select.value=target.scope;
    }
    if (!full()) pager.limit=rows.length;
    drawRows();
    if (pager.restore!=null) {
      $('.timeline .scroll').scrollTop=pager.restore;
      delete pager.restore;
    }
  },()=>openRepo(target.path,false,{view:'history',historyFile:target.historyFile}));
}
function scopeOptions(rows) {
  return '<option value="">'+t('ui.allBranches')+'</option>'+rows.filter(c=>c.ref)
    .map(c=>'<option value="'+esc(c.hash)+'">'+esc(c.ref)+'</option>').join('');
}
async function loadPaths(id) {
  if (state.paths || state.searchBusy === id) return;
  const target = state;
  target.searchBusy = id;
  try {
    const raw = await action('paths');
    if (id !== revision || target !== state) return;
    target.paths = parseHistoryPaths(raw);
    if (id === revision && state.filter) drawRows();
  } catch (e) {
    if (id === revision) message(String(e));
  } finally {
    if (target.searchBusy === id) target.searchBusy = null;
  }
}
function fileHistory(file) {
  state.historyFile = file;
  Object.assign(state, { commits: null, inspected: null, scope: '', filter: '', pair: [], graphScroll: 0 });
  return render('history');
}
async function getPatch(mode, a, b = '') {
  return parsePatch(await invoke('diff', { path: state.path, mode, a, b, file: state.historyFile || '' }));
}
function parentChoice(c) {
  if (c.parents.length < 2) return '';
  return (
    '<select aria-label="' + t('ui.mergeParent') + '" id="parent">' +
    c.parents
      .map(
        (p, n) =>
          '<option value="' +
          n +
          '" ' +
          (p === c.parent ? 'selected' : '') +
          '>' + t('ui.parent') + ' ' +
          (n + 1) +
          ' - ' +
          short(p) +
          '</option>',
      )
      .join('') +
    '</select>'
  );
}
async function resolveCommit(hash) {
  const known = entries().find(c => c.hash === hash) || state.snapshot?.endpoints?.find(c => c?.hash === hash);
  if (known || !hash) return known;
  return invoke('commit_details', {path:state.path,hash}).catch(() => undefined);
}
async function showCommit(parentIndex = 0) {
  const c = state.view === 'revision' ? state.snapshot : entries()[state.commit];
  if (!c) return;
  const previousFile = state.view === 'revision' ? patches[state.file]?.path : null;
  const token = ++selectionToken,
    id = revision;
  const parent = c.parents[parentIndex];
  const parentDetails = resolveCommit(parent);
  const files =
    parentIndex === 0 && state.inspected?.hash === c.hash
      ? state.inspected.files
      : parent
        ? await getPatch('pair', parent, c.hash)
        : await getPatch('commit', c.hash);
  const baseCommit = await parentDetails;
  if (token !== selectionToken || id !== revision) return;
  if (state.view === 'history' && c !== entries()[state.commit]) return;
  if (previousFile) state.file = Math.max(0, files.findIndex(file => file.path === previousFile));
  state.snapshot = { ...c, files, parent, baseCommit };
  return render('revision');
}
function manualPair() {
  const slot = (key, n) =>
    '<label>' +
    key +
    ' ' + t('ui.fullSha') + '<input name="' +
    key +
    '" value="' +
    esc(state.pair[n] || '') +
    '" required pattern="([a-fA-F0-9]{40}|[a-fA-F0-9]{64})"></label>';
  modal(
    t('ui.compareTwoCommits'),
    '<form id="manual">' +
      slot('A', 0) +
      slot('B', 1) +
      '<button class="primary">' + t('ui.compareA') + ' <span class="refDirection">'+icon('back',14)+'</span> B</button></form>',
  );
  $('#manual').onsubmit = (e) => {
    e.preventDefault();
    state.pair = ['A', 'B'].map((k) => e.target.elements[k].value.toLowerCase());
    $('dialog').close();
    dispatch('compare');
  };
}
async function openPair(reverse = false, requestedFile = '') {
  const [first, second] = state.pair;
  const [a, b] = reverse ? [second, first] : [first, second];
  if (!validHash(a) || !validHash(b)) return manualPair();
  const token = ++selectionToken,
    id = revision;
  if (state.view === 'history') {
    state.beforePair = state.file;
    state.graphScroll = $('.scroll')?.scrollTop ?? state.graphScroll;
  }
  const current = () => token === selectionToken && id === revision &&
    first === state.pair[0] && second === state.pair[1];
  let files;
  try {
    files = await pairFiles(a, b);
  } catch (error) {
    if (current()) throw error;
    return;
  }
  if (!current()) return;
  const endpoints = await Promise.all([resolveCommit(a),resolveCommit(b)]);
  if (!current()) return;
  const file = reverse ? patches[state.file]?.path : requestedFile;
  state.pair = [a, b];
  state.file = Math.max(
    0,
    files.findIndex((p) => p.path === file),
  );
  state.snapshot = { a, b, files, endpoints };
  return render('pair');
}
// The count and the editor often request the same comparison before Git returns.
function pairFiles(a, b) {
  const target = state;
  const key = [state.historyFile, a, b].join(':');
  if (target.pairCache?.key === key) return target.pairCache.promise;
  const promise = getPatch('pair', a, b).catch(error => {
    if (target.pairCache?.promise === promise) target.pairCache = null;
    throw error;
  });
  target.pairCache = { key, promise };
  return promise;
}
function pairLabel(hash, side) {
  const name = state.pair.every(id => state.versionPair?.has(id)) && state.versionPair?.get(hash);
  return (name ? name + ' / ' : side + ' - ') + short(hash);
}
function pairInfo(a, b) {
  const label = (hash, k) =>
    '<p><b>' +
    esc(pairLabel(hash,k)) +
    '</b>' +
    esc(state.snapshot.endpoints?.find(c => c?.hash === hash)?.title || entries().find(c => c.hash === hash)?.title || '') +
    '</p>';
  return (
    '<div class="pairInfo">' +
    label(a, 'A') +
    label(b, 'B') +
    btn('reverse', t('ui.swapAAndB'), 'swap', 'outline') +
    '</div>'
  );
}
async function locate(hash) {
  if (!entries().some((c) => c.hash === hash)) {
    const token = ++selectionToken,
      id = revision;
    const [files,commit] = await Promise.all([
      getPatch('commit', hash), invoke('commit_details',{path:state.path,hash}),
    ]);
    const parent = commit.parents[0];
    const baseCommit = await resolveCommit(parent);
    if (token !== selectionToken || id !== revision) return;
    state.snapshot = { ...commit, files, parent, baseCommit };
    return render('revision');
  }
  delete state.outsideFilter;
  state.selected = hash;
  state.commit = entries().findIndex((c) => c.hash === hash);
  Object.assign(state, { filter: '', scope: '', graphScroll: null });
  return render('history');
}
function pairBar() {
  const [a, b] = state.pair;
  const slot = (hash, k) =>
    hash
      ? btn('locate:' + hash, '<b>' + k + '</b><code>' + short(hash) + '</code>', '', 'anchor ' + k)
      : btn('manual', k === 'A' ? t('ui.selectA') : t('ui.selectB'), '', 'anchor emptySlot');
  return `<div class="pair"><div class="row"><h3>${t('ui.comparison')}</h3><div class="spacer"></div>${symbol('mergePreview',t('ops.checkMerge'),'pr')}${a ? btn('clearPair', t('ui.reset'), '', 'dim') : ''}</div>
  <div class="pairSlots">${slot(a, 'A')}${b ? symbol('reverse', t('ui.swapAAndB'), 'swap') : '<span class="refDirection">'+icon('back',14)+'</span>'}${slot(b, 'B')}</div>
  ${b ? btn('compare', t('ui.compareA') + ' <span class="refDirection">'+icon('back',14)+'</span> B', 'split', 'primary') : '<small>' + (a ? t('ui.selectBInTheGraph') : t('ui.markAAndBTo')) + '</small>'}
  </div>`;
}
async function loadDetail(c, token, id) {
  const files = state.inspected?.hash === c.hash ? state.inspected.files : await getPatch('commit', c.hash);
  if (token !== detailToken || id !== revision) return;
  state.inspected = { hash: c.hash, files };
  patches = files;
  const ids = files.map((_, n) => n);
  if (!ids.includes(state.file)) state.file = 0;
  $('#changed').innerHTML =
    `<div class="row"><h3>${t('ui.fileCount',{count:ids.length})}</h3>${fileLayoutSwitch()}<span class="spacer"></span>${totals(ids)}</div>
  <div class="commitFiles">${fileList(ids).html}</div>
  <div class="commitActions">
    ${ids.length ? btn('file:' + state.file, t('ui.diffAction'), 'file', 'primary') : ''}
    ${btn('reviewNew', t('ui.createPr'), 'pr', 'outline')}
    ${state.pro ? `<button class="outline revertAction" data-do="revert" aria-label="${t('ui.revertCommit')}" title="${t('ui.revertCommit')}">${icon('back')}<span>${t('ui.revertCommit')}</span></button>` : ''}
  </div>`;
  const list = $('#changed .commitFiles');
  trackFolders(list);
  const selected = $('#changed .selected');
  if (list && selected && selected.offsetTop + selected.offsetHeight > list.clientHeight)
    list.scrollTop = selected.offsetTop + selected.offsetHeight - list.clientHeight;
}

function ancestors(rows, hash) {
  const visible = new Set([hash]);
  for (const row of rows) if (visible.has(row.hash)) row.parents.forEach((h) => visible.add(h));
  return visible;
}
// Split long links at row boundaries so every edge stays attached while scrolling.
function rails(rows) {
  const dense = compactHistory();
  const height = dense ? 22 : 50;
  const mid = height / 2;
  const bend = dense ? 6 : 13;
  const drawings = rows.map(() => '');
  const indices = new Map(rows.map((c, i) => [c.hash, i]));
  const maxLane = rows.reduce((max,c)=>Math.max(max,c.lane),1);
  const x = (lane) => 13 + lane * Math.min(22, 70 / maxLane);
  const path = (lane, to, y, end, color) =>
    `<path d="M${x(lane)} ${y} C${x(lane)} ${y + bend} ${x(to)} ${end - bend} ${x(to)} ${end}" stroke="var(--${colors[color % colors.length]})" fill="none" stroke-width="${dense ? 1.7 : 2.4}"/>`;
  rows.forEach((c, i) =>
    c.parents.forEach((hash, n) => {
      const j = indices.get(hash);
      if (j === undefined || j <= i) return;
      const lane = c.lane,
        parent = rows[j].lane,
        via = n ? parent : lane;
      drawings[i] += path(lane, via, mid, height, via);
      for (let k = i + 1; k < j; k++) drawings[k] += path(via, via, 0, height, via);
      drawings[j] += path(via, parent, 0, mid, via);
    }),
  );
  return rows.map((commit, i) => {
    const merge = commit.parents.length > 1;
    const radius = merge ? (dense ? 5 : 7) : (dense ? 3.5 : 5);
    const center = `cx="${x(commit.lane)}" cy="${mid}"`;
    const color = `var(--${colors[commit.lane % colors.length]})`;
    const dot = merge ? `<circle ${center} r="${dense ? 2 : 3}" fill="${color}"/>` : '';
    return `<svg class="rail" width="92" height="${height}" aria-hidden="true">${drawings[i]}<circle ${center} r="${radius}" fill="var(--bg)" stroke="${color}" stroke-width="${dense ? 1.8 : 2.6}"/>${dot}</svg>`;
  });
}
function resizeHistorySearch() {
  const input = $('#needle');
  if (input) input.placeholder = innerWidth <= 1100 ? t('ui.search') : (input.dataset.tip || input.title);
}
window.addEventListener?.('resize', resizeHistorySearch);

function historyView() {
  const filter = state.filter;
  if (state.historyFile)
    $('#top').insertAdjacentHTML(
      'beforeend',
      '<div class="tools">' +
        btn('allCommits', t('ui.allCommits'), 'back') +
        '<strong class="ell">' +
        esc(state.historyFile) +
        '</strong>' +
        btn('blame', t('ui.blame'), 'file') +
        '</div>',
    );
  const all = entries();
  $('#body').className = 'timeline';
  $('#historyBar').innerHTML = `
 <div class="historyTools">
 <h2>${t('ui.history')}</h2>
 <select aria-label="${t('ui.historyBranch')}" id="scope"><option value="">${t('ui.allBranches')}</option>${all
   .filter((c) => c.ref)
   .map((c) => '<option value="' + esc(c.hash) + '">' + esc(c.ref) + '</option>')
   .join('')}</select>
 <label class="findLog">${icon('search')}<input type="search" aria-label="${t('ui.searchHistory')}" id="needle" placeholder="${t('ui.messageAuthorShaPath')}" value="${esc(filter)}"></label>
 </div>`;
  $('#body').innerHTML = `<section class="log">
 <div class="scroll"><div class="logHead"><span>A/B</span>${historyHeader('graph',t('ui.graph'))}${historyHeader('title',t('ui.commit'))}${historyHeader('by',t('ui.author'))}${historyHeader('hash','SHA')}${historyHeader('date',t('ui.date'))}</div><div id="rows"></div></div>
 <div class="historyHint"><button data-do="manual" title="${t('ui.enterAnyTwoShas')}">${t('ui.aAndBSelectCommits')}: ${t('ui.compare')}</button> <span class="spacer"></span><kbd>Ctrl</kbd> ${t('ui.clickSelectsAPair')}</div>
 </section><aside id="details"></aside>`;
  $('.logHead').onclick = event => {
    const key = event.target.closest('[data-history-sort]')?.dataset.historySort;
    if (!key) return;
    state.historySort = key === 'graph' ? null : {
      key, desc: state.historySort?.key === key ? !state.historySort.desc : key === 'date'
    };
    drawRows();
    $('.timeline .scroll').scrollTop = 0;
  };
  const steps = $('#top .nextSteps');
  if (steps) {
    const hint = $('.historyHint');
    const manual = hint.querySelector('[data-do="manual"]');
    hint.replaceChildren(steps);
    if (manual) hint.append(manual);
  }
  const scope = $('#scope');
  scope.value = state.scope || '';
  scope.title = scope.selectedOptions[0]?.textContent || '';
  $('#needle').title = $('#needle').placeholder;
  resizeHistorySearch();
  scope.onchange = () => {
    scope.title = scope.selectedOptions[0]?.textContent || '';
    state.scope = scope.value;
    const refs = all.find(c=>c.hash===state.scope)?.ref?.split(', ') || [];
    state.scopeRef = refs.find(ref=>ref.startsWith('HEAD -> ')) || refs[0] || '';
    drawRows();
  };
  $('#needle').oninput = (e) => {
    state.filter = e.target.value;
    if (state.filter && !state.historyFile) loadPaths(revision);
    drawRows();
  };
  drawRows();
}
function workingRow() {
  // A partially staged path has two patches but is still one changed file.
  const count = state.status?.files?.length || 0;
  if (!count || state.outsideFilter || state.historyFile || state.scope || state.filter?.trim()) return '';
  return `<button class="workingRow" data-do="changes">
    <span class="workingCount" aria-label="${t('ui.fileCount',{count})}">${icon('file',15)}${count}</span>
    <strong class="ell">${t('ui.uncommitted')}</strong>
  </button>`;
}

function historyHeader(key, label) {
  const count = key === 'title' ? '<small class="count" id="matches"></small>' : '';
  return `<span><button class="sortColumn" data-history-sort="${key}" data-tip="${label}">${label}${count}<i></i></button></span>`;
}

function sortCommits(rows, sort) { return orderedHistory(rows,sort); }

function drawRows() {
  const active = document.activeElement;
  const focused = active?.matches('.entry,.choose') && active.dataset.do;
  const filter = state.filter;
  const all = entries(),
    visible = state.scope ? ancestors(all, state.scope) : null;
  const words = filter.trim().toLowerCase().split(/\s+/);
  const indices = new Map();
  let rows = all.filter((c, index) => {
    indices.set(c, index);
    if (!historyAuditMatch(state,c) || (visible && !visible.has(c.hash))) return false;
    if (!filter) return true;
    const text = [c.ref, c.title, c.hash, c.by, c.email, c.original_author, c.original_email, c.mapped_email, ...(c.linked_emails||[]), c.date, c.age, ...(state.paths?.get(c.hash) || [])]
      .join(' ')
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const pager=state.pager;
  if (pager) {
    const key=JSON.stringify([state.scope,state.filter,state.historySort,state.outsideFilter?.hash]);
    if (pager.key!==key) {
      pager.key=key;
      pager.limit=historyBatch;
    }
    pager.matches=rows.length;
    if (all.length<pager.total && !pager.busy && !pager.failed) nextHistory();
  }
  $('#matches').textContent=historyCount(pager,all.length,rows.length);
  sortCommits(rows, state.historySort);
  if (pager && rows.length>pager.limit) {
    if (!state.historySort && !state.filter && !state.scope) pager.limit=Math.max(pager.limit,state.commit+1);
    rows=rows.slice(0,pager.limit);
  }
  for (const button of document.querySelectorAll('.logHead [data-history-sort]')) {
    const active = button.dataset.historySort === (state.historySort?.key || 'graph');
    button.setAttribute('aria-pressed',active);
    const desc = state.historySort?.desc;
    button.querySelector('i').innerHTML = active && state.historySort ? icon(desc ? 'next' : 'prev',13) : '';
    button.dataset.tip = button.textContent.trim() + (active && state.historySort ? ' (' + t(desc ? 'sort.desc' : 'sort.asc') + ')' : '');
  }
  // Alphabetical or strict wall-clock order cannot represent parent edges.
  const graph = state.historySort ? rows.map(() => '<span></span>') : rails(rows);
  if (rows.length && !rows.includes(all[state.commit])) state.commit = indices.get(rows[0]);
  const commits = rows
      .map((c, index) => {
        const n = indices.get(c),
          slot = state.pair.indexOf(c.hash);
        const name = c.by;
        return `<div data-history-hash="${esc(c.hash)}" class="logRow ${state.commit === n ? 'current' : ''} ${slot === 0 ? 'from' : slot === 1 ? 'to' : ''}">
 <button class="choose" data-do="pin:${n}" aria-pressed="${slot >= 0}" aria-label="${t('ui.choose')} ${esc(c.hash)} ${t('ui.forComparison')}" title="${t('ui.selectForComparison')}"><span>${slot < 0 ? '' : slot ? 'B' : 'A'}</span></button>
 <button class="entry ${state.commit === n ? 'on' : ''}" data-do="commit:${n}">
 ${graph[index]}<span class="subject"><span class="ell" title="${esc(c.title)}">${esc(c.title)}</span>${historyChips(state,c)}</span>
 <span class="who" data-tip="${esc(name)}" data-tip-detail="${esc(authorInfoText(c))}">${avatar(name,c)}<span class="ell">${esc(name)}</span></span><code>${short(c.hash)}</code><small>${esc(c.age)}</small></button></div>`;
      })
      .join('');
  $('#rows').innerHTML = workingRow() + commits ||
    '<div class="clean"><p>' + t('ui.noMatches') + '</p>' +
      btn('reset', t('ui.clearFilters'), 'sync', 'outline') +
      '</div>';
  authorPhotos($('#rows'),state.path,rows);
  mountOutsideFilter(state,$('#rows'),drawRows);
  if (focused) ($('#rows [data-do="' + focused + '"]') || $('#rows .on'))?.focus({ preventScroll: true });
  if (!pager?.seek) detail();
}
function detail() {
  const c = entries()[state.commit];
  if (!$('#rows .on')) {
    detailToken++;
    $('#details').innerHTML = pairBar();
    return;
  }
  state.selected = c.hash;
  $('#details').innerHTML =
    `<div class="commitSummary"><div class="block">
 <div class="row commitMeta" data-history-hash="${esc(c.hash)}"><code class="sha" title="${esc(c.hash)}">${short(c.hash)}</code>${historyChips(state,c,'detail')}<small class="spacer" title="${esc(c.date)}">${esc(c.age)}</small></div>
 <h2 title="${esc(c.title)}">${esc(c.title)}</h2><div class="row authorInfo">${avatar(c.by,c)}<div data-tip="${esc(c.by)}" data-tip-detail="${esc(authorInfoText(c))}"><bdi>${esc(c.by)}</bdi>${c.email ? `<small dir="ltr">${esc(c.original_email||c.email)}</small>` : ''}</div>
 <button class="symbol" data-author-edit aria-label="${t('authors.profiles')}" data-tip="${t('authors.profiles')}">${icon('edit',16)}</button></div>
 <div class="row parents"><small>${c.parents.length ? t('ui.parents') : t('ui.initialCommit')}</small>${c.parents.map((hash) => btn('locate:' + hash, '<code>' + short(hash) + '</code>')).join('')}</div>
 <div class="bar">${btn('pin:' + state.commit, state.pair.includes(c.hash) ? t('ui.unmark') : !state.pair.length ? t('ui.selectA') : state.pair.length === 1 ? t('ui.selectB') : t('ui.replaceB'), 'split', 'outline')}<button class="outline" data-do="pick" data-tip="${esc(commitPickTip(c))}">${icon('copy',14)}${state.pro?'Cherry-pick':t('ui.cherryPick')}</button>${symbol('rewrite',t('ops.editCommit'),'edit')}</div></div>${pairBar()}</div>
 <div class="block" id="changed">${t('ui.loading')}</div>`;
  $('#details [data-author-edit]').onclick=()=>authorProfiles(state.path,c.email);
  authorPhotos($('#details'),state.path,[c]);
  const token = ++detailToken;
  if (state.pair.length === 2) {
    const [a, b] = state.pair;
    const button = $('[data-do=compare]');
    pairFiles(a, b)
      .then((files) => {
        if (token === detailToken && button.isConnected) button.append(' (' + files.length + ')');
      })
      .catch((e) => {
        if (button.isConnected) {
          const {summary,detail} = splitGitError(e);
          button.dataset.tip = summary;
          button.dataset.tipDetail = detail;
        }
      });
  }
  const id = revision;
  loadDetail(c, token, id).catch((e) => {
    if (token === detailToken && id === revision && $('#changed')) showErrorText($('#changed'),e);
  });
}
function pin(n) {
  const hash = entries()[n].hash;
  if (state.pair.includes(hash)) state.pair = state.pair.filter((h) => h !== hash);
  else state.pair = [...state.pair.slice(0, 1), hash];
  state.commit = n;
  const top = $('.scroll').scrollTop;
  drawRows();
  $('.scroll').scrollTop = top;
  $('#rows [data-do="pin:' + n + '"]')?.focus({ preventScroll: true });
}

function formatBlame(text, count) {
  if (count > 12000) return esc(text);
  return text
    .split('\n')
    .map((line) => {
      const parts = /^(\^?[0-9a-f]+)(.*?\d{4}-\d\d-\d\d\s+\d+\) )(.*)$/i.exec(line);
      return parts
        ? `<span class="good">${esc(parts[1])}</span><span class="attribution">${esc(parts[2])}</span>${esc(parts[3])}`
        : esc(line);
    })
    .join('\n');
}

async function blameView() {
  const { path, historyFile: file } = state;
  const id = frame('blame');
  const previous = state.blamePosition;
  const same = previous?.path === path && previous.file === file;
  main.innerHTML = `<div class="bar">${btn('history', t('ui.backToHistory'), 'back')}
 <h1>${t('ui.lineAuthors')}</h1><code class="good">HEAD</code><strong class="ell" title="${esc(file)}">${esc(file)}</strong></div>
 <section id="editor"><div class="empty">${t('ui.loadingAuthors')}</div></section>`;
  const editor = $('#editor');
  try {
    const raw = await invoke('action', { path, op: 'blame', value: file });
    if (id !== revision) return;
    if (!raw) {
      editor.innerHTML = '<div class="empty">' + t('ui.fileIsEmptyAtHead') + '</div>';
      return;
    }
    const text = raw.replace(/\n$/, '');
    const count = (text.match(/\n/g) || []).length + 1;
    editor.innerHTML = `<div class="bar">
 <span class="cap">${t('ui.commitAuthorDateLine')}</span>
 <form id="jump" class="row spacer"><label for="number">${t('ui.line')}</label>
 <input id="number" type="number" min="1" max="${count}" value="1" required>
 <small>${t('ui.of')} ${count}</small><button class="outline">${t('ui.go')}</button></form>
 <button id="enlarge" title="${t('ui.expandOrCollapseEsc')}" aria-label="${t('ui.toggleFullView')}">${icon('expand')}</button></div>
 <pre tabindex="0" id="blame" aria-label="${t('ui.lineAuthors')}">${formatBlame(text, count)}</pre>`;
    const code = $('#blame');
    const position = { path, file, top: 0, left: 0 };
    state.blamePosition = position;
    code.onscroll = () => {
      position.top = code.scrollTop;
      position.left = code.scrollLeft;
    };
    if (same) {
      code.scrollTop = previous.top;
      code.scrollLeft = previous.left;
      code.onscroll();
    }
    $('#jump').onsubmit = (e) => {
      e.preventDefault();
      code.scrollTop = ($('#number').valueAsNumber - 1) * parseFloat(getComputedStyle(code).lineHeight);
      code.focus({ preventScroll: true });
    };
    $('#enlarge').onclick = () => main.classList.toggle('expanded');
  } catch (error) {
    if (id === revision) editor.innerHTML = `<pre class="empty">${errorHtml(error)}</pre>`;
  }
}
