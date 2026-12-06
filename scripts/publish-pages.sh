#!/usr/bin/env bash
# Publishes a built site to the gh-pages branch with plain git.
# (actions/checkout and most deploy actions can't handle this repo's SHA-256 object format.)
#
#   publish-pages.sh root            <dir>      <message>   # main site; keeps /pr-preview/
#   publish-pages.sh pr-preview/pr-N <dir>      <message>   # one PR preview
#   publish-pages.sh pr-preview/pr-N --remove   <message>   # delete a PR preview
#
# Needs GITHUB_TOKEN and GITHUB_REPOSITORY (set by GitHub Actions). Retries if another
# job pushed to gh-pages first.
set -euo pipefail

target="$1"; src="$2"; msg="$3"
case "$target" in root | pr-preview/pr-[0-9]*) ;; *) echo "bad target: $target" >&2; exit 2 ;; esac
[ "$src" = "--remove" ] || src="$(cd "$src" && pwd)"

url="${PAGES_REMOTE:-https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git}"
format="$(git rev-parse --show-object-format 2>/dev/null || echo sha256)"

publish_once() {
  local work
  work="$(mktemp -d)"
  if git ls-remote --exit-code --heads "$url" gh-pages >/dev/null 2>&1; then
    git clone --quiet --depth 1 --branch gh-pages "$url" "$work"
  else
    git init --quiet --object-format="$format" -b gh-pages "$work"
    git -C "$work" remote add origin "$url"
    touch "$work/.nojekyll"
  fi

  if [ "$target" = root ]; then
    # replace everything except git metadata and PR previews
    find "$work" -mindepth 1 -maxdepth 1 ! -name .git ! -name pr-preview -exec rm -rf -- {} +
    cp -a "$src"/. "$work"/
  else
    rm -rf -- "${work:?}/${target}"
    if [ "$src" != "--remove" ]; then
      mkdir -p "$work/$target"
      cp -a "$src"/. "$work/$target"/
    fi
  fi

  cd "$work"
  git add -A
  if git diff --cached --quiet; then
    echo "gh-pages already up to date"
    return 0
  fi
  git -c user.name="github-actions[bot]" \
      -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
      commit --quiet -m "$msg"
  git push --quiet origin gh-pages
}

for attempt in 1 2 3 4 5; do
  # Run in a subshell outside any `if`, so `set -e` still applies inside publish_once.
  set +e
  (set -e; publish_once)
  status=$?
  set -e
  if [ "$status" -eq 0 ]; then
    echo "Published $target"
    exit 0
  fi
  echo "Publish failed (attempt $attempt); retrying" >&2
  sleep $((attempt * 3))
done
exit 1
