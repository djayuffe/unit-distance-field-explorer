# Unit Distance Field Explorer

[![release](https://img.shields.io/github/v/release/djayuffe/unit-distance-field-explorer?color=338ced)](https://github.com/djayuffe/unit-distance-field-explorer/releases/latest) [![test](https://github.com/djayuffe/unit-distance-field-explorer/actions/workflows/test.yml/badge.svg)](https://github.com/djayuffe/unit-distance-field-explorer/actions/workflows/test.yml) [![licence](https://img.shields.io/badge/licence-MIT-338ced)](LICENSE) ![single file](https://img.shields.io/badge/app-one%20HTML%20file-00a888) ![offline](https://img.shields.io/badge/runs-offline-00a888) ![sigma](https://img.shields.io/badge/render-sigma.js%20%2B%20WebGL2-338ced)

A single-file web app for **unit-distance graphs over radical number fields** ℚ(√g₁, …, √g₅), the setting of the Hadwiger–Nelson problem (the chromatic number of the plane). It is also a general **graph and data workbench**: an importer that takes any CSV, JSON or graph file, an exact SAT colouring engine, spectral and semidefinite bounds, 27 layouts with quality scoring, and field-relationship analysis for tabular data.

**[Open the app](https://djayuffe.github.io/unit-distance-field-explorer/)**, or download `index.html` from the [latest release](https://github.com/djayuffe/unit-distance-field-explorer/releases/latest) and open it from disk. Nothing else is needed: no server, no network. The MIT-licensed sigma.js and graphology libraries are bundled into the page.

![Graph view: de Grey's graph Sa (397 vertices, 1,974 exact unit edges) with its DSATUR colouring](docs/screenshots/graph.png)

## Contents

- [Highlights](#highlights)
- [Quick start](#quick-start)
- [Tour](#tour)
- [Features](#features)
- [Guides](#guides)
  - [Construction language](#construction-language)
  - [Importing data](#importing-data)
  - [Selecting with queries](#selecting-with-queries)
  - [Dimensions and glyphs](#dimensions-and-glyphs)
  - [Reading layout quality](#reading-layout-quality)
  - [Field relationships](#field-relationships)
  - [The χ(plane) ≥ 5 proof](#the-χplane--5-proof)
  - [Keyboard](#keyboard)
  - [View links and saved settings](#view-links-and-saved-settings)
- [Limits](#limits)
- [Build](#build)
- [Tests](#tests)
- [Project layout](#project-layout)
- [Versioning and releases](#versioning-and-releases)
- [Notes](#notes)
- [References and credits](#references-and-credits)
- [Citing](#citing)
- [Licence](#licence)

## Highlights

- **Exact geometry.** Coordinates are elements of a multiquadratic field with BigInt coefficients, and every edge is checked as ‖u − v‖² = 1 exactly. Galois conjugates give further exact unit-distance drawings of the same graph.
- **A proof in the browser.** The app rebuilds de Grey's 1,581-vertex graph and shows with its own SAT solver that the plane needs at least 5 colours, in about 2 minutes.
- **Its own CDCL solver.** Exact χ, k-colourability, vertex-critical subgraphs and forced colour equality, with CNF and DRAT proof export.
- **Bounds.** Clique number, the Hoffman bound, a certified Lovász ϑ, fractional χ and degeneracy, each labelled as a lower or upper bound.
- **Any data in.** CSV, TSV, JSON, NDJSON, GeoJSON, GraphML, GEXF, GML, Pajek, Matrix Market and DIMACS, with field profiling, role guessing, filters, multi-field chains and network semantics. Inputs scale to 60,000 vertices and 600,000 edges.
- **27 layouts, scored.** PCA, MDS, stress majorisation, Kamada–Kawai, spectral, diffusion maps, Isomap, LLE, t-SNE, UMAP and more. Each is scored against graph distances, aligned by Procrustes, and comparable side by side.
- **Field relationships.** Chance-adjusted mutual information, functional dependencies, contradictions and suggested mappings for any table.
- **Dimensions as channels, glyph signatures.** A reduction of the vertices' features drives colour (including a bivariate map), size (including an outlier score), queries and glyphs. Glyphs draw every vertex's fields as a star or rose against the median signature. Field signatures show each field's relationships at a glance.
- **Sigma.js and graphology.** A sigma renderer (hover neighbourhoods, drag, edge tooltips, curved edges and arrows, bordered vertices, edge labels), right-click menus, isolate and hide, zoom to a set, fixed positions under live ForceAtlas2, noverlap untangle, group outlines and group circles, Louvain communities, betweenness centrality and shortest paths.
- **Graph tools.** A WebGL2 renderer, query selection, focus, size by field, a minimap, collision-free labels and view links.

## Quick start

1. Open https://djayuffe.github.io/unit-distance-field-explorer/, or download `index.html` from the [latest release](https://github.com/djayuffe/unit-distance-field-explorer/releases/latest), or clone the repo and open `index.html`.
2. Open it in a current Chrome, Edge, Firefox or Safari. WebGL2 is used when available, with a 2D canvas fallback.
3. Pick a dataset in **Dataset / preset** (try *de Grey Sa*), or drop a CSV or JSON file on the page.
4. Press `?` for the keyboard and mouse reference.

To build from source, see [Build](#build). For how the app works inside, see [ARCHITECTURE.md](ARCHITECTURE.md). For what changed in each version, see [CHANGELOG.md](CHANGELOG.md).

## Tour

| | |
|---|---|
| ![Directions](docs/screenshots/directions.png) **Directions.** The distinct exact unit directions of a construction, with their exact coordinates, animated on the original app's WebGL plasma renderer. | ![Analysis](docs/screenshots/analysis.png) **Analysis.** Invariants, bounds on χ and the SAT tools. The Selection card and the degree histogram compare a queried selection (here `core number = 4`) with the whole graph. |
| ![Layouts](docs/screenshots/layouts.png) **Layouts.** Classical MDS against the Galois conjugate √3 ↦ −√3, coloured by per-vertex distortion. Hovering a vertex highlights it and its neighbours in both panes. | ![Import](docs/screenshots/import.png) **Import.** A network inventory CSV: each field is profiled, given a role (source, target, group, weight) and a suggested use. |
| ![Graph query](docs/screenshots/graph-query.png) **Graph queries.** `degree >= 5` selects the hubs of the imported network. Labels never overlap, and the selection bar can isolate, mark or copy the selection as CSV. | ![Data fields](docs/screenshots/datafields.png) **Data fields.** The relationship matrix in spectral order, insights, a suggested mapping, and the medium ↔ bandwidth pair with its contradictions. |
| ![Glyphs](docs/screenshots/glyphs.png) **Dimensions and glyphs.** *Map every channel* on the network inventory:
<br>• colour is UMAP embedding 1 × 2 of fields + structure (component 2 follows site and region);
<br>• size is the embedding outlier score;
<br>• each star is a vertex's eight fields.
<br>The pinned router's signature is drawn over the median. | ![Field signatures](docs/screenshots/field-signatures.png) **Field signatures.** One rose per field: a wedge for each other field, sized by the relationship score, with the strongest partner outlined. site ↔ region is open as the pair. |
| ![Sigma](docs/screenshots/sigma.png) **Sigma.js.** The network inventory in the Sigma renderer:
<br>• ForceAtlas2 + noverlap layout, curved edges;
<br>• Louvain communities (Q = 0.661) as colour, betweenness as size;
<br>• the shortest path between the two farthest vertices lit in amber. | ![Proof](docs/screenshots/proof.png) **Proof.** The χ(plane) ≥ 5 pipeline running, with the live SAT search chart. |
| ![Sigma tools](docs/screenshots/sigma-tools.png) **Graph tools.** Louvain communities in the *Group circles* layout with group outlines, bordered vertices and curved edges in Sigma. The right-click menu of the hub, whose position is fixed. | |

## Features

### Exact engine

- **Exact arithmetic.**
  - Multiquadratic fields with up to 5 square-root generators (degree 32), BigInt coefficients over a common denominator.
  - Square roots are found by descending the tower.
  - Every unit edge is verified exactly: ‖u − v‖² = 1.
- **Construction language.** `field 3 11`, then lines `name = expr` using `point hex lattice union sum rotate turn60 mirror orbit translate within remove spin spindle core trim` (see the [guide](#construction-language)).
- **Parameter generator.** It closes a seed set under unit-distance intersections for a list of parameters t, or peels a dense core, with vertex and round limits.
- **Datasets.** 51 graphs:
  - 18 unit-distance constructions: Moser spindle, Golomb, hexagon sums, triangular lattices, and the de Grey family J, K, L, S, Sa, Y, G, W and M rebuilt from the paper;
  - 33 abstract benchmarks: Petersen, Frucht, Möbius–Kantor, Pappus, Desargues, McGee, Tutte–Coxeter, Hoffman–Singleton, Kneser, Queen, Paley, Heawood, the dodecahedron, Mycielski M4–M7, Chvátal, Clebsch, Q7, odd wheels, cycles, complete graphs and random graphs;
  - the Datasets tab benchmarks them all.
- **SAT engine.** An own CDCL solver: watched literals, 1-UIP learning with recursive minimisation, VSIDS, phase saving, adaptive restarts, LBD clause deletion and assumptions. It:
  - finds exact χ and answers k-colourability, with CNF and DRAT proof export;
  - finds vertex-critical subgraphs;
  - tests whether two vertices are forced to share a colour.
- **Proof tab.** Proves χ(plane) ≥ 5 in the browser (about 2 minutes): it rebuilds de Grey's 1,581-vertex graph and runs a SAT lemma on its 791-vertex half Y.
- **Bounds.**
  - Clique number.
  - Hoffman bound: dense spectrum up to 1,600 vertices, Lanczos above.
  - Certified Lovász ϑ(Ḡ).
  - Fractional χ by column generation.
  - Degeneracy + 1.
- **Field lab.** An exact calculator over the current field, and its extension tower.

### Import

CSV, TSV, semicolon and whitespace files, JSON, NDJSON, GeoJSON, GraphML, GEXF, GML, Pajek, Matrix Market and DIMACS. The importer:

- detects the format, delimiter, header row and decimal comma; each can be overridden;
- finds every table of records, including nested JSON and XML, and flattens nested fields (`data.source`, `pos[0]`, `viz:position.@x`);
- profiles each field (type, fill rate, distinct count, range, samples) and guesses a role: vertex id, source, target, x, y, label, group, weight or neighbour list. Roles can be edited;
- builds an edge list (with an optional vertex table), adjacency lists, an adjacency matrix, or a unit-distance graph from points. Exact coordinates such as `(√33−3)/6` are read exactly and the number field is inferred;
- applies row filters such as `bandwidth_gbps >= 100 and medium != copper`;
- builds **multi-field chains**: give several fields the source or target role and each row becomes a path src₁ → src₂ → … → dst₁ → … (or one edge, single-hop). Vertex ids can be the value, `field=value` or `role:field=value`, with a maximum chain length;
- adds **network semantics**: role, vendor, severity and status fields become `net.role` (core, distribution, access, customer, security, server), `net.vendor` and `net.alarm` (syslog severity ≤ 2 critical, ≤ 4 warning, or from the status text);
- suggests a use for every field (identifier, category for colour, measure for size or axis, flag);
- gives the vertices of a plain edge list the fields of their rows: the rows where a vertex is the source, or, if it never is, where it is the target. Numbers are averaged, other values take their most common value, and identifier-like columns are left out. Network semantics then work on link lists too (*Vertex fields: none* turns this off);
- reduces inputs that are too large by k-core, largest component or a breadth-first sample, down to 60,000 vertices and 600,000 edges.

### Graph view

- **Sigma.js renderer** (View ▾ → Renderer):
  - sigma 3 on a graphology graph;
  - hovering highlights a vertex's neighbourhood; vertices can be dragged, and the layout keeps the move;
  - edge tooltips up to 50,000 edges; straight or curved edges;
  - sigma's label grid, and edges hidden while moving on large graphs;
  - glyphs, selection rings, tooltips and the colour, size and embedding channels all carry over.
  - Box selection stays in the built-in renderers (in Sigma, Ctrl-click or query).
  - Vertices flat or bordered (white when selected, amber when fixed); edges straight, curved, arrows or curved arrows; edge labels with the weight or the layout length (up to 5,000 edges).
- **Right-click menus** (every renderer; edges in Sigma):
  - a vertex: zoom to it or its neighbourhood, select or isolate its 1- or 2-hop neighbourhood, paths from or to it, fix its position, hide it or its group, copy it;
  - an edge: zoom, select both ends, pin an end;
  - the background: fit, zoom to the selection, ForceAtlas2, untangle, release fixed positions, outlines, Back.
  - Isolate and hide open a new graph, so ◀ Back undoes them.
- **Fixed positions**: live ForceAtlas2 leaves fixed vertices where they are; dragging in Sigma while it runs holds the vertex under the pointer.
- **Untangle overlaps** (noverlap on the current layout, as drawn) and **Group circles** (each colour group on its own disc).
- **Group outlines** (View ▾): padded hulls of the categorical colour groups, labelled, under the graph in every renderer.
- **ForceAtlas2 ▶**: graphology ForceAtlas2 live in a web worker (Barnes–Hut on large graphs), in any renderer; press again to keep it as a layout.
- **Communities and centrality**: *Colour: communities (Louvain)* with the modularity Q, *Size: betweenness centrality* (up to 8,000 vertices); both become vertex fields (`community = C1`, `betweenness > 0.1`).
- **Shortest path**: pin a vertex, press `p`, click the target; Esc clears.
- **Renderer.** WebGL2 above 2,000 vertices: positions sit in a float texture, so all edges are drawn in one call, and only redrawn when something changes. The page falls back to a cached 2D canvas when WebGL2 is missing or runs in software.
- **Navigation.** Pan, zoom (wheel, pinch, buttons, keys), find a vertex, and a details panel for the pinned vertex with clickable neighbours.
- **Colour** by:
  - DSATUR or solver colouring;
  - degree, core number, local clustering, component or layout distortion;
  - distance from the pinned vertex;
  - maximum clique, independent set, marked vertices;
  - any imported field.

  Every mode has a legend. Edges can be coloured by direction.
- **Selection.**
  - Shift-drag or Select mode draws a box; Shift- or Ctrl-click toggles a vertex.
  - The selection bar adds neighbours, inverts, isolates the induced subgraph (Back returns), marks, copies labels, or copies CSV with every field.
  - Unselected vertices and edges fade.
- **Queries.** The Find box (`/`) also selects by field, for example `degree >= 6 and site = osl` (see the [guide](#selecting-with-queries)).
- **Neighbour walking.** `[` / `]` step round the pinned vertex's neighbours; Enter moves there.
- **Labels without overlaps.** Pinned, hovered and selected vertices come first, then hubs by degree. In auto mode a crowded view labels only the hubs.
- **Focus.** Fade everything beyond 1, 2 or 3 hops of the pinned vertex.
- **Size by field**: degree, core number, clustering, layout distortion, an embedding component, the outlier score or any numeric field (robust range, square-root scale), in both renderers.
- **Dimensions ▾**:
  - reduces the vertices' features to two components (PCA, UMAP, t-SNE, spectral, diffusion, kernel PCA, MDS, Isomap), which drive:
    - colour: *embedding 1 × 2* (bivariate), *embedding 1*, *embedding 2* or the *outlier score*;
    - size;
    - the order of categories on glyph axes;
    - queries.
  - It names the fields each component follows.
  - **Map every channel** sets colour, size and glyphs in one go.
- **Glyph signatures**:
  - a star or rose per vertex over up to 12 chosen fields, or 8 picked automatically;
  - sized to the space in view, up to 2,500 at once;
  - a key with the median signature;
  - tooltips with values and percentiles;
  - the pinned vertex's signature against the median.
- **Minimap** with the visible region, shown when zoomed or panned. Click or drag it to move.
- **View links and export.** View links reopen a dataset with its layout, colouring, edges, size and pinned vertex. Export goes to PNG or SVG.
- **Layouts.** 27 layouts, plus one exact drawing per Galois conjugate of the field.

### Analysis

- **Invariants**: vertices, edges, degrees, density, components, degeneracy, triangles, bipartiteness, girth, odd girth, diameter, clustering, ω, α and DSATUR colours.
- **Bounds table** with lower and upper bounds on χ, and the spectrum computed automatically up to 3,000 vertices.
- **Selection card**: edges inside, density, mean degree inside against overall, boundary edges, conductance, components and colour classes. The selection's median signature is drawn against all vertices. With a selection, the degree histogram shows the selection's degree shares beside the whole graph's.
- **Charts**: degree distribution (histogram or log–log tail), colour class sizes, adjacency spectrum (sorted or density), distance distribution, core decomposition, clustering by degree, component sizes, and benchmark time against size.

### Layouts and dimensionality reduction (`src/embed.js`, Layouts tab)

Every method is deterministic (seeded) and runs in a worker with progress.

- **Linear**: exact PCA (eigendecomposition of the feature covariance, with scree and loadings) and seeded random projection.
- **Distance**:
  - classical MDS;
  - landmark MDS (de Silva–Tenenbaum, farthest-point landmarks);
  - SMACOF stress majorisation;
  - Kamada–Kawai with damped Newton steps;
  - Sammon mapping.

  The iterative ones never increase their objective.
- **Spectral**: Laplacian eigenmaps, diffusion maps and kernel PCA. Small problems are decomposed exactly; large ones use Lanczos with Chebyshev filtering and deflated restarts, so symmetric graphs (Petersen, grids, rotational constructions) keep both axes.
- **Manifold learning**:
  - Isomap (kNN geodesics);
  - LLE (shift-invert);
  - t-SNE (perplexity calibration, early exaggeration, gains), exact below 1,500 vertices and Barnes–Hut up to 20,000;
  - UMAP (fuzzy kNN graph, a and b fitted to min_dist, negative sampling).
- **Graph layouts**: live force, Fruchterman–Reingold, ForceAtlas2 (graphology, then noverlap), circle, gadget, radial BFS, degree shells, BFS tree, Poincaré tree, grid, sunflower and Hilbert curve.
- **Input features**:
  - the Galois conjugates of the exact coordinates (Minkowski embedding);
  - field coefficients or plain coordinates;
  - hop distances to landmarks;
  - a random sketch of the adjacency;
  - the vertices' imported fields (numbers z-scored, categories one-hot);
  - imported fields and structure together, each block weighted to equal total variance.
- **Field dimensions**: X and Y from any vertex field or invariant. Numbers are scaled (log when they span decades); categories become frequency-ordered bands.
- **Galois conjugates.** Applying √g ↦ −√g gives another exact unit-distance drawing of the same graph, since |σ(u) − σ(v)|² = σ(1) = 1.
- **Quality** for every layout: neighbour recall, Spearman ρ, normalised stress, edge-length variation, per-vertex distortion, a Shepard diagram, and a sortable comparison table.
- **Alignment.** Every layout is aligned to one reference by orthogonal Procrustes (rotation or reflection), so switching layouts morphs instead of spinning.
- **Compare mode**: two layouts side by side with linked hover, both Shepard medians, and colouring by distortion.
- **Size.** Spectral, landmark MDS, PCA and UMAP handle 60,000 vertices; the exact pairwise methods have stated limits.

### Data fields (`src/fieldml.js`, Data fields tab)

Adapted from Dabaru's VIX engine, made exact and corrected for bias. It studies the records of an imported table, or the vertices of the graph (imported fields plus degree, core number, clustering, component and colour).

- **Profiling.** Every field is profiled (numeric, time, category, identifier; coverage, distinct values, entropy) and encoded (quantile bins, or the 1,022 most common categories).
- **Scoring.** Every pair is scored by normalised mutual information adjusted for chance against shuffled rows, so sparse high-cardinality fields do not look related. Scores are weighted by coverage.
- **Dependencies and trends.** Uncertainty coefficients show functional dependencies (hostname → site); Spearman ρ shows numeric trends; split-half stability shows which scores hold.
- **Overview views**: a relationship matrix in spectral order, a sortable pair table, plain-language insights and a parallel-coordinates bundle.
- **Pair detail**: a scatter, box summary or crosstab, the value combinations seen more or less often than chance (PMI), and contradictions (rows that break the pattern). Contradictions can be copied as CSV or marked in the graph.
- **Mapping**: a suggested mapping (axes, colour, size), and Automagic: analyse, lay out and colour by the suggestion, and mark contradictions.
- **Field signatures**: one rose per field, with a wedge for each other field sized by the current lens and the strongest partner outlined. Click one to open that pair. *Glyph the graph by the most related fields* turns the most connected fields into glyph axes, skipping near-copies.

### Interface

- **Navigation**: tabs with keyboard and URL support, and a help dialog (`?`) showing the version.
- **Feedback**: toasts for results and errors, and an indicator for background work with Stop all.
- **Tables and charts**: sortable, filterable tables. Chart tooltips work with mouse and keyboard, every chart has a table view with CSV copy, and the palette is checked for colour-blind separation.
- **Mobile layout.**
- **Code map** tab: a static function and call graph of the app's own sources, or of any `.js` files.

## Guides

### Construction language

A script starts with `field g₁ g₂ …`, the square-free generators of the field, followed by `name = expr` lines. The last assignment is the result. Coordinates are exact expressions such as `1/2`, `√3/2`, `(√33-3)/6` or `3√3-√11`.

| Operation | Meaning |
|---|---|
| `point(x, y)` | one point |
| `hex()` | the origin and its 6 unit neighbours |
| `lattice(r)` | Minkowski sum of `r` hexagons, r ≤ 12 (a triangular lattice patch) |
| `union(A, B, …)` | set union |
| `sum(A, B)` | Minkowski sum {a + b} |
| `rotate(A, c, s [, cx, cy])` | rotation with cos c, sin s (checked: c² + s² = 1), optionally about (cx, cy) |
| `turn60(A)` | union of the 6 rotations by 60° |
| `mirror(A)` | reflection in the x axis |
| `orbit(A)` | `turn60(union(A, mirror(A)))`: the dihedral orbit |
| `translate(A, dx, dy)` | translation |
| `within(A, r²)` | points with x² + y² ≤ r² |
| `remove(A, B, …)` | A without the points of B, … |
| `spin(A, r²)` | rotation about the origin that moves a point at distance √r² by exactly 1 |
| `spindle(A, r²)` | `union(A, spin(A, r²))` (Moser's trick) |
| `core(A, k)` | k-core of the unit-distance graph on A |
| `trim(A, m)` | peel lowest-degree points until at most m remain |

The Moser spindle:

```
field 3 11
T = union(point(0,0), point(1,0), point(1/2,√3/2), point(3/2,√3/2))
G = spindle(T, 3)
```

de Grey's Y, from the dataset list:

```
field 3 5 7 11
S  = union(point(0,0), point(1/3,0), …)          # 39 points, see src/datasets.js
Sa = orbit(S)
Sb = rotate(Sa, 7/8, √15/8)
Y  = remove(union(Sa, Sb), point(1/3,0), point(-1/3,0))
```

Unit edges are proposed in floating point and kept only after exact verification. The status line reports how many candidates failed (`falsePositive`).

### Importing data

1. **Load a file.** Drop it on the page, use **Open file…**, paste text, or pick an **Example file** (one per format).
2. **Check the interpretation.** The page shows the build mode, the records table, the delimiter, the header row and the decimal comma. Change anything that was guessed wrong.
3. **Set roles in the fields table.** Each field has a role: id, source, target, x, y, label, group, weight or neighbours. Several source or target fields make a chain. The **use** column suggests what each field is good for.
4. **Optional settings:**
   - a row filter, e.g. `bandwidth_gbps >= 100 and medium != copper`;
   - a minimum degree (k-core) and a vertex cap;
   - the chain options (multi-hop or single-hop, vertex id form, maximum chain length);
   - vertex fields from the rows (on by default for edge lists without a node table).
5. **Build graph.** Imported fields become vertex attributes. They are available for colour, size, queries, layouts and the Data fields tab.

Example, from the network inventory sample:

```
local_host,local_if,remote_host,medium,bandwidth_gbps,latency_ms,site,region,role,vendor,severity,status
osl-cr1,Hu0/0/0/4,trd-cr1,fiber,400,2.27,osl,east,core,Cisco IOS-XR,5,up
```

The importer suggests `local_host` → source, `remote_host` → target, `medium` → group and `bandwidth_gbps` → weight. It adds `net.role`, `net.vendor` and `net.alarm`.

### Selecting with queries

Type in the Find box (`/`). Plain text finds a vertex by label, id or field value; Enter cycles through the matches. A query selects every match:

```
degree >= 6
degree >= 6 and site = osl
label ~ ^cr                     # regular expression
net.alarm in warning,critical
core number = 3 or degree > 10
vendor contains cisco
latency_ms exists
```

- **Fields**: `label`, `index`, `degree`, `core number`, `local clustering`, `component`, `colour class`, `x` and `y` (when the graph has coordinates), every imported attribute, and `embedding 1`, `embedding 2` and `embedding outlier` once the dimensions are computed (for example `embedding outlier > 1.5`).
- **Operators**: `= == != <> < <= > >= ~ !~ contains in exists empty`, joined with `and` / `or` (`&&` / `||`).
- After a query, Enter steps through the selected vertices.
- Mistakes are explained in place (unknown field, missing value), and the tooltip lists the fields and operators.

The selection then works everywhere:

- **Isolate** (`i`) shows the induced subgraph;
- **+ neighbours** (`n`) grows the selection;
- **Copy CSV** copies the selected vertices with every field;
- the **Analysis** tab shows the Selection card and the selection's degree histogram.

### Dimensions and glyphs

**Dimensions ▾** in the Graph view reduces every vertex's features to two numbers.

- **Method**: PCA is exact and fast. UMAP and t-SNE separate clusters. Spectral and diffusion maps follow the graph.
- **Features**: *auto* uses the Galois conjugates for exact constructions. For everything else it uses the imported fields and the graph structure together.
- After **Compute**, the status line names the fields each component follows, for example *embedding 2 follows site (η 0.93), region (η 0.92)*.

The two components drive:

| Channel | Options |
|---|---|
| Colour | *embedding 1 × 2*: bivariate, percentile ranks. Component 1 is blue, component 2 orange, both high light gold, both low slate. Also *embedding 1*, *embedding 2* (one-hue ramps) and *embedding outlier score* |
| Size | either component, the outlier score, or the distance from the embedding's centre |
| Glyph axes | categories are ordered by their mean of embedding 1, so related categories sit together |
| Queries, CSV, layouts | `embedding 1`, `embedding 2`, `embedding outlier` as vertex fields |

The **outlier score** is the distance to the 10th nearest neighbour in the embedding over the median of that distance: about 1 is typical, 2 means twice as isolated.

**Glyphs** draw each vertex's fields around it:

- *star* is one polygon through every axis, *rose* one wedge per field;
- each axis runs from the field's 2nd to 98th percentile;
- *Auto* picks up to 8 informative fields (identifiers and near-copies left out). When no field varies, as in vertex-transitive graphs such as Petersen, it uses the embedding components instead. Tick fields to choose your own, up to 12, the embedding components included;
- the key can be collapsed (−) without turning glyphs off;
- the key in the top left shows the median vertex;
- hovering lists a vertex's values with percentiles, and the pinned vertex's panel draws its signature over the median;
- glyphs are sized to the space available: up to 2,500 are drawn, and in a crowded view only the pinned, hovered and selected vertices get one.

**Map every channel** does all of it at once: it computes the dimensions (UMAP up to 20,000 vertices), colours by embedding 1 × 2, sizes by the outlier score and draws glyphs.

### Reading layout quality

| Measure | Meaning | Better |
|---|---|---|
| Neighbour recall | share of each vertex's graph neighbours among its nearest neighbours in the layout | higher |
| Spearman ρ | rank correlation between hop distance and layout distance | higher |
| Normalised stress | squared mismatch, weighted by 1/d², between optimally scaled layout distances and hop distances, on pairs sampled from 48 breadth-first searches | lower |
| Edge length CV | variation of edge lengths (0 = all edges equally long; exact unit drawings give 0) | lower |
| Distortion | per vertex: mean relative error of layout distance against hop distance within two hops | lower |
| Procrustes disparity | 1 − r², where r is the best correlation over rotations and reflections onto the reference layout (centred, scale-free) | lower means similar |

The Shepard diagram plots layout distance against hop distance. A monotone, tight band means the layout keeps the graph's metric.

### Field relationships

The **score** is mutual information adjusted for chance: (MI − E[MI]) / (max − E[MI]), with E[MI] measured on shuffled rows. It is multiplied by √(coverage of both fields). A score of 0 means no more related than chance, and 1 means each field determines the other.

**Determines** (uncertainty coefficient U(B|A)) measures how much knowing A tells about B. A value near 1 with a low reverse value is a functional dependency, such as hostname → site.

**Contradictions** are rows that break the dominant pattern of a pair. The rule depends on the field types:

| Pair | Rule |
|---|---|
| category → category | the row differs from the category's most common value |
| category → number | robust z-score within the category (median and MAD, falling back to mean absolute deviation) |
| number → category | the row differs from the most common value in its quintile |
| number → number | large residual from a Theil–Sen line |

### The χ(plane) ≥ 5 proof

The Proof tab follows de Grey (2018):

1. Build Y (791 vertices, 3,938 edges) from S, Sa and a rotated copy.
2. Rotate two copies of Y about (−2, 0) so that their tips (2, 0) are at distance exactly 1.
3. G is their union: 1,581 vertices and 7,877 edges. A proper 5-colouring is found, so χ(G) ≤ 5.
4. SAT lemma: Y has no 4-colouring in which (−2, 0) and (2, 0) get different colours.
5. In any 4-colouring of G, both tips would therefore share the centre's colour. But the tips are at unit distance, so no 4-colouring exists: χ(G) = 5, and hence χ(plane) ≥ 5.

`python3 test/proof.py` runs the same pipeline end to end. Independent cross-checks for the colourings: `test/chi_check.py` checks χ with python-sat, and `test/drat_check.py` checks the exported proofs by RUP.

### Keyboard

| Key | Graph view |
|---|---|
| `/` | find a vertex or type a query |
| `+` `−` `0` | zoom in, zoom out, fit |
| arrow keys | pan |
| `f` | centre the pinned vertex |
| `[` `]` · Enter | step round the pinned vertex's neighbours · move there |
| `p` · `Esc` | shortest path from the pinned vertex (then click the target) · clear it |
| `n` · `i` · `s` | add neighbours · isolate the selection · select mode |
| `Esc` | clear the selection, then unpin |
| Shift-drag | box selection |
| Shift- / Ctrl-click | toggle a vertex in the selection |

| Key | Elsewhere |
|---|---|
| `?` | help (shows the version) |
| `←` `→` · Space | Directions: previous or next pair · play or pause |
| Tab to a chart, then `←` `→` | read chart values one by one |

### View links and saved settings

**Copy link** in the View menu gives a link like this:

```
index.html#Graph?preset=de%20Grey%20Sa&layout=geometric&colour=dim%3Abiv&size=dim%3Aout&dim=umap%3Aauto&glyph=star&pin=12
```

Opening it rebuilds the dataset and restores the layout, colouring, edge mode, size field, pinned vertex, dimension method and features (`dim`), and glyph mode and fields (`glyph`, `gf`). Imported data is not part of a link.

Display and layout settings (vertex size, edge opacity, labels, renderer, effects, focus depth, layout parameters, dimension method and features, glyph mode and fields) are kept per browser.

## Limits

| Area | Limit |
|---|---|
| Number field | up to 5 generators (degree 32), square-free, 2…9999, multiplicatively independent |
| Construction script | 100,000 points |
| Import | 60,000 vertices and 600,000 edges after reduction |
| Automatic spectrum | 3,000 vertices |
| Lovász ϑ / fractional χ | 150 / 200 vertices |
| t-SNE | exact to 1,500 vertices, Barnes–Hut to 20,000 |
| Isomap, kernel PCA, stress, Kamada–Kawai, Sammon, LLE | 6,000, 2,500, 2,500, 1,000, 1,500, 1,500 vertices |
| PCA, MDS (landmark above 2,500), spectral, diffusion, UMAP | 60,000 vertices |
| Sigma.js | edge tooltips up to 50,000 edges; edges hidden while moving above 30,000 |
| Betweenness centrality | 8,000 vertices |
| Glyphs | 2,500 drawn at once (more in view: the pinned, hovered and selected ones), 12 fields |

More detail is in [ARCHITECTURE.md § Limits](ARCHITECTURE.md#limits).

## Build

`index.html` is generated. Edit `src/`, then run:

```
python3 build.py
```

`build.py` inlines `src/*.js` and the parts of the original app in `original/` (layout algorithms, shaders, projections) into one page, and stamps the version from `VERSION`. The engine scripts run both in the page and in Web Workers created from a Blob of the `<script id="lib">` block. The build is reproducible: the same sources give a byte-identical page. See [ARCHITECTURE.md § Build](ARCHITECTURE.md#build).

## Tests

```
node test/ingest.mjs                    # all 16 example files, expected vertex/edge counts (also writes test/fixtures/)
node test/datasets.mjs                  # every dataset, de Grey counts, χ with the page's SAT solver
python3 test/chi_check.py               # cross-checks each exact χ with python-sat (pip install python-sat)
node test/bounds.mjs                    # ϑ and χf on known graphs, writes CNF + DRAT proofs
python3 test/drat_check.py              # independent RUP check of those proofs
node test/fields.mjs                    # field relationships: dependencies, chance correction, contradictions; multi-field chains
node test/embed.mjs                     # PCA exactness, eigenvalue multiplicities, grid layouts, monotone optimisers, conjugate drawings
python3 test/generate_big.py            # large inputs for scaling (written to test/out/)
python3 test/browser.py test/out/big_ba.txt test/out/big_lattice.csv   # end-to-end in headless Chromium (playwright)
python3 test/ui.py                      # charts, keyboard, search, details, export, datasets, proof progress, gallery
python3 test/channels.py                # dimensions → colour/size/queries, glyphs, field signatures, links, outlier score vs brute force
node test/graphops.mjs                  # ForceAtlas2, Louvain (exact optimum), betweenness through the bundled graphology
python3 test/sigma.py                   # Sigma renderer: hover, pin, drag, edge tips, curves, arrows, borders, edge labels, menus, isolate/hide,
                                        # fixed positions under ForceAtlas2, untangle, outlines, group circles, communities, paths, 30,000 vertices
python3 test/proof.py                   # runs the Proof tab, about 2 minutes
```

The browser tests need `pip install playwright && playwright install chromium`.

[GitHub Actions](.github/workflows/test.yml) runs all of these except the proof on every push and pull request. It first checks that `index.html` is the build of `src/`.

## Project layout

```
index.html          built app (open this; also served by GitHub Pages)
VERSION             version stamped into the build
build.py            build script
scripts/            release.sh (tag + GitHub release), publish.sh (public + Pages), github-meta.sh (description, topics)
ARCHITECTURE.md     how it works inside
CHANGELOG.md        release history
LICENSE             MIT
THIRD_PARTY_NOTICES.md  licences of the bundled sigma.js and graphology packages
vendor/             pinned npm versions and the recipe that rebuilds src/vendor-*.js
CITATION.cff        citation metadata
.github/workflows/  test.yml: build check, engine tests, cross-checks, browser tests
.nojekyll           serve the repository root on GitHub Pages as is
src/                engine and UI:
  core.js             exact field arithmetic
  engine.js           graphs, colouring, invariants
  construct.js        construction language and unit-edge finder
  sat.js              CDCL solver and colouring encodings
  bounds.js           spectrum, Hoffman, Lovász ϑ, fractional χ
  datasets.js         51 datasets and the proof pipeline
  ingest.js           importer
  samples.js          example files
  embed.js            dimensionality reduction and layout quality
  fieldml.js          field relationships
  workers.js          worker router
  charts.js           SVG charts
  glgraph.js          WebGL2 renderer
  app.js              state and the main views
  layouts.js          Layouts view
  datafields.js       Data fields view
  graphux.js          selection, queries, focus, size, minimap, links
  channels.js         dimensions → colour/size channels, glyph and field signatures
  graphops.js         ForceAtlas2, noverlap, Louvain, betweenness on graphology (page and workers)
  sigmaview.js        Sigma.js renderer, live ForceAtlas2, communities, betweenness, paths, menus, outlines, untangle
  vendor-graphkit.js  graphology bundle (generated from vendor/)
  vendor-sigmakit.js  sigma.js bundle (generated from vendor/)
  codemap.js          Code map view and startup
  page.html           template
original/           the original Q(√2,√3,√5,√11) explorer this grew out of; layout and shader code is reused
docs/screenshots/   images for this README
test/               tests and fixtures
```

## Versioning and releases

The project follows [Semantic Versioning](https://semver.org/). The version lives in `VERSION`, is stamped into `index.html` by `build.py`, and is shown in the help dialog and the Code map view. Each release is a git tag `vX.Y.Z` with `index.html` attached as a release asset. History is in [CHANGELOG.md](CHANGELOG.md).

To cut a release (needs the GitHub CLI: `brew install gh`, `gh auth login`):

```sh
echo 1.1.0 > VERSION                                  # bump
$EDITOR CHANGELOG.md CITATION.cff                     # [1.1.0] section; version and date-released
python3 build.py && node test/datasets.mjs && node test/ingest.mjs
git commit -am "Release 1.1.0"
scripts/release.sh                                    # tag v1.1.0, push, create the release with index.html
```

`scripts/release.sh` refuses a dirty tree, a stale `index.html`, a non-semantic version, a version without a changelog section, or a `CITATION.cff` with another version. It takes the release notes from the version's changelog section. Run again, it updates the existing release. `scripts/release.sh --history` also creates the v0.1.0 … v0.6.0 tags. `scripts/github-meta.sh` sets the repository description and topics. `scripts/publish.sh` makes the repository public, serves `main` on GitHub Pages and sets the homepage; each step checks the current state first, so it can be run again.

## Notes

- One point of de Grey's set S, (1/2, √11/6), was recovered by search because the available paper text was garbled. With it, Sa, Y and G have exactly the published vertex and edge counts (397/1974, 791/3938, 1581/7877).
- The unit length for float point data defaults to 1. "auto" estimates it and lists the other candidate lengths; on some constructions (de Grey G) it picks the wrong one.
- The Data fields tab analyses up to 48 fields per run (identifiers left out), with up to 1,022 categories per field.
- Exports (CSV, CNF, DRAT, coordinates, links) go to the clipboard, so they also work in sandboxed frames that block downloads.

## References and credits

- A. D. N. J. de Grey, *The chromatic number of the plane is at least 5*, Geombinatorics 28 (2018); [arXiv:1804.02385](https://arxiv.org/abs/1804.02385).
- L. Moser and W. Moser, *Solution to problem 10*, Canad. Math. Bull. 4 (1961) (the Moser spindle).
- L. Lovász, *On the Shannon capacity of a graph*, IEEE Trans. Inf. Theory 25 (1979).
- A. J. Hoffman, *On eigenvalues and colorings of graphs*, in *Graph Theory and its Applications* (1970).
- N. Eén and N. Sörensson, *An extensible SAT-solver* (MiniSat), SAT 2003; G. Audemard and L. Simon, *Predicting learnt clauses quality in modern SAT solvers* (Glucose, LBD), IJCAI 2009; N. Wetzler, M. Heule and W. Hunt, *DRAT-trim*, SAT 2014.
- L. van der Maaten, *Accelerating t-SNE using tree-based algorithms*, JMLR 15 (2014); L. McInnes, J. Healy and J. Melville, *UMAP*, arXiv:1802.03426.
- V. de Silva and J. B. Tenenbaum, *Sparse multidimensional scaling using landmark points* (2004); E. R. Gansner, Y. Koren and S. North, *Graph drawing by stress majorization* (2004).
- N. X. Vinh, J. Epps and J. Bailey, *Information theoretic measures for clusterings comparison* (adjusted mutual information), JMLR 11 (2010).
- `original/` is the author's first *Exact unit directions — ℚ(√2, √3, √5, √11)* explorer, published as a claude.ai artifact under the handle purpletwilight21858029. Its layouts, projections and shaders are reused, and the Code map tab shows its source.
- Field-relationship, chain and network-semantics logic adapted from Dabaru v41.
- Sigma.js and graphology usage (renderer, reducers, context menus, fixed positions, ForceAtlas2, noverlap, group outlines and circles, Louvain, betweenness, paths) follows the author's NTEB network mapper. [sigma.js](https://www.sigmajs.org) by Alexis Jacomy, Guillaume Plique and Benoît Simard; [graphology](https://graphology.github.io) by Guillaume Plique.

## Citing

If you use the app or its results in your work, cite it with the metadata in [`CITATION.cff`](CITATION.cff). GitHub shows a ready-made reference under **Cite this repository**. Please also cite de Grey (2018) for the χ(plane) ≥ 5 construction.

## Licence

[MIT](LICENSE) © 2026 Ulf Bertilsson. This covers everything in the repository, including `original/` and the built `index.html`, except the bundled third-party libraries in `src/vendor-*.js`: sigma.js, @sigma/edge-curve, @sigma/node-border, graphology and the graphology libraries. Those are under their own MIT licences, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
