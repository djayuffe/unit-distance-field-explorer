# Changelog

All notable changes to Unit Distance Field Explorer. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The version is kept in [`VERSION`](VERSION). `build.py` stamps it into `index.html`: the `<meta name="version">` tag, `APP_VERSION`, the help dialog and the Code map view.

## [Unreleased]

## [1.3.0] — 2026-12-22

The rest of the NTEB network mapper's Sigma.js usage, brought into the Graph view.

### Added
- **Right-click menus** in every renderer:
  - on a vertex: pin; zoom to the vertex or its neighbourhood; select or isolate the 1- or 2-hop neighbourhood; shortest path from here or to here; fix or release its position; hide the vertex, its community or its group; select its community or group; copy its label or JSON;
  - on an edge (Sigma): zoom to it, select both ends, pin either end, copy JSON;
  - on the background: fit, zoom to the selection, start or keep live ForceAtlas2, untangle, release fixed positions, toggle group outlines, clear, Back, copy the view link.
  - Arrow keys move through the menu and Esc closes it. The tooltip is hidden while it is open.
- **Isolate and hide** open the result as a new graph, so ◀ Back undoes them. The colouring, fields and vertex attributes carry over.
- **Zoom to a set**: *Zoom to* in the selection bar, the neighbourhood and edge menu items, and the background menu. Sigma animates its camera; the other renderers set the view.
- **Fixed positions**: live ForceAtlas2 leaves fixed vertices where they are (each is flagged for the solver and pinned on every update). Dragging a vertex in Sigma while ForceAtlas2 runs holds it under the pointer, then lets it go unless it is fixed. Fixed vertices get an amber marker in every renderer and an amber border in Sigma.
- **Untangle overlaps**: graphology noverlap on the current layout, sized by the vertices as drawn (Sigma's zoom included), up to 20,000 vertices. The result becomes the layout.
- **Group outlines** (View ▾ → Group outlines; every renderer): padded convex hulls of the categorical colour groups (communities, a categorical field, colour classes, components) drawn under the graph with their names, up to 24 groups.
- **Group circles** layout (Graph layouts): each current colour group on its own disc, discs packed on a sunflower spiral by size.
- Sigma options in View ▾:
  - **Sigma vertices**: flat or bordered (`@sigma/node-border` 3.0.0). The border is white for selected vertices, amber for fixed ones and pale cyan for the pinned one.
  - **Sigma edges**: straight, curved, arrows or curved arrows. Arrows point from source to target as imported.
  - **Sigma edge labels**: off, weight, or length in the layout, up to 5,000 edges.
- Sigma's camera zoom is limited to 0.01 to 20.
- FX particles now run in the Sigma renderer.

### Changed
- The layout note in the Graph toolbar is cut short with an ellipsis instead of wrapping, so the stage no longer jumps when a search reports its matches. Hover it to read the whole note.
- Right-button presses no longer start a vertex drag in Sigma.

### Tests
- `test/sigma.py` has 41 checks. The new ones cover borders, arrows and curved arrows, edge labels, camera limits, the three menus, selecting through a menu, zooming to a selection, isolating and hiding with Back, a fixed vertex under live ForceAtlas2 (then released), untangle, outlines drawn under Sigma, group circles and FX.

## [1.2.0] — 2026-12-21

Sigma.js and graphology, integrated the way the NTEB network mapper uses them.

### Added
- **Sigma.js renderer** (View ▾ → Renderer → *Sigma.js*), using sigma 3.0.3 on a graphology graph:
  - hovering highlights the vertex's neighbourhood and hides the other edges;
  - vertices can be dragged, and the layout keeps the new position;
  - edges have tooltips (endpoints, degrees, weight, length in the layout, exact unit edges marked), up to 50,000 edges;
  - edges can be straight or curved (`@sigma/edge-curve`), set in View ▾;
  - labels are placed by sigma's density grid;
  - edges are hidden while moving above 30,000 edges.
  - The overlay (glyphs, selection rings, the shortest path's end rings, the pinned ring, tooltips) is mapped through sigma's camera. Colours, sizes, focus, selection fading, embedding channels and communities carry over.
  - The zoom buttons, the arrow keys, Fit and *Centre* drive sigma's camera.
- **ForceAtlas2 ▶** (any renderer) runs graphology ForceAtlas2 live in a web worker, with settings inferred from the graph and Barnes–Hut on large graphs. Pressing it again keeps the result as the *ForceAtlas2* layout.
- **ForceAtlas2 layout** (worker; also in the Layouts view and gallery): seeded, 80 to 600 iterations depending on size, then a noverlap pass up to 8,000 vertices.
- **Communities** (*Colour: communities (Louvain)*): graphology Louvain in a worker, renumbered by size, with the modularity Q in the legend. The 8 largest communities get the categorical palette and the rest fold into one colour. `community` (C1, C2, …) becomes a vertex field for queries, glyphs, CSV and the Data fields view.
- **Betweenness centrality** (*Size: betweenness centrality*): normalised, in a worker, up to 8,000 vertices. It is also a vertex field.
- **Shortest path** (every renderer): pin a vertex, press `p` or *Shortest path from here*, then click the target. The breadth-first path is drawn, and in Sigma its edges are lit. Esc clears it.
- `src/graphops.js`: ForceAtlas2, noverlap, Louvain and betweenness on graphology, in the page and in workers.
- `vendor/` rebuilds the minified bundles from npm with pinned versions (`npm install && npm run build`). `THIRD_PARTY_NOTICES.md` holds the MIT licences of sigma, @sigma/edge-curve, graphology and the graphology libraries.
- Tests: `test/graphops.mjs` (Louvain finds the exact optimum on two joined cliques, ForceAtlas2 separates them deterministically, betweenness on a path) and `test/sigma.py` (20 checks, including 30,000 vertices). Both run in CI.

### Changed
- The worker library blob now prepends the graphology bundle, so every worker can run graphology.
- `index.html` grows to about 980 KB with the two bundles (about 250 KB minified).

## [1.1.1] — 2026-12-14

### Changed
- **Glyph axes for uniform graphs.** When no vertex field varies (vertex-transitive graphs such as Petersen, Kneser, Paley or Clebsch), auto glyphs fall back on `embedding 1`, `embedding 2` and `embedding outlier`, computing the dimensions if needed.
- The embedding fields can be chosen as glyph axes by hand; auto mode still leaves them out when real fields exist.
- The glyph key can be collapsed to its title bar (−/+) without turning glyphs off.
- Signature graphics carry an accessible name listing their fields.

### Verified
- A sweep of all 51 datasets and 16 example files ran PCA and UMAP dimensions, every embedding colour mode, size by outlier score, star and rose glyphs and selection signatures, with no errors.

## [1.1.0] — 2026-12-13

### Added
- **Dimensions → channels** (Graph view, *Dimensions ▾*). Reduce the vertices' features to two components, which then drive colour, size, glyphs and queries.
  - Methods: PCA, UMAP, t-SNE, Laplacian eigenmaps, diffusion map, kernel PCA, classical or landmark MDS, Isomap.
  - Feature sources: auto, imported fields + structure, imported fields, structure, Galois conjugates, field coefficients, coordinates or an adjacency sketch.
  - New colour modes:
    - *embedding 1 × 2*, a bivariate map: component 1 runs from slate to blue, component 2 from slate to orange, and high on both is light gold. It uses percentile ranks, quantised to 16 × 16 colours;
    - *embedding 1* and *embedding 2* (one-hue ramps);
    - *embedding outlier score*: the distance to the 10th nearest neighbour in the embedding over its median, so 1 is typical density. It comes from a grid search that matches brute force.
  - New vertex size options: either component, the outlier score, or the distance from the centre.
  - Interpretation: the status line names the fields each component follows, by |Spearman ρ| for numbers or by correlation ratio η for categories. η is adjusted for the number of categories, so many small groups don't look related by chance.
  - `embedding 1`, `embedding 2` and `embedding outlier` become vertex fields: they work in queries, Copy CSV, the field-dimensions layout and the Data fields view.
- **Glyph signatures**. Each vertex can show a glyph over chosen fields:
  - a *star* (one polygon through every axis) or a *rose* (one wedge per field);
  - numbers run from their 2nd to 98th percentile, on a log scale when they span three decades;
  - categories are placed by the mean of embedding 1 when it exists, otherwise by frequency;
  - auto mode picks up to 8 informative fields and leaves out identifiers and near-copies;
  - glyphs are sized to the space in view, with up to 2,500 drawn;
  - a glyph key shows the median signature;
  - the tooltip lists the values with percentiles;
  - the pinned vertex's panel draws its signature over the median;
  - the Analysis selection card draws the selection's median signature over everyone's;
  - PNG and SVG exports include the glyphs.
- **Map every channel**: computes the dimensions, then colours by embedding 1 × 2, sizes by the outlier score and draws glyphs.
- **Field signatures** (Data fields view):
  - one rose per field, with a wedge for every other field in matrix order, sized by the current lens; the strongest partner is outlined;
  - clicking a rose opens that field and its strongest partner as the pair;
  - *Glyph the graph by the most related fields* uses the most connected fields as glyph axes, skipping near-copies.
- **Vertex fields from edge-list rows** (Import: *Vertex fields: from incident rows*). Without a node table, every vertex takes the fields of its rows: those where it is the source, or, if it never is, those where it is the target.
  - Numbers are averaged and other values take their most common value.
  - Identifier-like columns are left out.
  - Network semantics (`net.role`, `net.vendor`, `net.alarm`) now work for plain link lists.
- **Imported fields + structure** as an embedding input (`mixed`): both blocks are z-scored and weighted to equal total variance. It is available in the Layouts view too.
- View links and saved settings keep the dimension method and features, the glyph mode and the glyph fields.
- `test/channels.py` (26 checks at release, run in CI) and roll-up and `mixed` feature checks in `test/fields.mjs`.

### Fixed
- `scripts/release.sh` no longer asks gh for `isLatest`, a field that older gh versions lack and that made the final summary fail after a successful release. It reads the latest release from the REST API instead.
- `scripts/publish.sh` waited only 3 minutes and polled the legacy Pages build status, which a first deployment can outlast. It now waits up to 10 minutes for the site itself to answer 200, and reads the licence from the REST API (the GraphQL field reported none for a while after the push).

## [1.0.1] — 2026-12-13

Public release: licence, citation, CI and hosting.

### Added
- **MIT licence** (`LICENSE`), covering the whole repository, including `original/` and the built `index.html`.
- **Citation metadata** (`CITATION.cff`, valid against CFF 1.2.0), so GitHub shows **Cite this repository**.
- **CI** (`.github/workflows/test.yml`), on every push to `main` and on every pull request:
  - checks that `index.html` is the build of `src/`;
  - runs the engine tests and the python-sat and RUP cross-checks;
  - runs the Playwright end-to-end tests.
- **GitHub Pages hosting** from the repository root (`.nojekyll`), at https://djayuffe.github.io/unit-distance-field-explorer/.
- **`scripts/publish.sh`** makes the repository public, enables Pages and sets the homepage; it can be run again safely.
- The help dialog and the Code map view link to the repository and name the licence. Links have a visible focus outline.

### Changed
- `scripts/release.sh` also requires `CITATION.cff` to carry the version being released.
- The README has a live-app link, release, CI and licence badges, and Citing and Licence sections. The credit for `original/` names it as the author's own earlier explorer.
- `.gitattributes` marks `index.html` and `test/fixtures/` as generated, so they collapse in diffs and stay out of language statistics.

## [1.0.0] — 2026-12-13

First tagged release.

### Added
- **Query selection.** The Find box (`/`) accepts field queries and turns the matches into the selection, for example `degree >= 6 and site = osl`, `label ~ ^cr`, `net.alarm in warning,critical`, `core number = 3 or degree > 10`.
  - Queries see label, index, degree, core number, local clustering, component, colour class, coordinates and every imported attribute.
  - Operators: `= == != <> < <= > >= ~ !~ contains in exists empty`, joined with `and` / `or`.
  - Enter steps through the matches.
  - Errors name the problem (unknown field, missing value), and the tooltip lists the fields and operators.
- **Copy CSV** in the selection bar copies index, label, x, y, degree and every field of the selected vertices.
- **Labels without overlaps.** Labels are placed greedily on an 8 px occupancy grid, trying four positions per label.
  - Order: pinned, hovered and selected vertices first (highlighted), then by degree.
  - In auto mode, a crowded view labels only the hubs.
- **Selection card in Analysis**: size, edges inside, density, mean degree inside against overall, boundary edges, conductance, components inside and colour classes used.
- **Selection in the degree histogram.** With a selection, the histogram shows the selection's degree shares next to the whole graph's on one share axis.
- **Neighbour walking.** `[` and `]` step round the pinned vertex's neighbours; Enter moves the walk there.
- **Version stamp.** A `VERSION` file is injected by `build.py` and shown in the help dialog and the Code map view.
- **Documentation**: `ARCHITECTURE.md`, `CHANGELOG.md`, an expanded `README.md`, and screenshots in `docs/screenshots/`.
- **Release tooling.** `scripts/release.sh` tags the version from `VERSION`, pushes, and creates or updates the GitHub release with `index.html` and the changelog section as notes. `scripts/github-meta.sh` sets the repository description and topics.

### Changed
- **Datasets table**:
  - vertex counts and known χ come from the dataset descriptions until a benchmark measures them (shown muted);
  - the group column appears only when the table is sorted;
  - a third click on a column header restores the grouped order.
- `build.py` validates the version string and reports the version and page size.

## [0.6.0] — 2026-12-12

### Added
- **Selection.** Shift-drag or Select mode draws a box; Shift- or Ctrl-click toggles a vertex. The selection bar offers:
  - `+ neighbours`, Invert, Isolate (the induced subgraph, with Back to return), Mark and Copy labels;
  - fading of everything outside the selection.
- **Focus**: fade everything beyond 1, 2 or 3 hops of the pinned vertex.
- **Vertex size by field**: degree, core number, clustering, layout distortion or any numeric imported field. Uses a robust 2–98 % range and a square-root scale, in both the 2D and WebGL renderers (a per-vertex size attribute).
- **Minimap** with the visible region, shown when zoomed or panned; click or drag it to move.
- **View links** (`#Graph?preset=…&layout=…&colour=…&edges=…&size=…&pin=…`) that reopen a dataset with its view. Display and layout settings are kept per browser (`localStorage` key `udfe.settings.v1`).
- The spectrum and Hoffman bound are computed automatically for graphs up to 3,000 vertices.
- Global error and unhandled-rejection notices, deduplicated.

## [0.5.0] — 2026-12-11

Field logic integrated from Dabaru v41, then reworked.

### Added
- **Multi-field chains in the importer.** Several source or target fields turn each row into a path src₁ → src₂ → … → dst₁ → …, or one edge in single-hop mode.
  - Vertex ids can be the value, `field=value` or `role:field=value`, with a maximum chain length of 2–32.
- **Network semantics.** Role, vendor, severity and status fields add `net.role`, `net.vendor` and `net.alarm` attributes. Chained graphs skip this.
- **Suggested use per field** (identifier, category for colour, measure for size or axis, flag) and **mapping suggestions** (axes, colour, size).
- **Data fields view** (`src/fieldml.js`, `src/datafields.js`), in a persistent worker with request ids:
  - every field is profiled and encoded (quantile bins up to 16; the top 1,022 categories plus "(other)");
  - every pair is scored by normalised mutual information adjusted for chance against two shuffled baselines, weighted by √(coverage product);
  - uncertainty coefficients in both directions, Spearman ρ and split-half stability;
  - a relationship matrix in spectral order, a sortable pair table, insights and a parallel-coordinates bundle;
  - pair detail (scatter, quartile groups or crosstab, PMI over- and under-represented value pairs);
  - contradictions (mode per category, robust z per category, mode per quintile, Theil–Sen residuals), copied as CSV or marked in the graph;
  - Automagic: analyse, lay out by the suggestion, colour and mark contradictions.
- **Field dimensions layout**: X and Y from any vertex field or invariant (numbers scaled, log when they span decades; categories as frequency-ordered bands).
- **Attributes** as an embedding input (numbers z-scored, the top 6 categories one-hot).
- "Network inventory links" sample in the Import view.

### Fixed (relative to Dabaru v41)
- Pairs of high-cardinality fields no longer get spurious high scores. The old raw NMI is now adjusted for chance, and the category cap rose from 255 to 1,022, so `host → site` is no longer inflated by "(other)".
- Contradictions no longer flag every row when the median absolute deviation is 0: the scale falls back to the mean absolute deviation, and the median is a true median.
- Three bugs in the original:
  - the corrupted `computeVixMatrix` fallback;
  - the swapped arguments in the second `computeVixStabilityMatrix` call;
  - the scale-biased raw-variance field suggestion.

## [0.4.0] — 2026-12-11

### Added
- **Barnes–Hut t-SNE** (quadtree, θ = 0.5) above 1,500 vertices, up to 20,000 vertices.
- UMAP stochastic gradient descent on typed arrays.
- **Procrustes alignment.** Every layout is aligned to a reference by orthogonal Procrustes (rotation or reflection), so switching layouts morphs instead of spinning. The disparity is reported.
- **Per-vertex distortion** within two hops, from `Embed.quality`. It is shown as a Graph view colour mode and in the Layouts preview.
- **Compare mode** in the Layouts view: two layouts side by side, with linked hover and both Shepard medians.

### Fixed
- t-SNE could underflow during early exaggeration; it now rescales.

## [0.3.0] — 2026-12-11

### Added
- **Embedding engine** (`src/embed.js`), deterministic and run in a worker with progress:
  - exact PCA with scree and loadings, and random projection;
  - classical and landmark MDS, SMACOF stress majorisation, Kamada–Kawai and Sammon mapping, the iterative ones with monotone line search;
  - Laplacian eigenmaps, diffusion maps and kernel PCA;
  - Isomap, LLE (shift-invert), t-SNE and UMAP;
  - Galois conjugate drawings.
- **Eigensolver that keeps multiplicities**: dense below 400 vertices; above, Lanczos with full reorthogonalisation (repeated by the Kahan–Parlett test), Chebyshev filtering and deflated restarts.
- **Layout quality metrics**: neighbour recall, Spearman ρ, normalised stress, edge-length variation and a Shepard diagram.
- **Layouts view**: method parameters, preview, Shepard/spectrum/convergence/loadings charts and a scored comparison table.

## [0.2.0] — 2026-12-11

### Added
- **SVG chart component**:
  - linear and log axes, formatted ticks and reference lines;
  - hover and keyboard tooltips, a legend, and a table view with CSV copy;
  - a colour-blind-validated categorical palette and a one-hue sequential ramp.
- **Analysis charts**: degree histogram or log–log tail, colour class sizes, spectrum (sorted or density), distance distribution, core decomposition, clustering by degree and component sizes.
- **Benchmark and progress charts**: benchmark time against size; a sortable, filterable dataset table; live SAT progress in the Proof view.
- **WebGL2 graph renderer.** Positions live in an RG32F texture and everything is drawn in two calls. Software GPUs are detected, with a cached 2D canvas fallback.
- **Graph view tools**: find a vertex, a details panel, pinch, keyboard zoom and pan, edge colouring by direction, core and clustering colouring with legends, view settings, and PNG/SVG export.
- **Interface**: toasts, a background-work indicator with Stop all, ARIA tabs with the URL hash, a help dialog and a mobile layout.

## [0.1.0] — 2026-12-08

### Added
- **Exact arithmetic** in multiquadratic fields ℚ(√g₁, …, √g₅) with BigInt coefficients. Every unit edge is verified exactly.
- **Construction language** (`point hex lattice union sum rotate turn60 mirror orbit translate within remove spin spindle core trim`).
- **51 datasets**: Moser spindle, Golomb, the de Grey family rebuilt from the paper, and 33 abstract benchmarks.
- **CDCL SAT solver**: exact χ, k-colourability with CNF and DRAT export, vertex-critical subgraphs and forced colour equality.
- **In-browser proof that χ(plane) ≥ 5** (de Grey's graph G: 1,581 vertices, 7,877 edges).
- **Bounds**: clique number, Hoffman bound, certified Lovász ϑ, fractional χ by column generation, degeneracy + 1.
- **Generic importer** for CSV/TSV, JSON, NDJSON, GeoJSON, GraphML, GEXF, GML, Pajek, Matrix Market and DIMACS:
  - field profiling, role guessing and row filters;
  - size reductions, up to 60,000 vertices and 600,000 edges.

[Unreleased]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v1.3.0...HEAD
[1.3.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v0.6.0...v1.0.0
[0.6.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/djayuffe/unit-distance-field-explorer/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/djayuffe/unit-distance-field-explorer/releases/tag/v0.1.0
