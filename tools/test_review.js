const assert = require('node:assert/strict');
const {filesOf,rowsOf,filename} = require('../crates/gui/ui/review');
require('./test_patch_parity');
assert.equal(filename('a/path',false),'a/path');
assert.equal(filename('/dev/null'),'');
assert.equal(filename('a/b/path'),'b/path');
const diff = [
  'diff --git a/old file b/new file', '--- a/old file\t', '+++ b/new file\t',
  '@@ -4,2 +6,3 @@ test', '--- deletion', '+++ addition', '+ok', ' context',
  '@@ -25 +30 @@', '-last', '\\ No newline at end of file', '+final',
  'diff --git a/x b/x', '--- /dev/null', '+++ "b/\\320\\260.js"', '@@ -0,0 +1 @@', '+<input>',
  'diff --git a/x b/x', '--- a/remove', '+++ /dev/null', '@@ -1 +0,0 @@', '-delete',
  'diff --git a/image b/image', 'Binary files a/image and b/image differ'
].join('\n');
const files = filesOf(diff);
assert.deepEqual(files.map(f=>[f.oldPath,f.path]),[
  ['old file','new file'],['а.js','а.js'],['remove','remove']
]);
assert.deepEqual(rowsOf(files[0]).filter(r=>r.side).map(r=>[r.side,r.line,r.oldLine]),[
  ['LEFT',4,4],['RIGHT',6,undefined],['RIGHT',7,undefined],['RIGHT',8,5],
  ['LEFT',25,25],['RIGHT',30,undefined]
]);
assert.equal(rowsOf(files[1])[1].text,'+<input>');
assert.equal(rowsOf(files[2])[1].line,1);
assert.deepEqual(filesOf(''),[]);
assert.equal(filename('"b/x\\a\\b\\v\\f"'), 'x\x07\b\v\f');
assert.throws(() => filename('"b/\\777"'));
const separators = 'diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -0,0 +1 @@\n+text\u2028diff --git a/x b/x\r--- a/x\r+++ b/x';
assert.equal(filesOf(separators).length, 1);
assert.equal(rowsOf(filesOf(separators)[0])[1].text, separators.split('\n').at(-1));
console.log('Line review - renamed, added, deleted, quoted UTF-8 paths, multiple hunks OK');
