// A transfer is an explicit choice in the running window. Never bounce back on return.
window.shouldOpenConsole = (launch, transfer) =>
  !transfer && (['gui', 'console'].includes(launch.shell) ? launch.shell : localStorage.defaultShell) === 'console';

window.shellPreferences = async function () {
  const native = !!window.__TAURI__;
  const current = native ? await invoke('shell_default') : localStorage.defaultShell;
  if (document.querySelector('.shell-options[open]')) return;
  const panel = document.createElement('dialog');
  panel.className = 'shell-options';
  panel.setAttribute('aria-labelledby', 'shell-title');
  panel.innerHTML = `
    <style>
      dialog.shell-options { width:min(480px,94vw);padding:24px;color:var(--text,var(--fg));background:var(--nav,var(--bg));border:1px solid var(--line);border-radius:12px;max-height:92vh;overflow:auto; }
      .shell-options::backdrop {background:#080b1399}
      .shell-options h2 {margin:0 0 8px;font-size:1.2em}
      .shell-options p,.shell-options small {color:var(--muted);line-height:1.5;white-space:normal}
      .shell-options label {display:flex;align-items:center;gap:12px;padding:14px;border:1px solid var(--line);border-radius:8px;cursor:pointer;margin:10px 0}
      .shell-options input {width:17px;height:17px;accent-color:var(--a,var(--hot))}
      .shell-options label:has(:checked) {border-color:var(--a,var(--hot))}
      .shell-options small {display:block}
      .shell-options section {display:flex;justify-content:flex-end;gap:8px;margin-top:18px}
      .shell-options button {padding:9px 16px;border:1px solid var(--line);border-radius:6px}
      .shell-options button:last-child {color:var(--ink,#0b1318);background:var(--a,var(--hot))}
    </style>
    <h2 id="shell-title">Оболочка по умолчанию</h2>
    <p>Для следующего запуска EGit и команд меню файла или папки. Текущее окно останется открытым.</p>
    <label><input type="radio" name="shell" value="gui"><span><b>Графическая - GUI</b><small>Рабочая область с боковой навигацией</small></span></label>
    <label><input type="radio" name="shell" value="console"><span><b>Консольная - TUI</b><small>Четыре панели, темы и команды с клавиатуры</small></span></label>
    <small>«Открыть в терминале» всегда запускает отдельный egit-tui.</small>
    <details><summary>Как подключить меню ПКМ</summary><p>Windows — компонент установщика или context-menu.ps1. Linux — nautilus.sh install. macOS — быстрые действия Finder через finder.sh.</p></details>
    <p role="alert" hidden></p>
    <section><button type="button">Отмена</button><button type="button">Сохранить</button></section>`;
  const selected = panel.querySelector(current === 'console' ? '[value=console]' : '[value=gui]');
  selected.checked = true;
  const [cancel, save] = panel.querySelectorAll('button');
  cancel.onclick = () => panel.close();
  save.onclick = async () => {
    try {
      const shell = panel.querySelector('input:checked').value;
      if (native) await invoke('shell_save', {shell});
      else localStorage.defaultShell = shell;
      panel.close();
    } catch {
      const error = panel.querySelector('[role=alert]');
      error.hidden = false;
      error.textContent = 'Хранилище настроек недоступно';
    }
  };
  panel.onclose = () => panel.remove();
  panel.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Enter' && e.target.matches('input')) save.click();
  };
  document.body.append(panel);
  panel.showModal();
  selected.focus();
};
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.code === 'Comma' && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    window.shellPreferences();
  }
}, true);
