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
  const editor = find('#git-editor');
  const toggle = find('#git-edit');
  function showEditor(open) {
    editor.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.onclick = () => {
    showEditor(editor.hidden);
    if (!editor.hidden) {
      input.focus();
      editor.scrollIntoView({block:'nearest'});
    }
  };
  function display(info) {
    find('.pStatus').hidden = false;
    find('#git-current').textContent = info.version;
    find('#git-source').textContent = info.source === 'env' ? 'EGIT_GIT' :
      t(info.source === 'auto' ? 'prefs.detect' : 'prefs.custom');
    find('#git-location').textContent = info.path;
    find('#git-location').setAttribute('data-tip', info.path);
  }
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
    find('.pStatus').hidden = true;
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
    find('.pStatus').hidden = true;
    status.textContent = t('ui.checkingGit');
    try {
      const info = await invoke('git_check', {path:input.value});
      display(info);
      status.textContent = t('ui.verified');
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
        display(info);
      } catch (e) {
        locked = String(e).includes('EGIT_GIT');
        find('#git-source').textContent = String(e);
        showEditor(!locked);
      }
      if (locked) status.textContent = t('ui.updateOrRemoveEgitGit');
    }),
    save: async () => {
      if (locked || !edited) return;
      const info = await invoke('git_save', {path:input.value});
      edited = false;
      display(info);
      status.textContent = t('ui.gitPathSaved');
      return true;
    },
  };
}

function preferenceChoice(id, title, options) {
  return `<div id="${id}" class="pSeg" role="group" aria-label="${esc(title)}">${options.map(([value,glyph,label,tip]) =>
    `<button value="${value}" data-tip="${esc(tip || label)}">${icon(glyph,15)}<span>${esc(label)}</span></button>`).join('')}</div>`;
}

function bindChoice(group, value) {
  const select = button => {
    group.value = button.value;
    for (const item of group.children) item.setAttribute('aria-pressed',String(item===button));
  };
  for (const item of group.children) item.onclick = () => select(item);
  select(group.querySelector('[value="'+value+'"]'));
  return group;
}

function preferencesMarkup() {
  const density=preferenceChoice('history-density',t('ui.listDensity'),[
    ['compact','lines',t('prefs.densityCompact'),t('ui.compact22Px')],
    ['original','list',t('prefs.normal'),t('ui.original')],
  ]);
  const shell=preferenceChoice('startup-shell',t('prefs.launch'),[
    ['gui','window',t('prefs.gui'),t('ui.workspaceWithSideNavigation')],
    ['console','terminal',t('prefs.console'),t('ui.fourPanelsThemesAndKeyboard')],
  ]);
  return `
    <div class="pHead">
      <h2 id="shell-title">${icon('settings',20)}${t('ui.settings')}</h2>
      <div class="pSide">
        <button class="pLink" data-about aria-haspopup="dialog">${icon('info',16)}${t('about.title')}</button>
        <button class="pLink" id="settings-close" aria-label="${t('ui.close')}">${icon('close',18)}</button>
      </div>
    </div>
    <div class="pBody">
      <div class="pBlock">
        <h3>${icon('panels-top-left',17)}${t('prefs.interface')}</h3>
        <div class="pRow pWide"><span>${t('ui.language')}</span>
          <select id="language" aria-label="${t('ui.language')}">
            <option value="auto">${t('ui.systemLanguage')}</option>${Array.from(languages, ([code, name]) =>
              `<option value="${code}" lang="${code}">${name}</option>`).join('')}
          </select>
        </div>
        <div class="pRow pWide"><span>${t('ui.listDensity')}</span>${density}</div>
        <div class="pRow pWide"><div data-tip="${esc(t('ui.openInTerminalAlwaysLaunches'))}">${t('prefs.launch')}<small>${t('prefs.next')}</small></div>${shell}</div>
      </div>
      <div class="pBlock">
        <h3>${icon('layers',17)}${t('prefs.authors')}</h3>
        ${authorPath()?`<div class="pRow"><div>${t('authors.profiles')}<small>${t('prefs.profiles')}</small></div>
          <button class="dialog-action" data-authors aria-haspopup="dialog" data-tip="${t('authors.profiles')}">${t('prefs.manage')}${icon('right',14)}</button></div>`:''}
        <div class="pRow"><div>Gravatar<small id="gravatar-info">${t('ui.gravatarHint')}</small></div>
          <button id="gravatar" role="switch" aria-label="Gravatar" aria-describedby="gravatar-info" class="pToggle"></button></div>
      </div>
      <div class="pBlock">
        <h3>${icon('repository',17)}Git<span class="pStatus" aria-live="polite" hidden>${icon('check',15)}<span id="git-current"></span></span></h3>
        <fieldset>
          <div class="pRow pWide">
            <div><span id="git-source">${t('ui.detectingGitVersion')}</span><span class="pPath" id="git-location"></span></div>
            <div class="pSide">
              <button id="git-check" class="dialog-action">${icon('sync',15)}${t('ui.check')}</button>
              <button id="git-edit" class="dialog-action" aria-controls="git-editor" aria-expanded="false">${icon('folder',15)}${t('prefs.change')}</button>
            </div>
          </div>
          <div id="git-editor" class="pRow" hidden>
            <input id="git-path" type="text" spellcheck="false" autocomplete="off" dir="ltr" aria-label="${t('ui.absoluteGitPath')}" placeholder="${t('ui.autoDetectOrFullPath')}">
            <button id="git-browse" class="dialog-action">${t('ui.chooseFile')}</button>
            <button id="git-auto" class="dialog-action">${t('ui.autoDetect')}</button>
          </div>
        </fieldset>
        <p id="git-status" role="status"></p>
      </div>
    </div>
    <div>
      <p role="alert" hidden></p>
      <p id="menu-info" hidden>${t('ui.windowsInstallerOrContextMenu')}</p>
      <div class="pFoot">
        <button class="pLink" aria-label="${t('prefs.menu')}" data-tip="${t('ui.enableTheContextMenu')}" aria-controls="menu-info" aria-expanded="false">${icon('mouse',15)}<span>${t('prefs.menu')}</span></button>
        <div class="pSide shell-actions">${dialogAction('cancel',t('ui.cancel'))}${dialogAction('save',t('ui.save'),'check',true)}</div>
      </div>
    </div>`;
}

window.shellPreferences = async function () {
  if (document.querySelector('.shell-options[open]')) return;
  const native = !!window.__TAURI__;
  const panel = document.createElement('dialog');
  panel.className = 'shell-options';
  panel.setAttribute('aria-labelledby', 'shell-title');
  panel.innerHTML = preferencesMarkup();
  const [cancel, save] = panel.querySelectorAll('.shell-actions button');
  panel.querySelector('[data-authors]')?.addEventListener('click',()=>authorProfiles(authorPath()));
  const git = gitPreferences(panel, save);
  const error = panel.querySelector('[role=alert]');
  cancel.onclick = () => panel.close();
  panel.querySelector('#settings-close').onclick = () => cancel.click();
  const help = panel.querySelector('[aria-controls="menu-info"]');
  const info = panel.querySelector('#menu-info');
  help.onclick = () => {
    info.hidden = !info.hidden;
    help.setAttribute('aria-expanded', String(!info.hidden));
  };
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
  const language = panel.querySelector('#language');
  language.value = choice;
  const density = bindChoice(panel.querySelector('#history-density'), compactHistory() ? 'compact' : 'original');
  const startup = bindChoice(panel.querySelector('#startup-shell'), current === 'console' ? 'console' : 'gui');
  const gravatar = panel.querySelector('#gravatar');
  const enabled = () => gravatar.getAttribute('aria-checked') === 'true';
  gravatar.setAttribute('aria-checked', String(localStorage.gravatar !== 'off'));
  gravatar.onclick = () => gravatar.setAttribute('aria-checked', String(!enabled()));
  panel.focus();
  save.onclick = async () => {
    if (save.disabled) return;
    panel.querySelector('.pBody').inert = cancel.disabled = save.disabled = true;
    panel.oncancel = e => e.preventDefault();
    panel.querySelector('fieldset').disabled = true;
    const shell = startup.value;
    try {
      const changed = await git.save();
      if (native && current !== shell) await invoke('shell_save', {shell});
      else if (!native) localStorage.defaultShell = shell;
      const switchLanguage = language.value !== choice && await saveLanguage(language.value);
      const redraw = enabled() !== (localStorage.gravatar !== 'off') || compactHistory() !== (density.value === 'compact');
      localStorage.gravatar = enabled() ? 'on' : 'off';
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
      panel.querySelector('.pBody').inert = cancel.disabled = save.disabled = false;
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
