#!/usr/bin/env bash
# Set the GitHub description, topics and features of the repository.
# Needs the GitHub CLI (brew install gh; gh auth login).
set -euo pipefail
REPO=djayuffe/unit-distance-field-explorer
gh repo edit "$REPO" \
  --description "Unit-distance graphs over radical number fields ℚ(√g…): exact BigInt geometry, CDCL SAT colouring with DRAT, χ(plane) ≥ 5 proof in the browser, bounds, 27 scored layouts (PCA, MDS, t-SNE, UMAP…), generic CSV/JSON/graph import and field-relationship analysis. One HTML file, no dependencies." \
  --enable-wiki=false \
  --add-topic hadwiger-nelson,chromatic-number,unit-distance-graph,graph-coloring,sat-solver,cdcl,drat,algebraic-number-theory,exact-arithmetic,graph-theory \
  --add-topic graph-visualization,network-visualization,dimensionality-reduction,tsne,umap,spectral-graph-theory,mutual-information,webgl2,single-file,javascript
gh repo view "$REPO" --json description,repositoryTopics,visibility \
  --jq '"\(.visibility)\n\(.description)\n\([.repositoryTopics[].name]|join(", "))"'
