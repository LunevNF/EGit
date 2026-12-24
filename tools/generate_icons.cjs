// From the repository root, run only after editing crates/gui/ui/egit.svg:
// npm install --prefix .work/icon-tools --no-save --ignore-scripts @resvg/resvg-js@2.6.2
// node tools/generate_icons.cjs
// Generated binaries are checked in. The application and packaging jobs do not need npm.
'use strict';
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { Resvg } = require('../.work/icon-tools/node_modules/@resvg/resvg-js');
const gui = path.resolve(__dirname, '../crates/gui');
const svg = readFileSync(path.join(gui, 'ui/egit.svg'));
const output = (name, data) => writeFileSync(path.join(gui, 'icons', name), data);
const images = new Map();
function png(size) {
  if (!images.has(size)) {
    const render = new Resvg(svg, {fitTo: {mode: 'width', value: size}}).render();
    assert.equal(render.width, size);
    assert.equal(render.height, size);
    const rgba = render.pixels;
    assert.equal(rgba[3], 0);
    assert.equal(rgba[4 * (size * size / 2 + size / 2) + 3], 255);
    images.set(size, render.asPng());
  }
  return images.get(size);
}

// ICONDIR followed by ICONDIRENTRY records and independent 32-bit PNG images.
function ico(sizes) {
  const directory = Buffer.alloc(6 + sizes.length * 16);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  let offset = directory.length;
  for (const [index, size] of sizes.entries()) {
    const start = 6 + 16 * index;
    directory[start] = directory[start + 1] = size === 256 ? 0 : size;
    directory.writeUInt16LE(1, start + 4);
    directory.writeUInt16LE(32, start + 6);
    directory.writeUInt32LE(png(size).length, start + 8);
    directory.writeUInt32LE(offset, start + 12);
    offset += png(size).length;
  }
  return Buffer.concat([directory, ...sizes.map(png)]);
}

function chunk(type, payload) {
  const header = Buffer.alloc(8);
  header.write(type, 'ascii');
  header.writeUInt32BE(8 + payload.length, 4);
  return Buffer.concat([header, payload]);
}
const mac = {icp4:16, icp5:32, ic07:128, ic08:256, ic09:512,
  ic11:32, ic12:64, ic13:256, ic14:512, ic10:1024};
output('icon.png', png(256));
output('icon.ico', ico([16, 20, 24, 32, 40, 48, 64, 128, 256]));
output('icon.icns', chunk('icns', Buffer.concat(
  Object.entries(mac).map(([type, size]) => chunk(type, png(size)))
)));

// Keep the standalone prototype and Explorer illustration self-contained.
const mark = svg.toString('utf8').replaceAll('\r\n', '\n').split('</title>')[1].split('</svg>')[0];
writeFileSync(path.resolve(__dirname, '../prototype/egit.svg'), svg);
const diagram = path.resolve(__dirname, '../docs/media/explorer.svg');
const drawing = readFileSync(diagram, 'utf8').replaceAll('\r\n', '\n');
const updated = drawing.replace(/<g id="logo"[^>]*>[\s\S]*?<g id="folder">/,
  () => '<g id="logo" transform="scale(.75)">' + mark + '    </g>\n    <g id="folder">');
assert.ok(updated.includes(mark));
writeFileSync(diagram, updated);
