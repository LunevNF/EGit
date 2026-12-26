// Same review surface in both shells. Keep all remote input out of HTML.
(() => {
  const pageSize = 200;
  const drafts = new Map();

  function filename(raw, stripPrefix = true) {
    raw = raw.split('\t')[0];
    if (raw.startsWith('"')) {
      // Git quotes non-ASCII path bytes as octal sequences.
      const bytes = [];
      const encoder = new TextEncoder();
      const escaped = {a:7, b:8, t:9, n:10, v:11, f:12, r:13, '"':34, '\\':92};
      if (!raw.endsWith('"')) throw Error(t('ops.shortFilename'));
      for (const token of raw.slice(1,-1).match(/\\[0-7]{3}|\\.|./gu) || []) {
        if (token[0] !== '\\') bytes.push(...encoder.encode(token));
        else if (token.length === 4 && token[1] <= '3') bytes.push(parseInt(token.slice(1),8));
        else if (token[1] in escaped) bytes.push(escaped[token[1]]);
        else throw Error(t('ops.ambiguousFilename'));
      }
      raw = new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes));
    }
    return raw === '/dev/null' ? '' : stripPrefix ? raw.replace(/^[ab]\//,'') : raw;
  }

  function filesOf(patch) {
    // Review targets must come from real Git lines, never from a Unicode line
    // separator or a carriage return inside a changed source line.
    return patch.split(/(?:^|\n)diff --git /).slice(1).map(part => {
      const header = part.split('\n@@ ',1)[0].split('\n');
      const old = filename(header.find(line => line.startsWith('--- '))?.slice(4) || '');
      const next = filename(header.find(line => line.startsWith('+++ '))?.slice(4) || '');
      return {path:next || old, oldPath:old || next, part};
    }).filter(f=>f.path);
  }

  function rowsOf(file) {
    let a, b;
    const rows = [];
    for (const text of file.part.split('\n')) {
      const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(text);
      if (hunk) {
        a = Number(hunk[1]);
        b = Number(hunk[2]);
        rows.push({text});
      } else if (a !== undefined && /^[ +\-]/.test(text)) {
        const left = text[0] === '-';
        const oldLine = text[0] === '+' ? undefined : a++;
        rows.push({text, side:left ? 'LEFT' : 'RIGHT', line:left ? oldLine : b++, oldLine});
      }
    }
    return rows;
  }

  if (typeof module !== 'undefined') {
    module.exports = {filesOf,rowsOf,filename};
    return;
  }

  window.patchFilename = filename;
  window.openLineReview = async ({provider, project, head, invoke}) => {
    const api = (op, value='', base='') => invoke('hosting',{provider, project, head:String(head), op, value, base});
    const opener = document.activeElement;
    const box = document.createElement('section');
    const scroll=main.scrollTop;
    const previous=document.createDocumentFragment();
    const path=state.path, id=revision;
    const visible=()=>box.isConnected && state.path===path && id===revision;
    box.className = 'line-review';
    box.setAttribute('aria-label',t('ops.lineReview'));
    box.innerHTML = [
      '<style>',
      '#body:has(>.line-review){display:block;overflow:auto}#body>.line-review{width:100%;height:100%;min-height:320px;padding:12px;display:grid;grid-template-rows:auto auto 1fr auto auto auto;gap:10px;overflow:hidden;--accent:var(--hot,var(--a));--copy:var(--fg,var(--text))}',
      '.line-review .lrbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}',
      '.line-review .lrname,.line-review select,.line-review .lrinfo{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.line-review :is(select,button,textarea){background:var(--bg);color:var(--copy);padding:6px 10px;border:1px solid var(--line);font:inherit}',
      '.line-review :focus-visible{outline:2px solid var(--accent);outline-offset:-2px}',
      '.line-review button:disabled{opacity:.5;cursor:default}',
      '.line-review .lrpatch{border:1px solid var(--line);overflow:auto;background:var(--bg);min-height:0;min-width:0}',
      '.line-review .lrpatch>*{display:block;width:max-content;min-width:100%;margin:0;text-align:left;white-space:pre;padding:3px 8px;border:0;border-radius:0;font:14px/1.45 Consolas,monospace}',
      '.line-review .lrpatch .note{white-space:pre-wrap;width:100%;padding:12px;overflow-wrap:anywhere;border-bottom:1px solid var(--line)}',
      '.line-review .lrpatch [data-kind="+"]{color:var(--ok,var(--a))}',
      '.line-review .lrpatch [data-kind="-"]{color:var(--del,var(--red))}',
      '.line-review .lrpatch button:is(:hover,[aria-pressed=true]){background:color-mix(in srgb,var(--accent) 15%,var(--bg));box-shadow:inset 3px 0 var(--accent)}',
      '.line-review .lrpatch div,.line-review .lrinfo{color:var(--muted)}',
      '.line-review textarea{width:100%;resize:none;height:clamp(62px,11vh,124px)}',
      '.line-review .lrsend{border-color:var(--accent);color:var(--accent)}',
      '</style>',
      '<div class="lrbar"><strong class="lrname"></strong><button class="lrnotes">' + t('ops.discussions') + '</button><button class="lrclose">' + t('ops.close') + '</button></div>',
      '<div class="lrbar"><select aria-label="' + t('ops.file') + '"></select><button class="lrprev">' + t('ops.back') + '</button><span class="lrpage"></span><button class="lrnext">' + t('ops.next') + '</button></div>',
      '<div class="lrpatch" tabindex="0" aria-label="' + t('ops.patchLines') + '"></div>',
      '<div class="lrinfo" aria-live="polite">' + t('ops.loadingChanges') + '</div>',
      '<textarea aria-label="' + t('ops.lineComment') + '" disabled placeholder="' + t('ops.pickPatch') + '"></textarea>',
      '<div class="lrbar"><span class="lrname lrtarget"></span><button class="lrsend" disabled>' + t('ops.publish') + '</button></div>'
    ].join('');
    const $ = sel=>box.querySelector(sel);
    const txt = $('textarea'), list = $('.lrpatch'), status = $('.lrinfo'), send = $('.lrsend');
    const notes = $('.lrnotes'), select = $('select'), close = $('.lrclose');
    const prev = $('.lrprev'), next = $('.lrnext');
    const label = project + ' #' + head;
    $('.lrname').textContent = label;
    let pending = false;
    const info = text=>{ status.title = status.textContent = String(text); };
    close.onclick = ()=>{
      if (pending || !visible())return;
      main.replaceChildren(previous);
      main.scrollTop=scroll;
      opener?.focus({preventScroll:true});
    };
    box.addEventListener('keydown', e=>{
      e.stopPropagation();
      if(e.key==='Escape'){ e.preventDefault();close.click(); }
    });
    notes.disabled = select.disabled = prev.disabled = next.disabled = true;
    previous.append(...main.childNodes);
    main.append(box);
    close.focus();
    try {
      const [raw,server] = await Promise.all([api('review-context'),api('server')]);
      if (!visible()) return;
      const ctx = JSON.parse(raw);
      const files = filesOf(ctx.patch);
      $('.lrtarget').textContent = server + ' ' + ctx.sha.slice(0,12);
      if (!files.length) return info(t('ops.noPatch'));
      files.forEach((f,i)=>select.add(new Option(f.path, String(i))));
      let rows, file, page, chosen, key, reading = false, version = 0;
      const reset = ()=>{
        send.textContent = t('ops.publish');
        send.disabled = !chosen || !txt.value.trim() || reading;
      };
      txt.oninput = ()=>{
        reset();
        if (txt.value) drafts.set(key, txt.value); else drafts.delete(key);
        info(t('ops.draft', {file: file.path, line: chosen.line}));
      };
      const paint = ()=>{
        version++;
        list.replaceChildren();
        const pages = Math.ceil(rows.length/pageSize);
        prev.disabled = !page;
        next.disabled = page+1>=pages;
        $('.lrpage').textContent = pages ? (page+1)+' / '+pages : '';
        rows.slice(page*pageSize,(page+1)*pageSize).forEach(row=>{
          const el = document.createElement(row.side?'button':'div');
          if (row.side) {
            el.textContent = String(row.oldLine || '').padStart(6) + ' ' +
              String(row.side === 'RIGHT'?row.line:'').padStart(6) + '  ' + row.text;
            el.dataset.kind = row.text[0];
            el.setAttribute('aria-pressed',String(row===chosen));
            el.onclick = ()=>{
              list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
              el.setAttribute('aria-pressed','true');
              chosen = row;
              key = JSON.stringify([provider,project,head,ctx.sha,ctx.base,ctx.start,file.path,row.side,row.line]);
              txt.disabled = false;
              txt.value = drafts.get(key) || '';
              txt.placeholder = t('ops.lineComment');
              info(file.path+':'+row.line+' ('+(row.side==='LEFT'?t('ops.before'):t('ops.after'))+')');
              reset();
              txt.focus();
            };
          } else el.textContent = row.text;
          list.append(el);
        });
        list.scrollTop = list.scrollLeft = 0;
      };
      function clearChoice() {
        chosen = null;
        txt.disabled = true;
        txt.value = '';
        txt.placeholder = t('ops.pickPatch');
        reset();
      }
      attachFilePicker(select);
      select.onchange = ()=>{
        file = files[select.selectedIndex];
        rows = rowsOf(file);
        page = 0;
        clearChoice();
        paint();
        info(rows.length?t('ops.pickComment'):t('ops.noLines'));
      };
      prev.onclick = ()=>{page--;clearChoice();paint();info(t('ops.pickLine'));};
      next.onclick = ()=>{page++;clearChoice();paint();info(t('ops.pickLine'));};
      notes.onclick = async ()=>{
        reading = !reading;
        notes.textContent = reading?t('ops.backPatch'):t('ops.discussions');
        select.disabled = reading;
        txt.disabled = reading || !chosen;
        reset();
        if (!reading) {paint();return info(chosen?file.path+':'+chosen.line:t('ops.pickLine'));}
        prev.disabled = next.disabled = true;
        $('.lrpage').textContent = '';
        list.replaceChildren();
        info(t('ops.loadingThreads'));
        const id = ++version;
        try {
          const {items,truncated} = JSON.parse(await api('line-comments'));
          if (id!==version || !visible()) return;
          items.forEach(item=>{
            const note = document.createElement('div');
            note.className = 'note';
            note.textContent = item.author + ': ' + item.path + (item.line?':'+item.line:'') + '\n' + item.body;
            list.append(note);
          });
          info(truncated?t('ops.partial'):items.length?t('ops.commentCount', {count: items.length}):t('ops.noComments'));
        } catch(e) { if(id===version) info(e); }
      };
      send.onclick = async ()=>{
        if (!visible() || pending || send.disabled) return;
        pending = true;
        box.inert = true;
        info(t('ops.sendingComment'));
        try {
          const value = {path:file.path, oldPath:file.oldPath, line:chosen.line, oldLine:chosen.oldLine,
            side:chosen.side, expectedBase:ctx.base, expectedStart:ctx.start, body:txt.value};
          const result = await api('line-comment',JSON.stringify(value),ctx.sha);
          drafts.delete(key);
          txt.value = '';
          info(result);
        } catch(e) { info(e); }
        finally { pending = false; box.inert = false; reset(); txt.focus(); }
      };
      notes.disabled = select.disabled = false;
      select.onchange();
    } catch (e) { info(e); }
  };
})();
