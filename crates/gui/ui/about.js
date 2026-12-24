'use strict';

(() => {
  const address = '0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31';

  async function copyAddress(panel) {
    const status = panel.querySelector('[role=status]');
    try {
      await navigator.clipboard.writeText(address);
      status.textContent = t('about.copied');
    } catch {
      if (!panel.open) return;
      const field = panel.querySelector('code');
      field.focus();
      const range = document.createRange();
      range.selectNodeContents(field);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = t('about.manual');
    }
  }

  function showAbout(trigger) {
    if (document.querySelector('.egit-about[open]')) return;
    const panel = document.createElement('dialog');
    panel.className = 'egit-about';
    panel.setAttribute('aria-labelledby', 'about-title');
    panel.innerHTML = `
      <div class="about-top">
        <h2 id="about-title">${t('about.title')}</h2>
        <button type="button" class="about-close" autofocus>${t('ui.close')}</button>
      </div>
      <div class="about-identity">
        <img src="egit.svg" width="56" height="56" alt="">
        <div><strong dir="ltr">EGit</strong><div class="about-version" aria-live="polite"></div></div>
        <div class="about-owner">${t('about.publisher')}<b dir="ltr">LunevNF</b></div>
      </div>
      <div class="about-contact">
        <a href="https://t.me/LNF777" dir="ltr" rel="noopener noreferrer">
          <img src="telegram.svg" alt="" width="22" height="22">Telegram @LNF777
        </a>
        <span class="about-origin">${t('about.origin')}</span>
        <span role="alert"></span>
      </div>
      <div class="about-donation">
        <div class="about-info">
          <h3><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21 3.2 12.4C-2.1 6.7 5.4-.8 11 4.7l1 1 1-1C18.6-.8 26.1 6.7 20.8 12.4Z"/></svg>${t('about.support')}</h3>
          <p>${t('about.whySupport')}</p>
          <p>${t('about.network')}</p>
          <code dir="ltr" tabindex="0">${address}</code>
          <button type="button" class="about-copy">${t('about.copy')}</button>
          <span role="status"></span>
        </div>
        <img class="about-qr" width="232" height="270" src="usdt-erc20.png" alt="${t('about.qr')}">
      </div>`;
    panel.onkeydown = event => event.stopPropagation();
    panel.onclose = () => {
      panel.remove();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    };
    panel.querySelector('.about-close').onclick = () => panel.close();
    panel.querySelector('.about-copy').onclick = () => copyAddress(panel);
    panel.querySelector('a').onclick = async event => {
      event.preventDefault();
      const error = panel.querySelector('[role=alert]');
      error.textContent = '';
      try {
        await invoke('open_telegram');
      } catch {
        error.textContent = t('about.telegramError');
      }
    };
    document.body.append(panel);
    panel.showModal();
    const versionLabel = panel.querySelector('.about-version');
    invoke('app_version').then(version => {
      versionLabel.textContent = t('about.version', { version });
    }).catch(() => {
      versionLabel.textContent = t('about.unavailable');
    });
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-about]');
    if (trigger) showAbout(trigger);
  });
})();
