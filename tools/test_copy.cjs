'use strict';
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');

const cwd = resolve(__dirname, '..');
const files = execFileSync('git', ['ls-files', '-z'], {cwd, encoding:'utf8'}).split('\0');
const violations = [];
for (const file of files) {
  if (!/\.(rs|html|js|cjs|css|md|nsi|ps1|py|sh|toml|yml)$/.test(file)) continue;
  const lines = readFileSync(resolve(cwd, file), 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/[\u00b7\u2022\u2027\u2219\u22c5]|&(?:middot|bull|#183|#8226);/i.test(line))
      violations.push(file + ':' + (i + 1));
  });
}
assert.deepEqual(violations, [], 'Уберите декоративные разделители из текста');
console.log('Проверка текстов пройдена');
