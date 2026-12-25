#!/usr/bin/env bash
set -euo pipefail

test "$GITHUB_REPOSITORY" = LunevNF/EGit
test "$GITHUB_REF" = refs/heads/main
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
latest=$(gh api "repos/$GITHUB_REPOSITORY/releases/latest" --jq .tag_name)
if [[ "$latest" != "v$VERSION" ]]; then
  echo "Keeping the gallery for $latest"
  exit 0
fi

cd gallery
for lang in docs/media docs/media/ru; do
  test -s "$lang/README.md"
  test -s "$lang/tour.gif"
  test "$(find "$lang" -maxdepth 1 -name '*.jpg' | wc -l)" = 16
  test "$(find "$lang" -maxdepth 1 -name '*.webp' | wc -l)" = 18
done
git init -q -b gallery
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git config credential.helper '!gh auth git-credential'
git remote add origin "https://github.com/$GITHUB_REPOSITORY.git"
if [[ -n "$(git ls-remote --heads origin refs/heads/gallery)" ]]; then
  git fetch --depth=1 origin refs/heads/gallery
  git update-ref refs/heads/gallery FETCH_HEAD
fi
git add -- docs/media
if ! git diff --cached --quiet; then
  git commit -qm "docs: обновили галерею EGit v$VERSION ($GITHUB_SHA)"
  git push origin HEAD:refs/heads/gallery
fi
