'use strict';

const languages = new Map([
  ['en', 'English'], ['ru', 'Русский'], ['zh', '简体中文'], ['de', 'Deutsch'],
  ['fr', 'Français'], ['ar', 'العربية'], ['es', 'Español'],
]);
const uiLanguage = () => languages.has(localStorage.language) ? localStorage.language : 'en';
const messages = new Map();
function registerMessages(entries) {
  for (const [key, translations] of Object.entries(entries)) {
    if (messages.has(key) || translations.length !== languages.size || translations.some(s => !s))
      throw Error('Invalid message: ' + key);
    messages.set(key, translations);
  }
}
function t(key, args = {}) {
  const row = messages.get(key);
  if (!row) throw Error('Missing translation: ' + key);
  const template = row[Array.from(languages.keys()).indexOf(uiLanguage())];
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (original, name) =>
    Object.hasOwn(args, name) ? String(args[name]) : original);
}
function translatePage() {
  const root = document.documentElement;
  root.lang = uiLanguage();
  root.dir = root.lang === 'ar' ? 'rtl' : 'ltr';
  for (const attr of ['', 'title', 'placeholder', 'aria-label']) {
    const data = attr ? 'data-i18n-' + attr : 'data-i18n';
    for (const el of document.querySelectorAll('[' + data + ']')) {
      const text = t(el.getAttribute(data));
      if (attr) el.setAttribute(attr, text);
      else {
        const node = Array.from(el.childNodes).find(child => child.nodeType === 3 && child.data.trim());
        if (node) node.data = text;
        else el.append(document.createTextNode(text));
      }
    }
  }
}
async function syncLanguage(transfer) {
  translatePage();
  if (!window.__TAURI__) return false;
  const lang = await invoke('language').catch(() => null);
  if (!languages.has(lang) || lang === uiLanguage()) return false;
  localStorage.language = lang;
  if (transfer?.path) sessionStorage.egitTransfer = JSON.stringify(transfer);
  window.location.reload();
  return true;
}
