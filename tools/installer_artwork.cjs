// After tools/generate_icons.cjs, run node tools/installer_artwork.cjs.
// The signed and unsigned installers consume the checked-in BMPs without npm.
'use strict';
const assert = require('node:assert/strict');
const {mkdirSync, readFileSync, writeFileSync} = require('node:fs');
const path = require('node:path');
const {Resvg} = require('../.work/icon-tools/node_modules/@resvg/resvg-js');
const gui = path.resolve(__dirname, '../crates/gui');
const output = path.resolve(__dirname, '../scripts/artwork');
const mark = readFileSync(path.join(gui, 'ui/egit.svg'));
const ico = readFileSync(path.join(gui, 'icons/icon.ico'));
const font = {loadSystemFonts: false};

// Paths keep the wordmark independent of installed fonts.
function wordmark(x, y, scale, color) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="${color}">
    <path d="M0 1h16v4H5v5h10v4H5v5h11v4H0Z"/>
    <path d="M39 4l-3 3a8 8 0 0 0-5.8-2.2c-9 0-9 14.4 0 14.4 1.8 0 3.2-.3 4.5-1.1v-3.5H30v-4h9.5V20a15 15 0 0 1-9.4 3.4C14.3 23.4 14.3.6 30.1.6 34.3.6 37 2 39 4Z"/>
    <rect x="43" y="7" width="4.6" height="16"/><circle cx="45.3" cy="2.6" r="2.6"/>
    <path d="M53 3h4.6v4H62v3.8h-4.4v6c0 2.4 1.5 2.9 4.4 2v3.8c-5.6 1.9-9-.1-9-5v-6.8h-3V7h3Z"/>
  </g>`;
}

function artwork(name, width, height, size, x, y, background) {
  const icon = new Resvg(mark, {font, fitTo: {mode: 'width', value: size}}).render();
  assert.equal(icon.height, size);
  assert.ok(ico.includes(icon.asPng()), 'Regenerate icon.ico from egit.svg first');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${background}</svg>`;
  const pixels = new Resvg(svg, {font}).render().pixels;
  const logo = icon.pixels;
  // Windows BITMAPINFOHEADER, uncompressed 24-bit BGR, bottom row first.
  const stride = (width * 3 + 3) & ~3;
  const bmp = Buffer.alloc(54 + height * stride);
  bmp.write('BM');
  bmp.writeUInt32LE(bmp.length, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeUInt32LE(width, 18);
  bmp.writeUInt32LE(height, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.writeUInt32LE(height * stride, 34);
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const src = (row * width + col) * 4;
      const dest = 54 + (height - 1 - row) * stride + col * 3;
      const inside = col >= x && col < x + size && row >= y && row < y + size;
      const i = ((row - y) * size + col - x) * 4;
      const alpha = inside ? logo[i + 3] / 255 : 0;
      for (let c = 0; c < 3; c++) {
        const value = alpha ? logo[i + c] * alpha + pixels[src + c] * (1 - alpha) : pixels[src + c];
        bmp[dest + 2 - c] = Math.round(value);
      }
    }
  }
  const file = path.join(output, name + '.bmp');
  if (process.argv.includes('--check')) assert.ok(readFileSync(file).equals(bmp), file);
  else writeFileSync(file, bmp);
}

mkdirSync(output, {recursive: true});
artwork('header', 150, 57, 40, 18, 8, `
  <rect width="150" height="57" fill="white"/>
  ${wordmark(69, 16, 1, '#11303d')}`);
artwork('wizard', 164, 314, 128, 18, 70, `
  <defs>
    <linearGradient id="sky" x2=".45" y2="1">
      <stop stop-color="#173f4a"/><stop offset="1" stop-color="#080f1c"/>
    </linearGradient>
  </defs>
  <rect width="164" height="314" fill="url(#sky)"/>
  <g stroke="#52e3ca" stroke-width="1.5" opacity=".34" fill="none">
    <path d="M41 0v19q0 12 12 12h70q12 0 12 12v18M98 0v19q0 12-12 12"/>
    <path d="M29 314v-28q0-12 12-12h70q12 0 12-12v-8M89 274q12 0 12 12v28"/>
    <g fill="#12323e">
      <circle cx="41" cy="12" r="3.5"/><circle cx="85" cy="31" r="3.5"/>
      <circle cx="135" cy="58" r="3.5"/><circle cx="123" cy="254" r="3.5"/>
      <circle cx="86" cy="274" r="3.5"/><circle cx="29" cy="301" r="3.5"/>
    </g>
  </g>
  ${wordmark(40, 212, 1.35, '#edfffb')}`);
