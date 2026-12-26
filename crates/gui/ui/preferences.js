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
    auto:t('ui.automatic'), custom:t('ui.manual'), env:'EGIT_GIT',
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
    status.textContent = input.value ? t('ui.checkingOrSavingRunsThis') :
      t('ui.savingEnablesAutomaticGitDetection');
  };
  find('#git-browse').onclick = () => run(async () => {
    const path = await invoke('choose_git');
    if (path) {
      input.value = path;
      input.oninput();
    }
  });
  const verify = async () => {
    status.textContent = t('ui.checkingGit');
    try {
      const info = await invoke('git_check', {path:input.value});
      status.textContent = t('ui.verified') + ' ' + describe(info);
    } catch (e) {
      status.textContent = t('ui.settingsUnchanged');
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
      if (locked) status.textContent = t('ui.updateOrRemoveEgitGit');
    }),
    save: async () => {
      if (locked || !edited) return;
      const info = await invoke('git_save', {path:input.value});
      edited = false;
      find('#git-current').textContent = describe(info);
      status.textContent = t('ui.gitPathSaved');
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
    <div class="settings-heading">
      <h2 id="shell-title">${t('ui.gitSettings')}</h2>
      <button type="button" data-about aria-haspopup="dialog">${t('about.title')}</button>
    </div>
    <label class="density">${t('ui.language')}
      <select id="language"><option value="auto">${t('ui.systemLanguage')}</option>${Array.from(languages, ([code, name]) =>
        `<option value="${code}" lang="${code}">${name}</option>`).join('')}</select>
    </label>
    <p id="git-current" aria-live="polite">${t('ui.detectingGitVersion')}</p>
    <fieldset>
      <div class="git-row">
        <input id="git-path" type="text" spellcheck="false" autocomplete="off" aria-label="${t('ui.absoluteGitPath')}" placeholder="${t('ui.autoDetectOrFullPath')}">
        <button id="git-browse" type="button">${t('ui.chooseFile')}</button>
      </div>
      <div class="git-row">
        <button id="git-check" type="button">${t('ui.check')}</button>
        <button id="git-auto" type="button">${t('ui.autoDetect')}</button>
      </div>
      <p id="git-status" role="status"></p>
    </fieldset>
    <label class="density">${t('ui.listDensity')}
      <select id="history-density">
        <option value="compact">${t('ui.compact22Px')}</option>
        <option value="original">${t('ui.original')}</option>
      </select>
    </label>
    <label><input id="gravatar" type="checkbox"><span><b>Gravatar</b><small>${t('ui.gravatarHint')}</small></span></label>
    <h2>${t('ui.defaultInterface')}</h2>
    <p>${t('ui.appliesToTheNextLaunch')}</p>
    <label><input type="radio" name="shell" value="gui"><span><b>${t('ui.desktopGui')}</b><small>${t('ui.workspaceWithSideNavigation')}</small></span></label>
    <label><input type="radio" name="shell" value="console"><span><b>${t('ui.builtInConsole')}</b><small>${t('ui.fourPanelsThemesAndKeyboard')}</small></span></label>
    <small>${t('ui.openInTerminalAlwaysLaunches')}</small>
    <details><summary>${t('ui.enableTheContextMenu')}</summary><p>${t('ui.windowsInstallerOrContextMenu')}</p></details>
    <p role="alert" hidden></p>
    <div class="shell-actions"><button type="button">${t('ui.cancel')}</button><button type="button">${t('ui.save')}</button></div>`;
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
  const [current, choice] = await Promise.all([
    native ? invoke('shell_default').catch(() => null) : localStorage.defaultShell,
    languageChoice(),
  ]);
  if (document.querySelector('.shell-options[open]')) return;
  document.body.append(panel);
  panel.showModal();
  const selected = panel.querySelector(current === 'console' ? '[value=console]' : '[value=gui]');
  const language = panel.querySelector('#language');
  language.value = choice;
  const density = panel.querySelector('#history-density');
  density.value = compactHistory() ? 'compact' : 'original';
  const gravatar = panel.querySelector('#gravatar');
  gravatar.checked = localStorage.gravatar !== 'off';
  selected.checked = true;
  selected.focus();
  save.onclick = async () => {
    if (save.disabled) return;
    cancel.disabled = save.disabled = true;
    panel.oncancel = e => e.preventDefault();
    panel.querySelector('fieldset').disabled = true;
    const shell = panel.querySelector('input[name=shell]:checked').value;
    try {
      const changed = await git.save();
      if (native && current !== shell) await invoke('shell_save', {shell});
      else if (!native) localStorage.defaultShell = shell;
      const switchLanguage = language.value !== choice && await saveLanguage(language.value);
      const redraw = gravatar.checked !== (localStorage.gravatar !== 'off') || compactHistory() !== (density.value === 'compact');
      localStorage.gravatar = gravatar.checked ? 'on' : 'off';
      localStorage.historyDensity = density.value;
      applyHistoryDensity();
      panel.close();
      if (switchLanguage) {
        if (typeof gui === 'function') return gui(true);
        return route('reloadLanguage');
      }
      if (redraw) {
        if (document.querySelector('.timeline #rows')) drawRows();
        if (document.querySelector('#commits')) renderHistory();
        document.querySelector('.logRow.current, #commits .historyRow.selected')?.scrollIntoView({block:'nearest'});
      }
      if (changed) message(t('ui.gitPathSavedOpenA'));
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
async function loadFileLayout() {
  const mode = await invoke('file_view').catch(() => null);
  if (mode === 'list' || mode === 'tree') localStorage.fileLayout = mode;
}

async function setFileLayout(mode) {
  if (mode !== 'tree' && mode !== 'list') return;
  await invoke('file_view_save', { mode });
  localStorage.fileLayout = mode;
}
