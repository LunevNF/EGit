const assert = require('node:assert/strict');
const { history, compare } = require('../prototype/revisions.js');
const rows = history('feature/session-cache');
assert.equal(rows.length, 17);
assert.equal(new Set(rows.map((c) => c.hash)).size, rows.length);
for (const [i, c] of rows.entries()) {
  for (const h of c.parents) assert.ok(rows.findIndex((p) => p.hash === h) > i);
  const parent = rows.find((p) => p.hash === c.parents[0]);
  assert.ok(compare(parent?.tree ?? {}, c.tree).length);
}

function verify(a, b) {
  const changes = compare(a, b);
  const restored = { ...a };
  for (const p of changes) {
    const before = p.rows.filter((r) => r.a !== null);
    const after = p.rows.filter((r) => r.b !== null);
    assert.deepEqual(
      before.map((r) => r.a),
      a[p.path] ?? [],
    );
    assert.deepEqual(
      before.map((r) => r.l),
      before.map((_, i) => i + 1),
    );
    assert.deepEqual(
      after.map((r) => r.r),
      after.map((_, i) => i + 1),
    );
    assert.equal(p.created, !Object.hasOwn(a, p.path));
    assert.equal(p.deleted, !Object.hasOwn(b, p.path));
    assert.equal(p.removed, before.filter((r) => r.block).length);
    assert.equal(p.added, after.filter((r) => r.block).length);
    assert.equal(p.blocks, Math.max(0, ...p.rows.map((r) => r.block)));
    for (const row of p.rows) if (!row.block) assert.equal(row.a, row.b);
    if (p.deleted) delete restored[p.path];
    else restored[p.path] = after.map((r) => r.b);
  }
  assert.deepEqual(restored, b);
  return changes;
}
for (const a of rows)
  for (const b of rows) {
    const forward = verify(a.tree, b.tree);
    assert.equal(forward.length === 0, require('node:util').isDeepStrictEqual(a.tree, b.tree));
    const reverse = compare(b.tree, a.tree);
    for (const p of forward) {
      const back = reverse.find((file) => file.path === p.path);
      assert.equal(p.added, back.removed);
      assert.equal(p.removed, back.added);
    }
  }
verify({ empty: [], x: ['', 'foo', 'foo', 'bar'] }, { y: [], x: ['foo', 'bar', 'foo', ''] });
verify({}, {});
// A merge may have the exact tree of one parent.
assert.deepEqual(compare(rows[7].tree, rows[8].tree), []);
assert.equal(compare(rows[4].tree, rows[0].tree).length, 7);
console.log('17 revisions, 272 directed comparisons, 17 identities and edge cases passed');
