// Textareas use LF internally. Keep offsets in the editor's coordinate system.
function conflictBlocks(text, markerSize = 7) {
  const blocks = [];
  let block;
  for (const match of text.matchAll(/^(<+|\|+|=+|>+)(?: [^\n]*)?(?:\n|$)/gm)) {
    if (match[1].length !== markerSize && match[1].length !== 7) continue;
    const marker = match[1][0];
    const start = match.index;
    const end = start + match[0].length;
    if (marker === '<') {
      if (block) return []; // Ambiguous nested markers require a manual edit.
      block = { start, width: match[1].length, oursStart: end };
    } else if (block && block.width === match[1].length) {
      if (marker === '|') {
        if (block.baseStart || block.theirsStart) return [];
        block.baseStart = start;
      } else if (marker === '=') {
        if (block.theirsStart || match[0].trim() !== match[1]) return [];
        block.ours = text.slice(block.oursStart, block.baseStart ?? start);
        block.theirsStart = end;
      } else {
        if (!block.theirsStart) return [];
        blocks.push({ start: block.start, end, ours: block.ours, theirs: text.slice(block.theirsStart, start) });
        block = null;
      }
    }
  }
  return block ? [] : blocks;
}

function resolutionText(original, text) {
  const crlf = original.includes('\r\n');
  if (/\r(?!\n)/.test(original) || (crlf && /(^|[^\r])\n/.test(original)))
    throw Error('В файле смешаны окончания строк. Сохраните изменения во внешнем редакторе.');
  return crlf ? text.replace(/\n/g, '\r\n') : text;
}

function chooseBlock(text, block, choice) {
  const replacement = choice === 'both' ? block.ours + block.theirs : block[choice];
  return text.slice(0, block.start) + replacement + text.slice(block.end);
}

function resolutionTools(button) {
  return '<div class="row resolveTools"><strong id="remaining" role="status"></strong>' +
    button('previous','Назад') + button('next','Далее') +
    button('takeOurs','Наш фрагмент') + button('takeTheirs','Входящий фрагмент') +
    button('both','Оба по порядку') + button('undo','Отменить выбор') + '</div>';
}

function resolutionEditor(editor, data, remember) {
  let index = 0;
  let undo;
  const control = key => box.querySelector('[data-adv="' + key + '"]');
  function update(select = false) {
    const blocks = conflictBlocks(editor.value, data.markerSize ?? 7);
    if (index >= blocks.length) index = 0;
    $('#remaining').textContent = blocks.length ? 'Фрагмент ' + (index + 1) + ' из ' + blocks.length :
      'Проверьте результат перед сохранением';
    for (const key of ['takeOurs', 'takeTheirs', 'both']) control(key).disabled = !blocks.length;
    for (const key of ['previous', 'next']) control(key).disabled = blocks.length < 2;
    control('save').disabled = !!blocks.length;
    control('undo').disabled = !undo;
    if (select && blocks.length) {
      const { start, end } = blocks[index];
      editor.setSelectionRange(start, end);
      const line = editor.value.slice(0, start).split('\n').length - 1;
      editor.scrollTop = Math.max(0, line - 1) * parseFloat(getComputedStyle(editor).lineHeight);
    }
  }
  editor.oninput = () => {
    remember();
    update();
  };
  update(true);
  return key => {
    const text = editor.value;
    const blocks = conflictBlocks(text, data.markerSize ?? 7);
    if (key === 'previous' || key === 'next') {
      if (!blocks.length) return;
      index = (index + blocks.length + (key === 'next' ? 1 : -1)) % blocks.length;
    } else if (key === 'undo') {
      if (!undo) return;
      editor.value = undo.text;
      index = undo.index;
      undo = null;
    } else {
      const choice = { takeOurs: 'ours', takeTheirs: 'theirs', both: 'both' }[key];
      if (choice && !blocks[index]) return;
      undo = { text, index };
      editor.value = choice ? chooseBlock(text, blocks[index], choice) :
        key === 'reset' ? data.result : data[key];
    }
    remember();
    update(true);
    requestAnimationFrame(() => { if (editor.isConnected) editor.focus(); });
  };
}
