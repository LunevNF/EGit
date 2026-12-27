'use strict';

window.catalogExclusions = (() => {
  let rules = {names:[],hidden:[],show:false};
  let refresh, saving = false;
  const key = path => window.projectKey(path || '');
  const hidden = path => rules.hidden.some(item => key(item) === key(path));
  function allowed(root,path) {
    if (rules.show) return true;
    if (hidden(path)) return false;
    const prefix = key(root) + '/', id = key(path);
    if (!id.startsWith(prefix)) return true;
    const windows = /^(?:[a-z]:|\/\/)/i.test(prefix);
    return !id.slice(prefix.length).split('/').some(part =>
      rules.names.some(name => part === (windows ? name.toLowerCase() : name)));
  }

  async function save(next) {
    if (saving) return;
    saving = true;
    try {
      await invoke('exclusions_save',{settings:next});
      rules = next;
      await refresh();
    } finally { saving = false; }
  }

  function open() {
    const dialog = document.createElement('dialog');
    dialog.className = 'scanRules';
    dialog.setAttribute('aria-labelledby','scanRulesTitle');
    dialog.innerHTML = `<form>
      <h2 id="scanRulesTitle">${t('explorer.exclusions')}</h2>
      <label>${t('explorer.skipNames')}<textarea dir="auto" rows="3"></textarea></label>
      <label><input type="checkbox"> ${t('explorer.showAll')}</label>
      <section><strong>${t('explorer.hidden')}</strong><div></div></section>
      <span role="alert"></span>
      <footer><button type="reset">${t('ui.reset')}</button>
      <button type="button">${t('ui.cancel')}</button>
      <button class="primary" type="submit">${t('ui.save')}</button></footer></form>`;
    const form = dialog.querySelector('form'), names = form.querySelector('textarea');
    const show = form.querySelector('input'), list = form.querySelector('section div');
    const error = form.querySelector('[role=alert]');
    const paths = new Set(rules.hidden);
    names.value = rules.names.join(', ');
    show.checked = rules.show;
    list.parentNode.hidden = !paths.size;
    for (const path of paths) {
      const row = document.createElement('div'), label = document.createElement('bdi');
      const restore = document.createElement('button');
      label.textContent = path;
      restore.textContent = t('explorer.unhide');
      restore.type = 'button';
      restore.onclick = () => {
        paths.delete(path);
        row.remove();
        list.parentNode.hidden = !paths.size;
      };
      row.append(label,restore);
      list.append(row);
    }
    form.onreset = async event => {
      event.preventDefault();
      try {
        names.value = (await invoke('exclusions_defaults')).names.join(', ');
        show.checked = false;
      } catch (e) { error.textContent = String(e); }
    };
    form.querySelector('footer [type=button]').onclick = () => dialog.close();
    form.onsubmit = async event => {
      event.preventDefault();
      const parts = [...new Set(names.value.split(/[,،\n]/).map(s=>s.trim()).filter(Boolean))];
      if (parts.some(s=>/[\\/]/.test(s) || s==='.' || s==='..')) {
        error.textContent = t('explorer.invalidName');
        return names.focus();
      }
      if (saving) return;
      try {
        await save({names:parts,hidden:[...paths],show:show.checked});
        dialog.close();
      } catch (e) { error.textContent = String(e); }
    };
    dialog.onkeydown = event => event.stopPropagation();
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  return {
    async init(reload) {
      refresh = reload;
      const saved = await invoke('exclusions_load').catch(()=>null);
      if (Array.isArray(saved?.names) && Array.isArray(saved.hidden)) rules = saved;
      document.addEventListener('click',e=>{
        if (e.target.closest('[data-scan-rules]')) open();
      });
    },
    button() {
      const title = t('explorer.exclusions');
      return `<button type="button" class="outline" data-scan-rules aria-haspopup="dialog"
        title="${title}" aria-label="${title}" aria-pressed="${rules.show}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h18l-7 8v7l-4 2v-9z"/></svg></button>`;
    },
    hidden, allowed,
    action: path => t(hidden(path)?'explorer.unhide':'explorer.ignore'),
    toggle: path => save({...rules,hidden:hidden(path) ? rules.hidden.filter(p=>key(p)!==key(path)) : [...rules.hidden,path]})
  };
})();
