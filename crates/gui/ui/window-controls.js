'use strict';

(() => {
  const header = document.querySelector('body > header');
  const controls = header.querySelector('.windowControls');
  const icon = key => window.explorerIcon(key,16);
  controls.innerHTML = `
    <span class="windowGrip" title="${t('window.drag')}">${icon('grip-vertical')}</span>
    <button type="button" data-window="minimize">${icon('minus')}</button>
    <button type="button" data-window="toggle"></button>
    <button type="button" data-window="close">${icon('close')}</button>`;

  function label(button, text) {
    button.title = text;
    button.setAttribute('aria-label', text);
  }
  const toggle = controls.querySelector('[data-window="toggle"]');
  function paint(maximized) {
    if (toggle.dataset.maximized === String(maximized)) return;
    toggle.dataset.maximized = String(maximized);
    label(toggle, maximized ? t('window.restore') : t('window.maximize'));
    toggle.innerHTML = icon(maximized
      ? 'copy'
      : 'square');
  }
  label(controls.querySelector('[data-window="minimize"]'), t('window.minimize'));
  label(controls.querySelector('[data-window="close"]'), t('window.close'));
  paint(false);

  let sequence = 0;
  async function control(action) {
    const request = ++sequence;
    try {
      const maximized = await invoke('window_control', { action });
      if (request === sequence && typeof maximized === 'boolean') paint(maximized);
    } catch (error) {
      console.error('window_control', action, error);
    }
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('button[data-window]');
    if (button) control(button.dataset.window);
  });
  controls.addEventListener('keydown', event => {
    // Let the browser activate the focused button without running console shortcuts.
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  });
  header.addEventListener('mousedown', event => {
    if (event.button !== 0 || event.defaultPrevented ||
        event.target.closest('button, a, input, select, textarea, label, [contenteditable], [role="button"]')) return;
    event.preventDefault();
    control(event.detail === 2 ? 'toggle' : 'drag');
  });

  let timer;
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(() => control('state'), 80);
  }
  window.addEventListener('resize', refresh);
  window.addEventListener('focus', refresh);
  control('state');
})();
