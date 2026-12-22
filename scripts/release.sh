#!/usr/bin/env bash
# Tag and publish the release for the version in VERSION.
#   scripts/release.sh            tag vX.Y.Z at HEAD, push it, create or update the GitHub release
#   scripts/release.sh --history  also create the v0.1.0 … v0.6.0 and v1.2.0 tags on their commits (no releases)
# Needs git, python3 and the GitHub CLI (brew install gh; gh auth login).
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=djayuffe/unit-distance-field-explorer
V=$(tr -d '[:space:]' < VERSION); T="v$V"
[[ $V =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$ ]] || { echo "VERSION is not semantic: $V" >&2; exit 1; }
command -v gh >/dev/null || { echo "gh not found: brew install gh && gh auth login" >&2; exit 1; }
[[ -z $(git status --porcelain) ]] || { echo "working tree not clean" >&2; exit 1; }
grep -q "^## \[$V\]" CHANGELOG.md || { echo "CHANGELOG.md has no [$V] section" >&2; exit 1; }
grep -q "^version: $V$" CITATION.cff || { echo "CITATION.cff version is not $V" >&2; exit 1; }
python3 build.py >/dev/null
git diff --quiet -- index.html || { git checkout -- index.html; echo "index.html is stale: run python3 build.py and commit it" >&2; exit 1; }
git fetch -q --tags origin

tag() { # name commit
  if git rev-parse -q --verify "refs/tags/$1" >/dev/null; then echo "  $1 exists ($(git rev-parse --short "$1^{commit}"))"
  else git tag -a "$1" "$2" -m "$1"; echo "  $1 → $(git rev-parse --short "$2")"; fi
}
if [[ ${1:-} == --history ]]; then
  echo "history tags:"
  while read -r t c; do tag "$t" "$c"; done <<'TAGS'
v0.1.0 a46a579971be78a7b86c03398bba55ca1aaa5b74
v0.2.0 57f5f51664e7bf19f036c0f44fc62465f355ceb8
v0.3.0 464cd91817e2db2fb445e53e3aeba32c2ea99631
v0.4.0 6eefe29bcc0e967199f171dbab98ff158f963387
v0.5.0 3551da466ead1d5ba801a18652350c51b17e595b
v0.6.0 e4eb510837198cd264897fbc4018c83b533482b2
v1.2.0 3f324d8ea149011f7c48210ab77471c3110018c7
TAGS
fi
echo "release tag:"; tag "$T" HEAD
git push -q origin "$(git branch --show-current)"
git push -q origin --tags

notes=$(mktemp)
awk -v v="$V" 'index($0,"## ["v"]")==1{f=1;next} /^## \[/{f=0} f' CHANGELOG.md > "$notes"
# shellcheck disable=SC2016 # the backticks are Markdown, not command substitution
printf '\n---\n**[Open the app](https://djayuffe.github.io/unit-distance-field-explorer/)**, or download `index.html` below and open it from disk: one file, no server, no dependencies. Full history in [CHANGELOG.md](https://github.com/%s/blob/%s/CHANGELOG.md).\n' "$REPO" "$T" >> "$notes"
if gh release view "$T" -R "$REPO" >/dev/null 2>&1; then
  gh release upload "$T" index.html -R "$REPO" --clobber
  gh release edit "$T" -R "$REPO" --title "$T" --notes-file "$notes"
else
  gh release create "$T" index.html -R "$REPO" --title "$T" --notes-file "$notes" --verify-tag --latest
fi
rm -f "$notes"
latest=$(gh api "repos/$REPO/releases/latest" --jq .tag_name)
gh release view "$T" -R "$REPO" --json tagName,url,assets \
  --jq '"\(.tagName) · assets: \([.assets[] | "\(.name) (\(.size) bytes)"] | join(", ")) · \(.url)"'
echo "latest release: $latest"
