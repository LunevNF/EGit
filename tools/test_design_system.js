// Static contracts for the desktop grid. Actual font metrics require visual checks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replaceAll('\r\n', '\n');
const ui = file => read('crates/gui/ui/' + file);
const desktop = ui('desktop.css');
// Empty folders use the standard action group. Link styling must not leak into its buttons.
assert.match(ui('explorer.js'), /class="nextSteps"><button data-act="mkdir"/);
assert.doesNotMatch(ui('explorer.css'), /[.]empty +button *[{]/);
assert.match(ui('controls.css'), /[.]nextSteps button *[{][^}]*display:inline-flex;[^}]*align-items:center;/);
assert.match(ui('catalog-sync.js'), /class="scopeStats"><\/div><small role="status"/);
assert.doesNotMatch(ui('explorer.js'), /action\('choose','right'/);
const compactRules = /:root\[data-history-density="compact"\][^{}]+\{[^{}]*\}/g;
const portraitQuery = '@media (orientation:portrait) and (min-width:701px) and (min-height:960px)';
const [history, portrait] = ui('history.css').replace(compactRules, '').split(portraitQuery);
assert.ok(portrait && portrait.includes('grid-row:1/3') && portrait.includes('body:not(.focus) #body.editor'));
assert.deepEqual(portrait.match(/font-size:[^;]+;/g), ['font-size:12px;']);
assert.ok(ui('terminal-tools.css').includes(portraitQuery));
assert.match(ui('terminal-tools.css'), /grid-template-areas:"projects changes" "history history" "patch patch"/);
const native = ui('native.css');
const template = name => read('prototype/' + name);

// Keep prototype colors, typography and main layout anchors intact while
// allowing spacing and control sizes to use responsive design tokens.
for (const name of ['desktop.css', 'history.css']) {
  const actual = name === 'history.css' ? history : ui(name);
  const baseline = template(name);
  const palette = css => css.match(/#[a-f\d]{3,8}\b/gi);
  const fonts = css => css.match(/\bfont(?:-size|-weight)?:[^;]+;/g);
  assert.deepEqual(palette(actual), palette(baseline), name + ' colors');
  assert.deepEqual(fonts(actual), fonts(baseline), name + ' typography');
  assert.deepEqual(actual.match(/@media[^{]+/g), baseline.match(/@media[^{]+/g), name + ' breakpoints');
}
const css = [desktop, history, native].join('\n');
const values = (source, token) => Array.from(
  source.matchAll(new RegExp('--' + token + ': (\\d+)px;', 'g')), match => Number(match[1]),
);
const px = token => {
  const result = values(css, token);
  assert.equal(result.length, 1, token);
  return result[0];
};
for (const [selector, token] of [
  ['.fileTitle', 'toolbar'], ['.return', 'toolbar'], ['.pair .row', 'toolbar'],
  ['.fileTools', 'subbar'], ['.logHead', 'subbar'], ['.return + .fileTitle', 'subbar'],
  ['.item button', 'list-row'], ['.logRow .choose', 'list-row'],
]) {
  const block = css.split('\n' + selector + ' {')[1]?.split('}')[0];
  assert.ok(block?.includes('height: var(--' + token + ');'), selector);
}
assert.ok(desktop.includes('grid-template-rows: var(--toolbar) var(--subbar) minmax(0, 1fr) var(--list-row);'));
assert.equal(px('titlebar'), 48);
assert.ok(template('desktop.css').includes('grid-template-rows: ' + px('titlebar') + 'px minmax(0, 1fr) ' + px('statusbar') + 'px;'));
assert.ok(template('desktop.css').includes('grid-template-rows: ' + values(desktop, 'toolbar')[0] +
  'px ' + values(desktop, 'subbar')[0] + 'px minmax(0, 1fr) ' + px('list-row') + 'px;'));
assert.ok(template('history.css').includes('grid-template-rows: minmax(0, 1fr) ' + px('control-height') + 'px;'));
assert.ok(history.includes('grid-template-columns: var(--choose-width) var(--cols);'));
assert.ok(history.includes('grid-template-columns: var(--cols);'));
assert.match(history, /\.commitMeta \.sha,\s*\.commitMeta small\s*\{[^}]*white-space: nowrap;[^}]*flex: none;/);
assert.match(history, /\.commitMeta \.tag\s*\{[^}]*min-width: 0;/);
assert.ok(ui('history.js').includes('class="row commitMeta"'));
assert.ok(desktop.includes('--divider: var(--stroke) solid var(--line);'));
assert.equal(px('stroke'), 1);
assert.ok(native.includes('min-height: var(--toolbar);'));
assert.equal(px('commit-row'), 50);
const denseCss = ui('history.css').match(compactRules).join('\n');
assert.ok(denseCss.includes('--commit-row: 22px;'));
assert.match(denseCss, /\.subject \{[^}]*flex-flow:row nowrap/);
assert.match(denseCss, /\.choose \{[^}]*height:var\(--commit-row\)/);
assert.ok(ui('history.js').includes('const height = dense ? 22 : 50;'));

// The preview and installed client must use the same SVG row boundaries.
const railsSource = source => source.match(/function rails\(rows\) \{[\s\S]*?\n\}/)[0];
assert.equal(railsSource(template('history.js')), railsSource(ui('history.js')));
assert.deepEqual(template('density.css').match(compactRules).slice(0, ui('history.css').match(compactRules).length),
  ui('history.css').match(compactRules));
assert.ok(template('history.css').includes('height: var(--commit-row);'));
assert.ok(template('history.css').includes('--choose-width: 40px;'));
assert.match(template('history.css'), /\.logRow \.choose \{[^}]*width: var\(--choose-width\)/);
assert.doesNotMatch(template('history.css'), /(--[\w-]+):\s*var\(\1\)/);
assert.ok(template('history.css').includes('grid-template-columns: var(--choose-width) var(--cols);'));
assert.match(ui('catalog.css'), /\.catalogTools button,\.catalogTools input \{ height:32px/);
assert.ok(!ui('catalog-view.js').includes('class="catalogHead"'));

// Calculate the remaining title width at each transition in the compact graph.
const widths = Array.from(history.matchAll(/--cols: ([^;]+);/g), match => {
  const cols = match[1].split('minmax(0, 1fr)').join('').trim().split(/\s+/).map(Number.parseFloat);
  assert.ok(cols[0] >= 92);
  return cols;
});
const [wide, medium, compact] = values(desktop, 'inset');
const [rail] = values(desktop, 'side');
const {minWidth} = JSON.parse(read('crates/gui/tauri.conf.json')).app.windows[0];
assert.ok(desktop.includes('--details-width: clamp(335px, 25%, 420px);'));
assert.ok(desktop.includes('--files-width: clamp(268px, 20vw, 338px);'));
// The two-column desktop grid starts above 880px. Narrow windows stack the panels.
assert.equal(minWidth,720);
assert.ok(minWidth - 58 - 88 - 110 - 66 - 64 - 32 - 6 * 5 - 16 >= 160);
for (const w of [881, 900, 1090, 1091, 1280, 1281, 1366, 1400, 1401, 1490, 1491, 1920]) {
  const fixed = widths[w <= 1090 ? 3 : w <= 1280 ? 2 : w <= 1490 ? 1 : 0];
  const details = Math.min(420, Math.max(335, (w - rail) / 4));
  const gutter = w > 1400 ? wide : w > 880 ? medium : compact;
  const title = w - rail - details - gutter - px('list-row') - px('gap') * (fixed.length + 1)
    - fixed.reduce((sum, size) => sum + size, 0) - 16;
  assert.ok(title >= 160, 'Commit title at ' + w + 'px: ' + title);
  const files = w < 900 ? 248 : Math.min(338, Math.max(268, w / 5));
  assert.ok(w - rail - files >= 550, 'Reader at ' + w + 'px');
}
console.log('Desktop grid, prototype palette, typography and compact widths passed');

const logo = ui('egit.svg');
assert.equal(template('egit.svg'), logo);
assert.ok(read('docs/media/explorer.svg').includes(logo.split('</title>')[1].split('</svg>')[0]));
for (const html of [ui('index.html'), ui('terminal.html'), ...['index.html', 'terminal.html', 'shell.html'].map(template)]) {
  assert.ok(html.includes('href="egit.svg"'));
  assert.ok(html.includes('<img src="egit.svg" width="32" height="32" alt="">EGit'));
}
assert.match(history, /\.commitFiles\s*\{[^}]*overflow: auto/);
assert.match(history, /#details #changed\s*\{[^}]*grid-template-rows: auto minmax\(0, 1fr\) auto/);
assert.equal(ui('header.css'), template('header.css'));
assert.match(ui('header.css'), /header \.brand\s*\{[^}]*flex: 0 0 var\(--side\)/);
assert.ok(history.includes('grid-template-rows: minmax(0, 1fr) var(--control-height);'));

// The desktop prototype uses shared vector assets and paint-only state changes.
const icons = {window:{}};
require('node:vm').runInNewContext(template('explorer-icons.js'), icons);
const glyphs = ['sync', 'fetch', 'pull', 'up'].map(key => icons.window.explorerIcon(key, 16));
assert.equal(new Set(glyphs).size, 4);
for (const svg of glyphs) {
  assert.match(svg, /class="lucide lucide-/);
  assert.match(svg, /width="16" height="16"|width="16"\s+height="16"/);
}
for (const page of ['explorer', 'index', 'shell']) {
  assert.ok(template(page+'.html').includes('src="explorer-icons.js"'));
}
for (const file of ['desktop.js', 'shell.js', 'explorer.js']) {
  assert.doesNotMatch(template(file), /<path\b|<svg\b/);
}
const controls = template('controls.css');
for (const [,styles] of controls.matchAll(/[^{}]*:(?:hover|focus-visible|active)[^{}]*\{([^{}]*)\}/g)) {
  assert.doesNotMatch(styles, /(?:^|;)\s*(?:padding[\w-]*|margin[\w-]*|font[\w-]*|height|width|transform|border-width)\s*:/);
}
assert.match(icons.window.explorerIcon('prev'), /lucide-chevron-up/);
assert.match(icons.window.explorerIcon('next'), /lucide-chevron-down/);
assert.match(icons.window.explorerIcon('right'), /lucide-chevron-right/);
for (const page of ['explorer', 'index', 'terminal']) {
  const html = template(page + '.html');
  assert.match(html, /href="dropdown\.css"/);
  assert.match(html, /src="dropdown\.js"/);
}
assert.match(template('setup.js'), /window\.mountDropdowns\(form\)/);
const syncDemo = template('project-sync-demo.js');
assert.match(syncDemo, /toolbar\.hidden\s*=\s*view\s*===\s*'catalog'/);
assert.match(syncDemo, /setAttribute\('aria-label',\s*label\)/);

// Tooltips use the same component in every interactive prototype, including setup.
for (const page of ['explorer', 'index', 'terminal', 'shell']) {
  const html = template(page + '.html');
  assert.match(html, /href="tooltip\.css"/);
  assert.match(html, /src="tooltip\.js"/);
  assert.doesNotMatch(html, /\stitle\s*=/);
}
for (const file of ['desktop','history','editor','explorer','shell','terminal','catalog-demo','setup']) {
  assert.doesNotMatch(template(file+'.js'), /\stitle=|\.title\s*=(?!=)/, file);
}
assert.match(template('setup.js'), /watchTooltips\(root\)/);
assert.doesNotMatch(syncDemo, /setAttribute\(['"]role['"],\s*['"]tooltip['"]\)/);

// Dialog buttons use the same resting surface before any pointer interaction.
const dialogs=ui('dialog-controls.css');
for(const file of ['index.html','terminal.html','setup.js']){
  assert.ok(ui(file).includes('href="dialog-controls.css"'), file);
}
for (const name of ['control-face','control-edge','control-hover','control-down','control-gap','field-size']) {
  assert.ok(dialogs.includes('--'+name+':'),name);
}
assert.doesNotMatch(dialogs, /#[0-9a-f]{6}\b/i);
assert.match(dialogs,/border:1px solid var\(--command-edge/);
assert.match(dialogs,/background:var\(--command-face/);
assert.match(dialogs,/:focus-visible/);
assert.doesNotMatch(dialogs,/\.lrpatch|\.cloneRepos|#paletteResults|\.themeChoices/);
for (const action of ['add','login','whoami','logout']) {
  assert.ok(ui('accounts.js').includes("dialogAction('"+action+"'"));
}
assert.ok(ui('clone.css').includes('grid-template-columns:minmax(0,1fr) max-content'));
assert.ok(ui('clone.css').includes(':is(.cloneAddress,.cloneDestination) { display:contents; }'));
assert.ok(ui('clone.css').includes(':is(#cloneAddress,#clonePath) { grid-column:1; }'));

// Provider tabs must not acquire the rounded hover or full border of a command.
assert.doesNotMatch(dialogs, /[.]providers|data-service/);
const tabs = ui('hub.css').split(':is(dialog .accounts .providers button[data-service], #body .remoteHub button.tab)')[1];
assert.ok(tabs);
assert.match(tabs, /border:0;\s*border-radius:0;/);
assert.match(tabs, /&:hover \{ background:color-mix/);
assert.match(tabs, /aria-pressed=true[^}]+box-shadow:inset 0 -2px var\(--accent\)/);
