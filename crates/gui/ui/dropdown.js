'use strict';

// Preserve each original control for form data, validation and application handlers.
(() => {
  if (!globalThis.HTMLElement) return;
  const topLayer = typeof HTMLElement.prototype.showPopover === 'function';
  const mounted = new WeakMap();
  let serial = 0;
  let active;

  function enhance(field) {
    if (field.multiple || field.size > 1) return;
    const existing = mounted.get(field);
    if (existing) {
      // The review file picker can wrap a live select after loading the patch.
      if (field.nextElementSibling !== existing) field.after(existing);
      return;
    }
    const focused = field.matches(':focus');
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'egSelect';
    trigger.dataset.field = field.id || field.name;
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span dir="auto"></span>' + window.explorerIcon('down', 14);
    mounted.set(field, trigger);
    field.hidden = field.inert = true;
    field.after(trigger);
    const value = trigger.firstElementChild;
    function label() {
      return field.getAttribute('aria-label') || field.labels?.[0]?.firstChild?.textContent.trim() ||
        field.dataset.tip || field.title || t('ui.choose');
    }
    function sync() {
      const text = field.selectedOptions[0]?.label || '';
      if (value.textContent !== text) value.textContent = text;
      trigger.disabled = field.disabled;
      trigger.dataset.tip = label();
      trigger.dataset.tipDetail = field.parentElement?.dataset.tip || text;
      trigger.setAttribute('aria-label', text && trigger.dataset.tip !== text ? trigger.dataset.tip + ': ' + text : trigger.dataset.tip);
    }
    sync();
    field.addEventListener('change', sync);
    field.addEventListener('invalid', () => trigger.focus());
    new MutationObserver(() => {
      if (active?.field === field) active.close();
      sync();
    }).observe(field, {
      attributes: true, attributeFilter: ['selected', 'disabled', 'label', 'aria-label', 'data-tip'],
      subtree: true, characterData: true, childList: true,
    });
    if (focused) trigger.focus({ preventScroll: true });

    let pressedOpen;
    trigger.onpointerdown = () => { pressedOpen = active?.field === field; };
    trigger.onclick = event => {
      event.stopPropagation();
      if (event.detail && pressedOpen) { pressedOpen = false; return; }
      if (active?.field === field) active.close();
      else open();
    };
    trigger.onkeydown = event => {
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        open(event.key);
      }
    };
    function open(key) {
      let options = Array.from(field.options).filter(opt => !opt.hidden && !opt.matches(':disabled'));
      if (!options.length || field.disabled || active?.field === field) return;
      active?.close();
      const host = field.closest('dialog') || document.body;
      const menu = document.createElement('div');
      const palettes = field.id === 'theme';
      const groups = palettes && groupThemes(options, opt => opt.dataset.palette);
      if (groups) options = groups.entries;
      menu.className = palettes ? 'egOptions paletteGrid' : 'egOptions';
      menu.id = 'choices-' + ++serial;
      if (topLayer) menu.popover = 'auto';
      menu.tabIndex = -1;
      menu.setAttribute('role', 'listbox');
      menu.setAttribute('aria-label', label());
      const items = options.map((opt, index) => {
        const item = document.createElement('div');
        item.id = menu.id + '-' + index;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(opt.selected));
        item.innerHTML = window.explorerIcon('check', 15) + '<span dir="auto"></span>';
        item.lastElementChild.textContent = opt.label;
        if (opt.dataset.palette) {
          const sample = document.createElement('i');
          sample.dataset.palette = opt.dataset.palette;
          sample.className = 'themeSample';
          sample.setAttribute('aria-hidden','true');
          item.lastElementChild.before(sample);
        }
        if (opt.lang) item.lang = opt.lang;
        item.onclick = event => {
          event.stopPropagation();
          choose(index);
        };
        item.onpointermove = () => highlight(index, false);
        menu.append(item);
        return item;
      });
      let current;
      if (palettes) {
        labelThemeGroups(items, groups.split);
        current = document.createElement('div');
        current.className = 'paletteCurrent';
        current.textContent = t('ui.currentTheme') + ' ' + field.selectedOptions[0].label;
        menu.prepend(current);
      }
      const rect = trigger.getBoundingClientRect();
      host.append(menu);
      trigger.setAttribute('aria-expanded', 'true');
      trigger.setAttribute('aria-controls', menu.id);
      function close() {
        if (topLayer && menu.matches(':popover-open')) menu.hidePopover();
        else cleanup();
      }
      function dismiss(event) {
        const path = event.composedPath();
        if (!path.includes(menu) && !path.includes(trigger)) close();
      }
      function scroll(event) {
        if (!menu.contains(event.target)) close();
      }
      function cleanup() {
        if (active?.menu !== menu) return;
        active = null;
        trigger.setAttribute('aria-expanded', 'false');
        trigger.removeAttribute('aria-controls');
        window.removeEventListener('resize', close);
        window.removeEventListener('scroll', scroll, true);
        document.removeEventListener('pointerdown', dismiss, true);
        document.removeEventListener('focusin', dismiss, true);
        host.removeEventListener('close', close);
        queueMicrotask(() => menu.remove());
      }
      active = { field, menu, close };
      menu.onbeforetoggle = event => {
        if (event.newState === 'closed') cleanup();
      };
      if (topLayer) menu.showPopover();
      else {
        // WebKitGTK before the Popover API: position within the current
        // dialog and reproduce native outside-click/focus dismissal.
        document.addEventListener('pointerdown', dismiss, true);
        document.addEventListener('focusin', dismiss, true);
      }
      menu.style.minWidth = Math.min(innerWidth - 16, Math.max(rect.width, 146)) + 'px';
      const below = innerHeight - rect.bottom - 12, above = rect.top - 12;
      const upward = menu.offsetHeight > below && above > below;
      menu.style.maxHeight = Math.min(palettes ? 700 : 320, Math.max(above, below)) + 'px';
      const start = getComputedStyle(trigger).direction === 'rtl' ? rect.right - menu.offsetWidth : rect.left;
      menu.style.left = Math.max(8, Math.min(start, innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.style.top = (upward ? rect.top - 5 - menu.offsetHeight : rect.bottom + 5) + 'px';

      let cursor = options.findIndex(opt => opt.selected);
      let typed = '', last = 0;
      function highlight(index, intoView = true) {
        items[cursor]?.classList.remove('pointed');
        cursor = (index + items.length) % items.length;
        items[cursor].classList.add('pointed');
        menu.setAttribute('aria-activedescendant', items[cursor].id);
        if (intoView) {
          const item = items[cursor];
          const top = item.offsetTop - (current?.offsetHeight || 0);
          if (top < menu.scrollTop) menu.scrollTop = index === 0 ? 0 : top;
          else if (item.offsetTop + item.offsetHeight > menu.scrollTop + menu.clientHeight)
            menu.scrollTop = item.offsetTop + item.offsetHeight - menu.clientHeight;
        }
      }
      function choose(index) {
        close();
        trigger.focus({ preventScroll: true });
        const option = options[index];
        if (option.selected || !field.contains(option) || field.disabled) return;
        field.selectedIndex = option.index;
        sync();
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
      }
      menu.onkeydown = event => {
        event.stopPropagation();
        if (event.key === 'Tab') {
          close();
          trigger.focus({ preventScroll: true });
          return;
        }
        event.preventDefault();
        if (event.key === 'Escape') {
          close();
          trigger.focus({ preventScroll: true });
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') return choose(cursor);
        if (palettes && event.key.startsWith('Arrow')) {
          highlight(themeDestination(items, cursor, event.key));
          return;
        }
        if (event.key === 'ArrowDown') return highlight(cursor + 1);
        if (event.key === 'ArrowUp') return highlight(cursor - 1);
        if (event.key === 'Home') return highlight(0);
        if (event.key === 'End') return highlight(items.length - 1);
        if (event.key.length !== 1) return;
        typed = (Date.now() - last < 650 ? typed : '') + event.key.toLocaleLowerCase(uiLanguage());
        last = Date.now();
        const match = options.findIndex(opt => opt.label.toLocaleLowerCase(uiLanguage()).startsWith(typed));
        if (match >= 0) highlight(match);
      };
      menu.focus({ preventScroll: true });
      highlight(key === 'End' ? items.length - 1 : key === 'Home' ? 0 : Math.max(cursor, 0));
      window.addEventListener('resize', close);
      window.addEventListener('scroll', scroll, true);
      host.addEventListener('close', close);
    }
  }

  window.mountDropdowns = root => root.querySelectorAll('select').forEach(enhance);
  window.mountDropdowns(document);
  new MutationObserver(changes => {
    if (active && (!active.field.isConnected || !active.menu.isConnected)) active.close();
    for (const change of changes) for (const node of change.addedNodes) {
      if (node.nodeType !== 1 || !node.isConnected) continue;
      if (node.matches('select')) enhance(node);
      else if (node.childElementCount) window.mountDropdowns(node);
    }
  }).observe(document.body, { childList: true, subtree: true });
})();
