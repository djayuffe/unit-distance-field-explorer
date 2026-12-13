#!/usr/bin/env bash
# Make the repository public and serve the app on GitHub Pages from main (index.html at the root).
# Safe to run again: each step checks the current state first.
# Needs the GitHub CLI (brew install gh; gh auth login).
set -euo pipefail
REPO=djayuffe/unit-distance-field-explorer
URL=https://djayuffe.github.io/unit-distance-field-explorer/
command -v gh >/dev/null || { echo "gh not found: brew install gh && gh auth login" >&2; exit 1; }

if [[ $(gh repo view "$REPO" --json visibility --jq .visibility) != PUBLIC ]]; then
  gh repo edit "$REPO" --visibility public --accept-visibility-change-consequences
  echo "visibility: public"
else echo "visibility: already public"; fi

pages=(-f build_type=legacy -f 'source[branch]=main' -f 'source[path]=/')
if gh api "repos/$REPO/pages" >/dev/null 2>&1; then
  gh api -X PUT "repos/$REPO/pages" "${pages[@]}" >/dev/null; echo "pages: updated (main, /)"
else
  gh api -X POST "repos/$REPO/pages" "${pages[@]}" >/dev/null; echo "pages: enabled (main, /)"
fi
gh repo edit "$REPO" --homepage "$URL" >/dev/null; echo "homepage: $URL"

printf 'pages build: '
for _ in $(seq 1 36); do
  s=$(gh api "repos/$REPO/pages/builds/latest" --jq .status 2>/dev/null || echo queued)
  case $s in built) echo built; break;; errored) echo errored; gh api "repos/$REPO/pages/builds/latest" --jq .error.message; exit 1;; esac
  printf '.'; sleep 5
done
code=$(curl -s -o /dev/null -w '%{http_code}' "$URL" || true)
echo "GET $URL → $code"
gh repo view "$REPO" --json visibility,homepageUrl,licenseInfo --jq '"\(.visibility) · \(.homepageUrl) · \(.licenseInfo.spdxId // "no licence detected")"'
