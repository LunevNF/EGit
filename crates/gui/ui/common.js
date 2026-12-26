const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const icon = (name, size = 17) => window.explorerIcon(({incoming:'behind',outgoing:'ahead'})[name] || name, size);
document
  .querySelectorAll('[data-icon]')
  .forEach((n) => n.insertAdjacentHTML('afterbegin', icon(n.dataset.icon)));
const btn = (id, label, i = '', cl = '') =>
  `<button data-do="${id}" class="${cl}">${icon(i)}${label}</button>`;
// Dialog commands share a stable hit area, icon size and semantic button style.
function dialogAction(op, label, glyph='', primary=false) {
  return `<button type="button" class="dialog-action${primary?' primary':''}" data-op="${esc(op)}">${glyph?icon(glyph,16):''}${esc(label)}</button>`;
}
function branchDelta(branch) {
  if (branch.behind == null) return t('batch.unmerged');
  const render = (field, label) => {
    const count = branch[field];
    if (!count) return '';
    return `<span aria-label="${esc(t(label))} ${esc(count)}">${icon(field,14)}${esc(count)}</span>`;
  };
  return `<span class="branchDelta" dir="ltr">${render('behind','ui.incoming')}${render('ahead','ui.outgoing')}</span>`;
}
function syncCount(status, incoming) {
  const count = incoming ? status.behind : status.ahead;
  if (!status.upstream || status.upstream_gone || !count) return '';
  const label = incoming ? t('ui.incoming') : t('ui.outgoing');
  const direction = incoming ? 'incoming' : 'outgoing';
  return `<small class="syncCount ${direction}" aria-label="${label} ${count}">${icon(incoming ? 'behind' : 'ahead', 14)}${count}</small>`;
}

function syncBar(status, terminal = false) {
  const attr = terminal ? 'data-action' : 'data-do';
  const target = status.upstream || 'origin/' + status.branch;
  const item = (op, text, glyph, hint, disabled = false) => {
    const count = op === 'push' ? status.ahead : op === 'pull' ? status.behind : 0;
    const show = status.upstream && !disabled && Number.isInteger(count) && count > 0;
    const badge = show ? `<span class="syncBadge" aria-hidden="true">${count > 99 ? '99+' : count}</span>` : '';
    return `<button type="button" class="syncAction" ${attr}="${op}" data-tip-detail="${esc(hint)}" aria-label="${esc(text)}${show ? ' (' + count + ')' : ''}"${disabled ? ' disabled' : ''}>${icon(glyph)}${badge}</button>`;
  };
  const refresh = item('refresh', t('batch.refresh'), 'sync', t('batch.local'));
  if (!status.upstream && status.hasOrigin === false)
    return refresh + (terminal ? '' : item('server', t('ui.connectServer'), 'server', t('ui.setUpRemoteRepository'))) +
      item('publish', t('ui.publish'), 'up', t('ui.createARemoteRepositoryOr'));
  const fetch = item('fetch', t('ui.fetch'), 'fetch', t('ui.refreshRemoteReferencesWithoutChanging'));
  const gone = status.upstream_gone;
  const pull = item('pull', t('ui.pull'), 'pull', gone ? t('ui.remoteBranchRemoved') : !status.upstream
    ? t('ui.noTrackingBranch') : t('ui.pullHint',{count:status.behind,target}),
    gone || !status.upstream);
  const push = item('push', status.upstream ? t('ui.push') : t('ui.publish'), 'up',
    gone ? t('ui.checkTrackingBranch') + ' ' + target : status.upstream ? t('ui.pushHint',{count:status.ahead,target}) : t('ui.publishHint',{target}),
    gone);
  return refresh + fetch + pull + push;
}

const colors = ['a', 'blue', 'purple', 'gold', 'red'];
const tone = (i) => 'style="--c:var(--' + colors[i % 5] + ')"';
function avatar(name,commit) {
  const initials = name.trim().split(/\s+/).slice(0,2)
    .map(word => Array.from(word)[0]).join('').toUpperCase();
  // Color is attached to the monogram, never to the order of loaded commits.
  let color = 0;
  for (const letter of initials) color = (color * 31 + letter.codePointAt(0)) % colors.length;
  const ref = commit ? 'data-avatar="'+esc(commit.hash)+'" ' : '';
  return '<span class="avatar" aria-hidden="true" ' + ref + tone(color) + '>' + esc(initials) + '</span>';
}
// Resolve visible authors only. Scope photos to the checkout and Gravatar preference.
const authorPhotos = (() => {
  const cache = new Map(), pending = new Set(), visible = new Set();
  const records = new WeakMap();
  let active = 0;
  function paint(node,src) {
    if (!node.isConnected) return;
    const previous = node.querySelector('img');
    if (previous?.src === src) return;
    const img = document.createElement('img');
    img.alt = '';
    img.onload = () => {
      if (previous) previous.replaceWith(img);
      node.classList.add('loaded');
    };
    img.onerror = () => img.remove();
    img.src = src;
    if (!previous) node.append(img);
  }
  function valid(src) {
    return typeof src==='string' && /^data:image\/(jpeg|png|gif|webp);base64,/.test(src);
  }
  function remember(key,src,until) {
    cache.delete(key);
    if (cache.size>=Math.max(128,visible.size)) cache.delete(cache.keys().next().value);
    cache.set(key,{src,until});
  }
  function update() {
    for (const node of visible) {
      if (!node.isConnected) { visible.delete(node); continue; }
      const {key,path,hash,gravatar,email} = records.get(node);
      if (gravatar !== (localStorage.gravatar !== 'off')) continue;
      const entry = cache.get(key);
      if (entry?.src) paint(node,entry.src);
      if (pending.has(key) || entry?.until > Date.now()) continue;
      // Disk hits must not wait behind slow network requests for other authors.
      if (!entry || entry.until !== 0) {
        pending.add(key);
        invoke('cached_avatar',{path,hash,gravatar,email}).catch(()=>null).then(hit=>{
          const src = valid(hit?.[0]) ? hit[0] : null;
          remember(key,src || entry?.src,src && !hit[1] ? Date.now()+1800000 : 0);
          pending.delete(key);
          update();
        });
        continue;
      }
      if (active >= 3) continue;
      active++;
      pending.add(key);
      invoke('commit_avatar',{path,hash,gravatar}).catch(()=>null).then(src=>{
        const fresh = valid(src);
        remember(key,fresh ? src : entry.src,Date.now()+(fresh?1800000:60000));
        pending.delete(key);
        active--;
        update();
      });
    }
  }
  if (typeof IntersectionObserver==='undefined') return ()=>{};
  const observer = new IntersectionObserver(entries=>{
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    update();
  });
  return (root,path,rows)=>{
    if (!root || !path) return;
    const gravatar = localStorage.gravatar !== 'off';
    const commits = new Map(rows.map(c=>[c.hash,c]));
    for (const node of root.querySelectorAll('[data-avatar]')) {
      const hash=node.dataset.avatar, c=commits.get(hash);
      if (!c) continue;
      const email=c.original_email || c.email || '';
      const key=JSON.stringify([path,gravatar,email.trim().toLowerCase() || hash,c.linked_emails]);
      records.set(node,{key,path,hash,gravatar,email});
      const entry=cache.get(key);
      if(entry?.src && entry.until>Date.now()) paint(node,entry.src);
      observer.observe(node);
    }
  };
})();

// Decorations are exact tips, never infer a branch from ancestry.
function commitNames(c) {
  return (c?.refs || c?.ref || '').split(', ').filter(Boolean)
    .map(name => name.replace(/^(HEAD -> |tag: )/, ''));
}
function refText(s) {
  return s.startsWith('HEAD -> ') ? 'HEAD <span class="refDirection">'+icon('back',12)+'</span> '+esc(s.slice(8)) : esc(s);
}
const tag = (s, i = 0, counts = '', glyph = 'branch') =>
  `<span class="tag" data-ref-name="${esc(s.replace(/^HEAD -> /,''))}" ${tone(i)} data-tip="${esc(s.replace(/^HEAD -> /,'HEAD / '))}">${icon(glyph, 12)}<span class="ell">${refText(s)}</span>${counts}</span>`;

const dateFormats = new Map();
function shortCommitDate(date) {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const day = new Date(dateOnly ? date + 'T00:00:00' : date);
  if (!Number.isFinite(day.getTime())) return date;
  const lang = uiLanguage();
  if (!dateFormats.has(lang)) {
    dateFormats.set(lang, new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, {
      calendar:'gregory', year:'2-digit', month:'2-digit', day:'2-digit',
    }));
  }
  // Keep the numeric fields in logical order inside isolated date cells.
  const label = dateFormats.get(lang).format(day).replace(/[\u200e\u200f\u061c]/g, '');
  return dateOnly ? label : label + ' ' + day.toTimeString().slice(0, 8);
}

function workingRows(files) {
  const rows = [];
  for (const { path, index, worktree } of files) {
    if (['UU', 'AA', 'DD', 'AU', 'UA', 'DU', 'UD'].includes(index + worktree)) {
      rows.push({ path, code: 'U', mode: 'worktree', partial: false, conflict: true, blocks: 0 });
      continue;
    }
    const both = index.trim() && index !== '?' && worktree.trim();
    const append = (code, mode) =>
      rows.push({
        path,
        code,
        mode,
        partial: !!both,
        created: ['A', '?'].includes(code),
        deleted: code === 'D',
        blocks: 0,
      });
    if (worktree.trim()) append(worktree, worktree === '?' ? 'untracked' : 'worktree');
    if (index.trim() && index !== '?') append(index, 'staged');
  }
  return rows;
}

// A single request keeps the whole selection in one Git index transaction.
async function stageFiles(path, rows, staged) {
  if (!rows.length) return;
  if (rows.some(row => row.conflict)) throw Error(t('ui.resolveConflictsOneFileAtLabel'));
  if (rows.length === 1) return invoke('stage', {path, file:rows[0].path, staged});
  return invoke('stage_files', {path, files:rows.map(row => row.path), staged});
}

// Split on LF only. JS multiline anchors would treat a CR or U+2028 in source
// text as a new Git record. Keep the original bytes represented by raw for git apply.
function parseGitPatch(text, keepLines) {
  return text.split(/(?<=\n)(?=diff --(?:git|cc|combined) )/).filter(Boolean).map((raw) => {
    const lines = raw.split('\n');
    if (!lines.at(-1)) lines.pop();
    const first = lines.findIndex((line) => line.startsWith('@@'));
    const header = lines.slice(0, first < 0 ? lines.length : first);
    const field = (prefix) => header.find((line) => line.startsWith(prefix))?.slice(prefix.length);
    let path = lines[0].replace(/^diff --git a\/(.*?) b\/\1$/, '$1')
      .replace(/^diff --(?:git|cc|combined) /, '');
    const next = field('+++ ');
    const previous = field('--- ');
    try {
      // Binary and mode-only changes can have a quoted path but no +++ header.
      const quoted = /^diff --git "(?:[^"\\]|\\.)*" ("(?:[^"\\]|\\.)*")$/.exec(lines[0]);
      path = window.patchFilename(next || '') || window.patchFilename(previous || '') ||
        window.patchFilename(field('rename to ') || field('copy to ') || '', false) ||
        window.patchFilename(quoted?.[1] || '') || path;
    } catch {
      // Preserve the Git header when the filename cannot be decoded as UTF-8.
    }
    let blocks = 0, added = 0, removed = 0;
    for (let i = first; i >= 0 && i < lines.length; i++) {
      if (lines[i].startsWith('@@ -')) blocks++;
      else if (lines[i][0] === '+') added++;
      else if (lines[i][0] === '-') removed++;
    }
    const patch = {
      path, raw, added, removed, blocks,
      created: previous === '/dev/null' || field('new file mode ') !== undefined,
      deleted: next === '/dev/null' || field('deleted file mode ') !== undefined,
      editable: header.some((line) => /^index \w+\.\.\w+ 100(?:644|755)$/.test(line)) &&
        !raw.includes('\ufffd'),
    };
    if (keepLines) patch.lines = lines;
    return patch;
  });
}

window.setupSyncButtons = container => {
  const commands = container.querySelector('.scopeSelection .scopeCommands');
  const local = container.querySelector('.catalogSync > .scopeCommands');
  if (!commands || !local) return;
  commands.prepend(...local.children);
  local.remove();
  commands.classList.add('syncIcons');
  const glyphs = {refresh:'sync', fetch:'fetch', pull:'pull', push:'up', stop:'close'};
  for (const button of commands.querySelectorAll('button')) {
    button.setAttribute('aria-label', button.textContent.trim());
    button.removeAttribute('title');
    button.innerHTML = icon(glyphs[button.dataset.command]);
  }
};
window.syncTipDetail = button => {
  if (button.dataset.command === 'refresh') return t('batch.local');
  if (button.dataset.command === 'fetch' && !button.disabled)
    return t('ui.refreshRemoteReferencesWithoutChanging') + '\n' + t('catalog.repos') + ': ' + button.dataset.targetCount;
  if (!button.dataset.command) return button.dataset.tipDetail;
  const count = button.closest('.catalogSync')?.querySelector('.scopeSelection label')?.textContent;
  return button.disabled ? t('batch.visible') : count;
};

async function withRefreshIndicator(work) {
  document.body.dataset.syncBusy = 'refresh';
  try { return await work(); }
  finally { delete document.body.dataset.syncBusy; }
}

// Group only the displayed choices. Keep saved IDs and native select indices stable.
function groupThemes(entries, id) {
  const dark = [], light = [];
  for (const entry of entries) (window.lightPaletteIds.has(id(entry)) ? light : dark).push(entry);
  return { entries:dark.concat(light), split:dark.length };
}

function labelThemeGroups(items, split) {
  for (const [start,end,key] of [[0,split,'ui.darkThemes'],[split,items.length,'ui.lightThemes']]) {
    if (start === end) continue;
    const label = document.createElement('div');
    label.className = 'paletteHeading';
    label.textContent = t(key) + ' (' + (end - start) + ')';
    items[start].before(label);
  }
}

// The last row of either section can be shorter than the others.
function themeDestination(items, index, key) {
  if (key === 'Home') return 0;
  if (key === 'End') return items.length - 1;
  const from = items[index];
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const right = getComputedStyle(from).direction === 'rtl' ? -1 : 1;
    const next = index + (key === 'ArrowRight' ? right : -right);
    return items[next] ? next : index;
  }
  const step = key === 'ArrowDown' ? 1 : -1;
  let next = index;
  while (items[next] && items[next].offsetTop === from.offsetTop) next += step;
  if (!items[next]) return index;
  let best = next;
  for (let i = next; items[i]?.offsetTop === items[next].offsetTop; i += step) {
    if (Math.abs(items[i].offsetLeft - from.offsetLeft) < Math.abs(items[best].offsetLeft - from.offsetLeft)) best = i;
  }
  return best;
}
