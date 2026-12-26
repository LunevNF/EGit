'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { resolve } = require('node:path');

const cwd = resolve(__dirname, '..');
const git = (...args) => execFileSync('git', args, {cwd, encoding: 'utf8'}).trim();
assert.equal(git('rev-parse', 'HEAD'), process.env.EXPECTED_SHA, 'Unexpected source revision');
if (process.env.RELEASE_MODE === 'publish-preview') {
  assert.equal(process.env.SOURCE_REF, 'refs/heads/dev', 'Preview requires dev');
  assert.equal(process.env.REQUESTED_SHA, process.env.EXPECTED_SHA, 'Review and specify the exact SHA');
}
assert.equal(git('status', '--porcelain'), '', 'Use a clean checkout');
assert(!existsSync(resolve(cwd, 'dist')), 'Use an empty build workspace');
for (const name of ['i18n', 'session', 'history_pages', 'avatars', 'revisions', 'file_menu', 'native_ui', 'terminal_ui', 'review', 'accounts', 'about', 'window_controls', 'catalog', 'dropdowns', 'clone', 'folders', 'hub_library', 'design_system']) {
  execFileSync(process.execPath, [resolve(__dirname, 'test_' + name + '.js')], { cwd, stdio: 'inherit' });
}
require('./test_copy.cjs');
require('./themes.cjs');
