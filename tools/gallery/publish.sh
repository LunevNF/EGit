#!/usr/bin/env bash
set -euo pipefail

test "$GITHUB_REPOSITORY" = LunevNF/EGit
[[ "$GITHUB_REF" == refs/heads/release/?* ]]
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"

for lang in gallery/docs/media gallery/docs/media/ru; do
  test -s "$lang/README.md"
  test -s "$lang/tour.gif"
  jpg=("$lang"/*.jpg)
  webp=("$lang"/*.webp)
  test "${#jpg[@]}" = 26
  test "${#webp[@]}" = 29
done

git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git fetch origin refs/heads/gallery:refs/remotes/origin/gallery
# Build the independent gallery tree without staging any source files.
tree=$(
  set -e
  export GIT_INDEX_FILE="$RUNNER_TEMP/gallery-$GITHUB_SHA.index"
  git read-tree --empty
  git --work-tree="$PWD/gallery" add -f -- docs/media
  git write-tree
)
inputs=$(python3 tools/gallery/links.py inputs)
media=$(git commit-tree "$tree" -p refs/remotes/origin/gallery \
  -m "docs: пересняли галерею для $GITHUB_SHA" -m "$inputs")
python3 tools/gallery/links.py pin "$media"
git add -- README.md docs/workflows.md docs/media/README.md docs/media/ru/README.md
git commit -m 'docs: закрепили снимки и GIF за коммитом галереи'
# Both updates are fast-forwards or neither is published.
git push --atomic origin "$media:refs/heads/gallery" "HEAD:$GITHUB_REF"
