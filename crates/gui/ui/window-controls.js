'use strict';

(() => {
  const header = document.querySelector('body > header');
  const controls = header.querySelector('.windowControls');
  const icon = path => `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"
    fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"><path d="${path}"/></svg>`;
  controls.innerHTML = `
    <span class="windowGrip" title="${t('window.drag')}">${icon('M5 4v8M8 4v8M11 4v8')}</span>
    <button type="button" data-window="minimize">${icon('M2.5 8.5h11')}</button>
    <button type="button" data-window="toggle"></button>
    <button type="button" data-window="close">${icon('M3 3l10 10M13 3L3 13')}</button>`;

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
      ? 'M2.5 5.5h8v8h-8zM5.5 5.5v-3h8v8h-3'
      : 'M3 3h10v10H3z');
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
