'use strict';
// Run with the same resvg installation as generate_icons.cjs. Coordinates are
// aligned to a 16 px Explorer slot. The dark keyline survives light themes.
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { Resvg } = require('../.work/icon-tools/node_modules/@resvg/resvg-js');
const ico = require('./ico.cjs');
const dir = resolve(__dirname, '../scripts/menu-icons');
mkdirSync(dir, {recursive:true});
const mint = '#5bf3ce', blue = '#82c6ff', gold = '#ffcb75', lilac = '#c1afff', rose = '#ff859c';
const icons = {
  Open: [mint, 'M7 3H3Q2 3 2 4V13Q2 14 3 14H12Q13 14 13 13V9', 'M7 9L14 2M9 2H14V7'],
  Changes: [gold, 'M7 2H3Q2 2 2 3V13Q2 14 3 14H9M5 5H8', 'M6 11L7 8L12 3L14 5L9 10Z'],
  History: [blue, 'M2 7A6 6 0 1 1 3 12M2 3V7H6', 'M8 5V8L11 10'],
  Terminal: [mint, 'M2 3H14V13H2Z', 'M5 6L7 8L5 10M9 10H11'],
  Graph: [lilac, 'M4 5V11M4 9Q12 9 12 6V5', 'M2.5 3.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M10.5 3.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M2.5 12.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0'],
  Gui: [blue, 'M2 2H14V11H2ZM5 14H11M8 11V14', 'M6 3V10'],
  Console: [mint, 'M2 3L7 8L2 13', 'M8 13H14'],
  Projects: [gold, 'M5 12H2V3H6L8 5H13', 'M7 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 12L14 14'],
  New: [mint, 'M5 13H2V3H6L8 5H14V7', 'M11 8V14M8 11H14'],
  Dirty: [rose, 'M7 13H2V3H6L8 5H14V7', 'M10 11.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0'],
  Blame: [blue, 'M2 14Q2 10 5 10T8 14M2.5 5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', 'M11 4H14M11 8H14M11 12H13'],
  Head: [lilac, 'M2 5H14L11 2M14 11H2L5 14', ''],
  Stage: [mint, 'M2 10V14H14V10', 'M8 2V10M4 6H12'],
  Unstage: [rose, 'M2 10V14H14V10', 'M4 6H12'],
};
const sizes = [16,20,24,32,40,48,64];
const parts = [];
for (const [name, [color, shape, detail]] of Object.entries(icons)) {
  const paths = (base, accent) => `<path stroke="${base}" d="${shape}"/>` +
    (detail ? `<path stroke="${accent}" d="${detail}"/>` : '');
  const art = `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke-width="2.85">${paths('#14283d','#14283d')}</g><g stroke-width="1.6">${paths(detail ? '#cedfee' : color,color)}</g></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 16 16">${art}</svg>\n`;
  writeFileSync(resolve(dir, name + '.svg'), svg);
  const frames = new Map(sizes.map(size => [size, new Resvg(svg, {fitTo:{mode:'width', value:size}}).render().asPng()]));
  writeFileSync(resolve(dir, name + '.ico'), ico(sizes, size => frames.get(size)));
  parts.push(`    <g id="menu${name}" transform="scale(1.5)">${art}</g>`);
}
const diagram = resolve(__dirname, '../docs/media/explorer.svg');
let source = readFileSync(diagram,'utf8').replaceAll('\r\n','\n');
source = source.replace(/    <g id="menuOpen"[\s\S]*?(?=    <g id="shared">)/, '')
  .replace('    <g id="shared">', parts.join('\n') + '\n    <g id="shared">');
let index = 0;
source = source.replace(/href="#(?:logo|menu\w+)" transform="translate/g,
  () => 'href="#menu' + Object.keys(icons)[index++] + '" transform="translate');
if (index !== parts.length) throw Error('Explorer illustration is missing a menu item');
writeFileSync(diagram, source);
