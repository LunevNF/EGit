// These samples are also read by the Ratatui test in crates/tui/src/patch.rs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {filename, filesOf, rowsOf} = require('../crates/gui/ui/review');
const samples = require('../crates/tui/fixtures/patches.json');
const sandbox = vm.createContext({
  window: {patchFilename: filename},
  document: {querySelectorAll: () => []},
});
vm.runInContext(fs.readFileSync(require.resolve('../crates/gui/ui/common.js'), 'utf8'), sandbox);

const patch = samples.flatMap(sample => sample.patch).join('\n') + '\n';
for (const keepLines of [true, false]) {
  const parsed = sandbox.parseGitPatch(patch, keepLines);
  assert.equal(parsed.length, samples.length);
  assert.equal(parsed.map(file => file.raw).join(''), patch);
  samples.forEach(({path, added, removed, rows}, i) => {
    const file = parsed[i];
    assert.equal(file.path, path);
    assert.equal(file.added, added, path);
    assert.equal(file.removed, removed, path);
    assert.equal(file.blocks, rows.at(-1)?.[0] ?? 0, path);
  });
}
const targets = samples.filter(sample => sample.rows.length);
const files = filesOf(patch);
assert.equal(files.length, targets.length);
files.forEach((file, i) => {
  const {path, oldPath, rows} = targets[i];
  assert.equal(file.path, path);
  assert.equal(file.oldPath, oldPath);
  const actual = [];
  let block = 0;
  for (const row of rowsOf(file)) {
    if (!row.side) block++;
    else actual.push([block, row.side, row.line, row.oldLine ?? null]);
  }
  assert.deepEqual(actual, rows, path);
});
console.log('Shared diff fixtures passed for paths, counts, hunks and review targets');
