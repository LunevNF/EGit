'use strict';

// The same plain-text format is used in the CLI, clipboard and activity log.
// Only parse error surfaces, never user file contents or commit messages.
function splitGitError(value) {
  const raw = String(value);
  const marker = '\nGit: ';
  const pos = raw.indexOf(marker);
  return pos < 0 ? {summary:raw,detail:''}
    : {summary:raw.slice(0,pos),detail:raw.slice(pos+1)};
}

function errorHtml(value) {
  const {summary,detail} = splitGitError(value);
  return detail ? '<span class="gitReason">' + esc(summary) + '</span><small class="gitDetail">' +
    esc(detail) + '</small>' : esc(summary);
}

function showErrorText(node,value) {
  const {summary,detail} = splitGitError(value);
  if (!detail) {
    node.textContent = summary;
    return;
  }
  node.innerHTML = errorHtml(value);
}
