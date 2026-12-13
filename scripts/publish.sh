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

# The first deployment can take several minutes: wait up to 10 for the site to answer 200.
printf 'pages: waiting for %s ' "$URL"
code=000
for _ in $(seq 1 60); do
  s=$(gh api "repos/$REPO/pages/builds/latest" --jq .status 2>/dev/null || echo queued)
  if [[ $s == errored ]]; then echo; gh api "repos/$REPO/pages/builds/latest" --jq '"build errored: \(.error.message)"'; exit 1; fi
  code=$(curl -s -o /dev/null -w '%{http_code}' "$URL" || echo 000)
  [[ $code == 200 ]] && break
  printf '.'; sleep 10
done
echo " → $code"
[[ $code == 200 ]] || echo "not live yet: the deployment is still running; open $URL in a few minutes" >&2
gh api "repos/$REPO" --jq '"\(.visibility) · \(.homepage) · licence \(.license.spdx_id // "not detected yet")"'
