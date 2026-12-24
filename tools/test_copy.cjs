'use strict';
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');

const cwd = resolve(__dirname, '..');
const files = execFileSync('git', ['ls-files', '-z'], {cwd, encoding:'utf8'}).split('\0');
const violations = [];
const separators = new Set([0xb7,0x2022,0x2027,0x2219,0x22c5]);
function forbidden(line) {
  if (/&(?:middot|bull|bullet|centerdot|sdot);/i.test(line)) return true;
  for (const char of line) if (separators.has(char.codePointAt(0))) return true;
  for (const [,decimal,hex,escape] of line.matchAll(/&#(?:(\d+)|x([0-9a-f]+));|\\(?:u|x)\{?([0-9a-f]{2,6})\}?/gi)) {
    if (separators.has(decimal ? Number(decimal) : parseInt(hex || escape,16))) return true;
  }
  return false;
}
for (const file of files) {
  if (!/\.(rs|html|js|cjs|css|md|nsi|ps1|py|sh|toml|yml|svg)$/.test(file)) continue;
  const lines = readFileSync(resolve(cwd, file), 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (forbidden(line))
      violations.push(file + ':' + (i + 1));
  });
}
assert.deepEqual(violations, [], 'Уберите декоративные разделители из текста');
console.log('Проверка текстов пройдена');
