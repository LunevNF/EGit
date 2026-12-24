'use strict';

const languages = new Map([
  ['en', 'English'], ['ru', 'Русский'], ['zh', '简体中文'], ['de', 'Deutsch'],
  ['fr', 'Français'], ['ar', 'العربية'], ['es', 'Español'],
]);
function systemLanguage() {
  const locale = globalThis.navigator?.language || 'en';
  const code = locale.split(/[-_]/)[0].toLowerCase();
  return languages.has(code) ? code : 'en';
}
const uiLanguage = () => languages.has(localStorage.language) ? localStorage.language : systemLanguage();

// Keep the user preference separate from the language that renders this page.
async function languageChoice() {
  const saved = window.__TAURI__
    ? await invoke('language_choice').catch(() => null)
    : localStorage.languageChoice ?? localStorage.language;
  return languages.has(saved) ? saved : 'auto';
}

async function saveLanguage(choice) {
  if (choice !== 'auto' && !languages.has(choice)) throw Error(t('ui.invalidLanguage'));
  if (window.__TAURI__) await invoke('language_save', {lang:choice});
  const effective = choice !== 'auto' ? choice : window.__TAURI__
    ? await invoke('language')
    : systemLanguage();
  if (!languages.has(effective)) throw Error(t('ui.invalidLanguage'));
  const changed = effective !== uiLanguage();
  localStorage.languageChoice = choice;
  localStorage.language = effective;
  return changed;
}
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
  const lang = window.__TAURI__
    ? await invoke('language').catch(() => null)
    : localStorage.languageChoice === 'auto' ? systemLanguage() : uiLanguage();
  if (!languages.has(lang)) return false;
  const changed = lang !== uiLanguage();
  localStorage.language = lang;
  if (!changed) return false;
  if (transfer?.path) sessionStorage.egitTransfer = JSON.stringify(transfer);
  window.location.reload();
  return true;
}
