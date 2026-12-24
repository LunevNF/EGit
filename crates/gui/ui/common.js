const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const paths = {
  list: 'M3 5h1M8 5h13M3 12h1M8 12h13M3 19h1M8 19h13',
  tree: 'M3 3h7v5H3zM6 8v11h7M6 12h7M13 10h8v4h-8zM13 17h8v4h-8z',
  incoming: 'M12 3v17M5 13l7 7 7-7',
  outgoing: 'M12 21V4M5 11l7-7 7 7',
  swap: 'M3 8h17l-4-4M21 16H4l4 4',
  server: 'M3 3h18v7H3zM3 14h18v7H3zM7 6.5h1M7 17.5h1',
  split: 'M3 4h18v16H3zM12 4v16',
  inline: 'M3 4h18v16H3zM3 12h18',
  prev: 'M6 15l6-6 6 6',
  next: 'M6 9l6 6 6-6',
  back: 'M20 12H4m7-7-7 7 7 7',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  wrap: 'M3 6h18M3 12h14a3 3 0 0 1 0 6h-5m3-3-3 3 3 3M3 18h4',
  edit: 'M3 5h10M3 11h7M3 17h4M10 21l1-5L20 7l3 3-9 9z',

  commands: 'M9 9H6a3 3 0 1 1 3-3v12a3 3 0 1 1-3-3h12a3 3 0 1 1-3 3V6a3 3 0 1 1 3 3H9',
  search: 'M18 18l4 4 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  terminal: 'M4 5l7 7-7 7M13 19h8',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  branch: 'M6 3v12M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 9q0 7-9 8',
  box: 'M3 6l9-4 9 4v12l-9 4-9-4zM3 6l9 5 9-5M12 11v11',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  mouse: 'M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0zM12 3v6',
  spark: 'M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3M19 2v6m-3-3h6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  folder: 'M2 5h8l2 3h10v12H2z',
  plus: 'M5 12h14M12 5v14',
  down: 'M6 9l6 6 6-6',
  up: 'M12 18V3m-6 6 6-6 6 6M4 17v4h16v-4',
  pull: 'M12 3v14m-6-6 6 6 6-6M4 17v4h16v-4',
  file: 'M5 2h10l4 4v16H5zM9 12h6m-6 4h6',
  pr: 'M6 8a3 3 0 1 1 0-6 3 3 0 1 1 0 6v8a3 3 0 1 1 0 6 3 3 0 1 1 0-6M18 16a3 3 0 1 1 0 6 3 3 0 1 1 0-6V9q0-4-5-4m3-3-3 3 3 3',
  tag: 'M3 3h9l10 10-9 9L3 12zM8 8h.1',
  check: 'M3 13l6 6L21 5',
  close: 'M5 5l14 14M19 5 5 19',
  graph: 'M4 4v16M4 10q0 4 6 4h4q5 0 5 6M19 4v4q0 3-4 3',
  sync: 'M3 11a9 9 0 0 1 16-5l2 3m0-6v6h-6M21 13A9 9 0 0 1 5 18l-2-3m0 6v-6h6',
};
const icon = (name, size = 17) =>
  name
    ? `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
    : '';
document
  .querySelectorAll('[data-icon]')
  .forEach((n) => n.insertAdjacentHTML('afterbegin', icon(n.dataset.icon)));
const btn = (id, label, i = '', cl = '') =>
  `<button data-do="${id}" class="${cl}">${icon(i)}${label}</button>`;
function syncCount(status, incoming) {
  const count = incoming ? status.behind : status.ahead;
  if (!status.upstream || status.upstream_gone || !count) return '';
  const label = incoming ? t('ui.incoming') : t('ui.outgoing');
  const direction = incoming ? 'incoming' : 'outgoing';
  return `<small class="syncCount ${direction}" aria-label="${label} ${count}">${icon(direction, 15)}${count}</small>`;
}

function syncBar(status, terminal = false) {
  const attr = terminal ? 'data-action' : 'data-do';
  const target = status.upstream || 'origin/' + status.branch;
  const item = (op, text, glyph, hint, count = '', disabled = false) =>
    `<button type="button" class="syncAction" ${attr}="${op}" title="${esc(hint)}" aria-label="${esc(text + '. ' + hint)}"${disabled ? ' disabled' : ''}>` +
    (count || icon(glyph)) + '<span>' + text + '</span></button>';
  if (!status.upstream && status.hasOrigin === false)
    return (terminal ? '' : item('server', t('ui.connectServer'), 'server', t('ui.setUpRemoteRepository'))) +
      item('publish', t('ui.publish'), 'up', t('ui.createARemoteRepositoryOr'));
  const fetch = item('fetch', t('ui.fetch'), 'sync', t('ui.refreshRemoteReferencesWithoutChanging'));
  const gone = status.upstream_gone;
  const pull = item('pull', t('ui.pull'), 'pull', gone ? t('ui.remoteBranchRemoved') : !status.upstream
    ? t('ui.noTrackingBranch') : t('ui.pullHint',{count:status.behind,target}),
    syncCount(status, true), gone || !status.upstream);
  const push = item('push', status.upstream ? t('ui.push') : t('ui.publish'), 'up',
    gone ? t('ui.checkTrackingBranch') + ' ' + target : status.upstream ? t('ui.pushHint',{count:status.ahead,target}) : t('ui.publishHint',{target}),
    syncCount(status, false), gone);
  return fetch + pull + push;
}

const colors = ['a', 'blue', 'purple', 'gold', 'red'];
const tone = (i) => 'style="--c:var(--' + colors[i % 5] + ')"';
const avatar = (i, name = '') =>
  `<span class="avatar" ${tone(i)} title="${esc(name)}">${esc(
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0])
      .join(''),
  )}</span>`;
const tag = (s, i = 0) =>
  `<span class="tag" ${tone(i)} title="${esc(s)}">${icon('branch', 12)}<span class="ell">${esc(s)}</span></span>`;

const dateFormats = new Map();
function shortCommitDate(date) {
  const day = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(day.getTime())) return date;
  const lang = uiLanguage();
  if (!dateFormats.has(lang)) {
    dateFormats.set(lang, new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, {
      timeZone:'UTC', calendar:'gregory', year:'2-digit', month:'2-digit', day:'2-digit',
    }));
  }
  // Keep the numeric fields in logical order inside isolated date cells.
  return dateFormats.get(lang).format(day).replace(/[\u200e\u200f\u061c]/g, '');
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

// Each Git command commits its own index update. Report partial success so the
// user can review it without rolling back earlier or concurrent edits.
async function stageFiles(path, rows, staged) {
  if (rows.some((row) => row.conflict)) throw Error(t('ui.resolveConflictsOneFileAtLabel'));
  for (const [done, row] of rows.entries()) {
    try {
      await invoke('stage', { path, file: row.path, staged });
    } catch (error) {
      throw Error(`${t('ui.processed')} ${done} ${t('ui.of')} ${rows.length}${t('ui.stoppedAtFile')} ${row.path}.\n${error}`);
    }
  }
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
