// Component contracts in the same lightweight VM used by the desktop UI tests.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../crates/gui/ui', file), 'utf8');

let focused;
class Element extends EventTarget {
  constructor() {
    super();
    this.nodeType = 1;
    this.dataset = {};
    this.style = {};
    this.children = [];
    this.attrs = new Map();
    this.firstElementChild = {};
    this.lastElementChild = {};
    this.classList = { add() {}, remove() {} };
    this.isConnected = true;
    this.offsetWidth = 160;
    this.offsetHeight = 100;
  }
  showPopover() { this.open = true; }
  hidePopover() { this.open = false; this.onbeforetoggle?.({newState: 'closed'}); }
  setAttribute(key, value) { this.attrs.set(key, value); }
  getAttribute(key) { return this.attrs.get(key) ?? null; }
  removeAttribute(key) { this.attrs.delete(key); }
  querySelectorAll() { return []; }
  append(node) { this.children.push(node); node.isConnected = true; }
  after(node) { this.nextElementSibling = node; }
  matches(query) { return query === ':popover-open' ? this.open : false; }
  closest() { return null; }
  contains(opt) { return this.options.includes(opt); }
  focus() { focused = this; }
  getBoundingClientRect() { return {left:630, right:710, top:650, bottom:686}; }
  scrollIntoView() {}
  remove() { this.isConnected = false; }
}
class MutationObserver {
  constructor(fn) { this.fn = fn; }
  observe(root) { root.mutate = this.fn; }
}
const window = new Element();
window.explorerIcon = name => '<svg>' + name + '</svg>';
const document = new Element();
document.body = new Element();
document.createElement = () => new Element();
let reveal;
const context = vm.createContext({
  window, document, MutationObserver, HTMLElement:Element, Event, queueMicrotask,
  innerWidth:720, innerHeight:720, getComputedStyle: () => ({direction:'rtl'}),
  t:key=>key, uiLanguage:()=>'en', setTimeout(fn) {reveal=fn;}, clearTimeout, cancelAnimationFrame() {},
});
const run = file => vm.runInContext(read(file), context, {filename:file});
run('dropdown.js');
const field = new Element();
field.setAttribute('aria-label', 'Branch');
field.options = ['main', 'hidden', '<b>dev</b>', 'release'].map((label, index) =>
  Object.assign(new Element(), {index, label, hidden:index === 1}));
Object.defineProperty(field, 'selectedOptions', {get: () => [field.options[field.selectedIndex]]});
field.selectedIndex = 0;
const form = new Element();
form.querySelectorAll = () => [field];
window.mountDropdowns(form);
const button = field.nextElementSibling;
assert.ok(field.hidden && field.inert);
assert.equal(button.getAttribute('aria-label'), 'Branch: main');
window.mountDropdowns(form);
assert.equal(button, field.nextElementSibling);
const click = () => button.onclick(new Event('click'));
function key(key) { focused.onkeydown(Object.assign(new Event('keydown'), {key})); }
const events = [];
for (const name of ['input','change']) field.addEventListener(name, e=>events.push([name,e.bubbles]));
click();
assert.equal(focused.children.length, 3);
assert.equal(focused.style.left, '550px');
assert.equal(focused.style.top, '545px');
key('ArrowDown');
key('Enter');
assert.equal(field.selectedIndex, 2);
assert.equal(focused, button);
assert.equal(button.firstElementChild.textContent, '<b>dev</b>');
assert.deepEqual(events, [['input',true],['change',true]]);
click();
key('Home');
key('Escape');
assert.equal(field.selectedIndex, 2);
assert.equal(button.getAttribute('aria-expanded'), 'false');
assert.equal(events.length, 2);
click();
key('r');
key('Enter');
assert.equal(field.selectedIndex, 3);
click();
field.disabled = true;
field.mutate();
assert.ok(button.disabled);
assert.equal(button.getAttribute('aria-expanded'), 'false');
field.after(new Element());
window.mountDropdowns(form);
assert.equal(field.nextElementSibling, button);

run('tooltip.js');
const shadow = new Element();
const close = new Element();
close.setAttribute('title', 'Close (Esc)');
close.setAttribute('aria-describedby', 'other');
close.getRootNode = () => shadow;
close.getClientRects = () => [close.getBoundingClientRect()];
close.matches = query => query.includes('[data-tip]') || query === ':focus-visible';
shadow.querySelectorAll = query => query === '[title]' ? [close] : [];
window.watchTooltips(shadow);
const empty = new Event('pointerover');
empty.composedPath = () => [{matches(){throw Error('Not a DOM element');}}];
shadow.dispatchEvent(empty);
assert.equal(close.getAttribute('title'), null);
const event = new Event('focusin');
event.composedPath = () => [close, shadow];
shadow.dispatchEvent(event);
assert.equal(shadow.children.length, 0);
reveal();
const tip = shadow.children.at(-1);
assert.ok(tip.open);
assert.equal(tip.textContent, 'Close (Esc)');
assert.equal(close.getAttribute('aria-describedby'), 'other egitTooltip');
document.dispatchEvent(Object.assign(new Event('keydown'), {key:'Escape'}));
assert.ok(!tip.open);
assert.equal(close.getAttribute('aria-describedby'), 'other');

// A full commit subject must not cover the graph. Resizing can truncate it.
Object.assign(close,{textContent:'Close (Esc)',clientWidth:120,scrollWidth:120,clientHeight:22,scrollHeight:22});
shadow.dispatchEvent(event);
reveal();
assert.ok(!tip.open);
close.clientWidth=50;
shadow.dispatchEvent(event);
reveal();
assert.ok(tip.open);
shadow.dispatchEvent(new Event('pointerdown'));
close.textContent='';
for (const page of ['crates/gui/ui','prototype']) {
  const script=fs.readFileSync(path.resolve(__dirname,'..',page,'terminal.js'),'utf8');
  assert.doesNotMatch(script,/<button class="commit"[^>]+(?:title|data-tip)=/);
  assert.match(script,/<span class="clip" data-tip=/);
}

// Older WebKitGTK exposes neither the Popover API nor its CSS pseudo-class.
delete Element.prototype.showPopover;
delete Element.prototype.hidePopover;
const legacy = new Element();
legacy.body = new Element();
legacy.createElement = () => new Element();
context.document = legacy;
run('dropdown.js');
run('tooltip.js');
field.disabled = false;
window.mountDropdowns(form);
const fallback = field.nextElementSibling;
fallback.onclick(new Event('click'));
assert.equal(fallback.getAttribute('aria-expanded'), 'true');
assert.equal(focused.style.left, '550px');
legacy.dispatchEvent(new Event('pointerdown'));
assert.equal(fallback.getAttribute('aria-expanded'), 'false');
legacy.dispatchEvent(event);
reveal();
assert.equal(shadow.children.at(-1).textContent, 'Close (Esc)');
assert.equal(close.getAttribute('aria-describedby'), 'other egitTooltip');
legacy.dispatchEvent(new Event('pointerdown'));
assert.equal(close.getAttribute('aria-describedby'), 'other');
console.log('Dynamic dropdowns, keyboard selection, RTL placement and shadow tooltips passed');
