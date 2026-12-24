function compactHistory() {
  return document.documentElement.dataset.historyDensity === 'compact';
}

function applyHistoryDensity() {
  document.documentElement.dataset.historyDensity = localStorage.historyDensity === 'original' ? 'original' : 'compact';
}
applyHistoryDensity();

// A transfer is an explicit choice in the running window. Never bounce back on return.
window.shouldOpenConsole = (launch, transfer) =>
  !transfer && (['gui', 'console'].includes(launch.shell) ? launch.shell : localStorage.defaultShell) === 'console';

function gitPreferences(panel, save) {
  const find = selector => panel.querySelector(selector);
  const input = find('#git-path');
  const status = find('#git-status');
  const controls = find('fieldset');
  const check = find('#git-check');
  const error = find('[role=alert]');
  let edited = false;
  let locked = false;
  const describe = info => 'Git ' + info.version + ' (' + ({
    auto:'автопоиск', custom:'вручную', env:'EGIT_GIT',
  })[info.source] + ')\n' + info.path;
  const message = text => {
    error.hidden = !text;
    error.textContent = text;
  };
  async function run(task) {
    if (save.disabled) return;
    controls.disabled = save.disabled = true;
    message('');
    try {
      await task();
    } catch (e) {
      message(String(e));
    } finally {
      controls.disabled = locked;
      save.disabled = false;
    }
  }
  input.oninput = () => {
    edited = true;
    message('');
    status.textContent = input.value ? 'При проверке и сохранении будет запущен выбранный файл с параметром --version.' :
      'При сохранении EGit будет искать Git автоматически.';
  };
  find('#git-browse').onclick = () => run(async () => {
    const path = await invoke('choose_git');
    if (path) {
      input.value = path;
      input.oninput();
    }
  });
  const verify = async () => {
    status.textContent = 'Проверяем Git...';
    try {
      const info = await invoke('git_check', {path:input.value});
      status.textContent = 'Проверено. ' + describe(info);
    } catch (e) {
      status.textContent = 'Настройки не изменены.';
      throw e;
    }
  };
  check.onclick = () => run(verify);
  find('#git-auto').onclick = () => run(() => {
    edited = true;
    input.value = '';
    return verify();
  });
  return {
    get locked() { return locked; },
    load: () => run(async () => {
      try {
        const info = await invoke('git_info');
        locked = info.source === 'env';
        input.value = info.source === 'auto' ? '' : info.path;
        find('#git-current').textContent = describe(info);
      } catch (e) {
        locked = String(e).includes('EGIT_GIT');
        find('#git-current').textContent = String(e);
      }
      if (locked) status.textContent = 'Для изменения пути обновите или удалите переменную EGIT_GIT и перезапустите EGit.';
    }),
    save: async () => {
      if (locked || !edited) return;
      const info = await invoke('git_save', {path:input.value});
      edited = false;
      find('#git-current').textContent = describe(info);
      status.textContent = 'Путь Git сохранён.';
      return true;
    },
  };
}

window.shellPreferences = async function () {
  if (document.querySelector('.shell-options[open]')) return;
  const native = !!window.__TAURI__;
  const panel = document.createElement('dialog');
  panel.className = 'shell-options';
  panel.setAttribute('aria-labelledby', 'shell-title');
  panel.innerHTML = `
    <style>
      dialog.shell-options {width:min(640px,94vw);padding:22px;color:var(--text,var(--fg));background:var(--nav,var(--bg));border:1px solid var(--line);border-radius:12px;max-height:92vh;overflow:auto;white-space:normal}
      .shell-options::backdrop {background:#080b1399}
      .shell-options h2 {margin:0 0 8px;font-size:1.2em}
      .shell-options p,.shell-options small {color:var(--muted);line-height:1.5;overflow-wrap:anywhere;white-space:pre-line;margin:6px 0}
      .shell-options label {display:flex;align-items:center;gap:12px;padding:12px;border:1px solid var(--line);border-radius:8px;cursor:pointer;margin:8px 0}
      .shell-options input[type=radio] {width:17px;height:17px;accent-color:var(--a,var(--hot))}
      .shell-options label:has(:checked) {border-color:var(--a,var(--hot))}
      .shell-options small {display:block;margin:0}
      .shell-options fieldset {border:0;border-bottom:1px solid var(--line);padding:0 0 14px;margin:12px 0 16px;min-width:0}
      .shell-options .git-row,.shell-options .shell-actions {display:flex;gap:8px;flex-wrap:wrap}
      .shell-options .git-row + .git-row {margin-top:8px}
      .shell-options #git-path {flex:1 1 190px;min-width:0;padding:0 10px;border:1px solid var(--line);background:var(--bg);color:inherit}
      .shell-options .shell-actions {justify-content:flex-end;margin-top:16px}
      .shell-options button,.shell-options #git-path {height:var(--term-control,36px);border-radius:6px}
      .shell-options button {padding:0 14px;border:1px solid var(--line)}
      .shell-options .density {justify-content:space-between;flex-wrap:wrap;padding:0;border:0;margin-bottom:16px}
      .shell-options .density select {height:var(--term-control,36px);background:var(--bg);color:inherit;border:1px solid var(--line);padding:0 10px;width:auto;max-width:100%}
      .shell-options button:hover:enabled {border-color:var(--a,var(--hot))}
      .shell-options .shell-actions button:last-child {color:var(--ink,#0b1318);background:var(--a,var(--hot))}
      .shell-options [role=alert] {color:var(--red,var(--bad,currentColor))}
      .shell-options #git-status:empty {display:none}
    </style>
    <h2 id="shell-title">Настройки Git</h2>
    <p id="git-current" aria-live="polite">Определяем версию Git...</p>
    <fieldset>
      <div class="git-row">
        <input id="git-path" type="text" spellcheck="false" autocomplete="off" aria-label="Абсолютный путь к Git" placeholder="Автопоиск или полный путь к git.exe / git">
        <button id="git-browse" type="button">Выбрать файл</button>
      </div>
      <div class="git-row">
        <button id="git-check" type="button">Проверить</button>
        <button id="git-auto" type="button">Автопоиск</button>
      </div>
      <p id="git-status" role="status"></p>
    </fieldset>
    <label class="density">Плотность списков
      <select id="history-density">
        <option value="compact">Компактно, 22 пикселя</option>
        <option value="original">Исходная</option>
      </select>
    </label>
    <h2>Оболочка по умолчанию</h2>
    <p>Для следующего запуска EGit и команд меню файла или папки.</p>
    <label><input type="radio" name="shell" value="gui"><span><b>Графическая - GUI</b><small>Рабочая область с боковой навигацией</small></span></label>
    <label><input type="radio" name="shell" value="console"><span><b>Консольная - TUI</b><small>Четыре панели, темы и команды с клавиатуры</small></span></label>
    <small>«Открыть в терминале» всегда запускает отдельный egit-tui.</small>
    <details><summary>Как подключить меню ПКМ</summary><p>Windows - компонент установщика или context-menu.ps1. Linux - nautilus.sh install. macOS - быстрые действия Finder через finder.sh.</p></details>
    <p role="alert" hidden></p>
    <div class="shell-actions"><button type="button">Отмена</button><button type="button">Сохранить</button></div>`;
  const [cancel, save] = panel.querySelectorAll('.shell-actions button');
  const git = gitPreferences(panel, save);
  const error = panel.querySelector('[role=alert]');
  cancel.onclick = () => panel.close();
  panel.onclose = () => panel.remove();
  panel.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Enter' && e.target.matches('input')) {
      e.preventDefault();
      if (e.target.id === 'git-path') panel.querySelector('#git-check').click();
      else save.click();
    }
  };
  const current = native ? await invoke('shell_default').catch(() => null) : localStorage.defaultShell;
  if (document.querySelector('.shell-options[open]')) return;
  document.body.append(panel);
  panel.showModal();
  const selected = panel.querySelector(current === 'console' ? '[value=console]' : '[value=gui]');
  const density = panel.querySelector('#history-density');
  density.value = compactHistory() ? 'compact' : 'original';
  selected.checked = true;
  selected.focus();
  save.onclick = async () => {
    if (save.disabled) return;
    cancel.disabled = save.disabled = true;
    panel.oncancel = e => e.preventDefault();
    panel.querySelector('fieldset').disabled = true;
    const shell = panel.querySelector('input:checked').value;
    try {
      const changed = await git.save();
      if (native && current !== shell) await invoke('shell_save', {shell});
      else if (!native) localStorage.defaultShell = shell;
      const redraw = compactHistory() !== (density.value === 'compact');
      localStorage.historyDensity = density.value;
      applyHistoryDensity();
      panel.close();
      if (redraw) {
        if (document.querySelector('.log #rows')) drawRows();
        if (document.querySelector('#commits')) renderHistory();
        document.querySelector('.logRow.current, #commits .historyRow.selected')?.scrollIntoView({block:'nearest'});
      }
      if (changed) message('Путь Git сохранён. Откройте проект или обновите его клавишей F5.');
    } catch (e) {
      error.hidden = false;
      error.textContent = String(e);
    } finally {
      cancel.disabled = save.disabled = false;
      panel.oncancel = null;
      panel.querySelector('fieldset').disabled = git.locked;
    }
  };
  await git.load();
};
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.code === 'Comma' && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    window.shellPreferences();
  }
}, true);
