# Unit Distance Field Explorer

A single-file web app (`index.html`) for unit-distance graphs over radical number fields ℚ(√g₁, …, √g₅), the setting of the Hadwiger–Nelson problem (the chromatic number of the plane). It is also a general graph workbench with a generic importer.

Open `index.html` in a browser. Nothing else is needed: no server, no network, no dependencies.

## Features

- **Exact arithmetic.** Multiquadratic fields with up to 5 square-root generators, BigInt coefficients, square roots found by descending the tower. Every unit edge is verified exactly: ‖u − v‖² = 1.
- **Construction language.** `field 3 11`, then lines `name = expr` using `point hex lattice union sum rotate turn60 mirror orbit translate within remove spin spindle core trim`.
- **Datasets.** 51 graphs: Moser spindle, Golomb, the de Grey family (J, K, L, S, Sa, Y, G, W, M) rebuilt from the paper, plus abstract benchmarks (Petersen, Mycielski M4–M7, Kneser, Queen, Paley, Hoffman–Singleton and others). The Datasets tab has a "Benchmark all" button.
- **SAT engine** (own CDCL solver: watched literals, 1-UIP with recursive minimisation, VSIDS, adaptive restarts, LBD clause deletion, assumptions). It finds exact χ, answers k-colourability with CNF and DRAT proof export, finds vertex-critical subgraphs, and tests whether two vertices are forced to share a colour.
- **Proof tab.** Proves χ(plane) ≥ 5 in the browser (about 2 minutes): it rebuilds de Grey's 1581-vertex graph and runs a SAT lemma on its 791-vertex half Y.
- **Bounds.** Clique number, Hoffman bound (dense spectrum up to 1600 vertices, Lanczos above), certified Lovász ϑ(Ḡ), fractional χ by column generation, degeneracy + 1.
- **Generic import.** CSV, TSV, semicolon and whitespace files, JSON, NDJSON, GeoJSON, GraphML, GEXF, GML, Pajek, Matrix Market and DIMACS:
  - format, delimiter, header row and decimal comma are detected, and each can be overridden;
  - every table of records is found, including nested JSON and XML, and nested fields are flattened (`data.source`, `pos[0]`, `viz:position.@x`);
  - each field is profiled (type, fill rate, distinct count, range, samples) and given a guessed role: vertex id, source, target, x, y, label, group, weight or neighbour list. Roles can be edited;
  - the importer builds an edge list (with an optional vertex table), adjacency lists, an adjacency matrix, or a unit-distance graph from points. Exact coordinates such as `(√33−3)/6` are read exactly and the number field is inferred;
  - row filters such as `bandwidth_gbps >= 100 and medium != copper`;
  - multi-field chains (from Dabaru): give several fields the source or target role and each row becomes a path src₁ → src₂ → … → dst₁ → … (or one edge, single-hop), with vertex ids as value, field=value or role:field=value and a maximum chain length;
  - network semantics (from Dabaru): role, vendor, severity and status fields add `net.role` (core, distribution, access, customer, security, server), `net.vendor` and `net.alarm` (syslog severity ≤ 2 critical, ≤ 4 warning, or from the status text);
  - a suggested use for every field (identifier, category for colour, measure for size or axis, flag);
  - inputs that are too large are reduced by k-core, largest component or a breadth-first sample, up to 60,000 vertices and 600,000 edges.
- **Graph view.** WebGL2 renderer above 2,000 vertices: positions sit in a float texture, so all edges are drawn in one call and only redrawn when something changes. The page falls back to a cached 2D canvas when WebGL2 is missing or runs in software. Pan, zoom (wheel, pinch, buttons, keys), find a vertex, and a details panel for the pinned vertex with clickable neighbours. Colour by DSATUR or solver colouring, degree, core number, local clustering, component, distance or any imported field, with a legend. Edges can be coloured by direction. View settings cover vertex size, edge opacity, labels and renderer. Export to PNG or SVG. 26 layouts, plus one exact drawing per Galois conjugate of the field.
- **Graph view interaction** (`src/graphux.js`):
  - selection: Shift-drag or Select mode draws a box, Shift- or Ctrl-click toggles a vertex; the selection bar adds neighbours, inverts, isolates the induced subgraph (Back returns), marks, or copies labels; unselected vertices and edges fade;
  - queries: the Find box (`/`) also selects by field: `degree >= 6 and site = osl`, `label ~ ^cr`, `net.alarm in warning,critical`, `core number = 3 or degree > 10`. Fields are label, index, degree, core number, local clustering, component, colour class, coordinates and every imported attribute; Enter steps through the matches. Copy CSV in the selection bar copies index, label, x, y, degree and every field of the selected vertices
  - `[` / `]` step round the pinned vertex's neighbours, Enter moves there
  - labels are placed without overlaps: pinned, hovered and selected vertices first, then by degree; in auto mode a crowded view labels only the hubs
  - Analysis shows a Selection card (edges inside, density, mean degree inside against overall, boundary edges, conductance, components, colour classes) and the degree histogram compares the selection's shares with the whole graph
  - focus: fade everything beyond 1, 2 or 3 hops of the pinned vertex;
  - vertex size by degree, core number, clustering, layout distortion or any numeric field (robust range, square-root scale), in both the 2D and WebGL renderers;
  - minimap with the visible region when zoomed or panned; click or drag it to move;
  - view links that reopen a dataset with its layout, colouring, edges, size and pinned vertex; display and layout settings are kept per browser;
  - the spectrum (and the Hoffman bound) is computed automatically for graphs up to 3,000 vertices; unexpected errors show as a notice.
- **Layouts and dimensionality reduction** (`src/embed.js`, Layouts tab). Every method is deterministic (seeded) and runs in a worker with progress:
  - linear: exact PCA (eigendecomposition of the feature covariance, with scree and loadings) and seeded random projection;
  - distance: classical MDS, landmark MDS (de Silva–Tenenbaum, farthest-point landmarks), SMACOF stress majorisation, Kamada–Kawai with damped Newton steps, Sammon mapping. The iterative ones never increase their objective;
  - spectral: Laplacian eigenmaps, diffusion maps and kernel PCA. Small problems are decomposed exactly, large ones with Lanczos plus Chebyshev filtering and deflated restarts, so symmetric graphs (Petersen, grids, rotational constructions) keep both axes;
  - manifold learning: Isomap (kNN geodesics), LLE (shift-invert), t-SNE (perplexity calibration, early exaggeration, gains; exact below 1,500 vertices, Barnes–Hut quadtree up to 20,000) and UMAP (fuzzy kNN graph, a and b fitted to min_dist, negative sampling);
  - input features: the Galois conjugates of the exact coordinates (Minkowski embedding), field coefficients, plain coordinates, hop distances to landmarks, a random sketch of the adjacency, or the vertices' imported fields (numbers z-scored, categories one-hot);
  - field dimensions (from Dabaru): X and Y from any vertex field or invariant, numbers scaled (log when they span decades), categories as frequency-ordered bands;
  - Galois conjugates: applying √g ↦ −√g gives another exact unit-distance drawing of the same graph, since |σ(u) − σ(v)|² = σ(1) = 1;
  - quality against the graph for every layout: neighbour recall, Spearman ρ between hop and layout distance, normalised stress, edge-length variation, per-vertex distortion within two hops, a Shepard diagram, and a sortable comparison table;
  - every layout is aligned to one reference by orthogonal Procrustes (rotation or reflection), so switching layouts morphs instead of spinning; the disparity to the reference is reported;
  - compare mode: two layouts side by side with linked hover (the vertex and its neighbours light up in both), Shepard medians of both, and colouring by distortion, also available in the Graph view;
  - sizes: spectral, landmark MDS, PCA and UMAP handle 60,000 vertices; exact pairwise methods have stated limits.
- **Data fields** (`src/fieldml.js`, Data fields tab; adapted from Dabaru's VIX engine). Studies the records of an imported table or the vertices of the graph (imported fields plus degree, core number, clustering, component and colour):
  - every field is profiled (numeric, time, category, identifier; coverage, distinct values, entropy) and encoded (quantile bins, or the 1,022 most common categories);
  - every pair is scored by normalised mutual information adjusted for chance against shuffled rows, so sparse high-cardinality fields do not look related; weighted by coverage;
  - uncertainty coefficients show functional dependencies (hostname → site), Spearman ρ numeric trends, and split-half stability shows which scores hold;
  - a relationship matrix in spectral order, a sortable pair table, plain-language insights and a parallel-coordinates bundle;
  - for a pair: a scatter, box summary or crosstab, the value combinations seen more or less often than chance (PMI), and contradictions: rows that break the pattern (mode per category, robust z per category, mode per quintile, or residual from a Theil–Sen line), which can be copied as CSV or marked in the graph;
  - suggested mapping (axes, colour, size) and Automagic: analyse, lay out and colour by the suggestion, mark contradictions.
- **Charts** (SVG, own component): degree distribution (histogram or log–log tail), colour class sizes, adjacency spectrum (sorted or density), distance distribution, core decomposition, clustering by degree, component sizes, benchmark time against size, and live SAT progress during the proof. Axes use linear or log scales with formatted ticks and reference lines. Hover a chart, or move through it with the keyboard, for exact values. Each chart has a table view with CSV copy. The categorical palette is checked for colour-blind separation on the dark surface.
- **Interface.** Tabs with keyboard and URL support, toasts for results and errors, an indicator for background work with Stop all, sortable and filterable tables, a help dialog (`?`), and a mobile layout.

## Build

`index.html` is generated. Edit `src/`, then run:

```
python3 build.py
```

`build.py` inlines `src/*.js` and the parts of the original app in `original/` (layout algorithms, shaders, projections) into one page. The engine scripts run both in the page and in Web Workers created from a Blob of the `<script id="lib">` block.

## Tests

```
node test/ingest.mjs                    # all 15 example formats, expected vertex/edge counts (also writes test/fixtures/)
node test/datasets.mjs                  # every dataset, de Grey counts, χ with the page's SAT solver
python3 test/chi_check.py               # cross-checks each exact χ with python-sat (pip install python-sat)
node test/bounds.mjs                    # ϑ and χf on known graphs, writes CNF + DRAT proofs
node test/fields.mjs                    # field relationships: dependencies, chance correction, contradictions; multi-field chains
node test/embed.mjs                     # PCA exactness, eigenvalue multiplicities, grid layouts, monotone optimisers, conjugate drawings
python3 test/drat_check.py              # independent RUP check of those proofs
python3 test/generate_big.py            # large inputs for scaling (written to test/out/)
python3 test/browser.py test/out/big_ba.txt test/out/big_lattice.csv   # end-to-end in headless Chromium (playwright)
python3 test/proof.py                   # runs the Proof tab, about 2 minutes
```

## Layout

```
index.html        built app (open this)
build.py          build script
src/              engine and UI: core (field arithmetic), engine (graphs, colouring, invariants), construct,
                  sat, bounds, datasets, ingest, samples, embed (dimensionality reduction), workers,
                  fieldml (field relationships), charts, glgraph, app, layouts (Layouts view), datafields (Data fields view),
                  codemap, page.html (template)
original/         the original Q(√2,√3,√5,√11) explorer this grew out of; layout and shader code is reused
test/             tests and fixtures
```

## Notes

- One point of de Grey's set S, (1/2, √11/6), was recovered by search because the available paper text was garbled. With it, Sa, Y and G have exactly the published vertex and edge counts (397/1974, 791/3938, 1581/7877).
- The unit length for float point data defaults to 1. "auto" estimates it and lists the other candidate lengths; on some constructions (de Grey G) it picks the wrong one.
- References: A. D. N. J. de Grey, *The chromatic number of the plane is at least 5*, arXiv:1804.02385.
