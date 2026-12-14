# Architecture

This document describes how Unit Distance Field Explorer is built and how it runs: the build, the runtime and its workers, the data model, each engine, the renderers and the UI modules. It ends with the limits, the tests and how to extend the app.

- [Design principles](#design-principles)
- [Repository layout](#repository-layout)
- [Build](#build)
- [Runtime model](#runtime-model)
- [Background work](#background-work)
- [Application state](#application-state)
- [Data flow](#data-flow)
- [Engines](#engines)
  - [Exact field arithmetic (`core.js`)](#exact-field-arithmetic-corejs)
  - [Graphs and invariants (`engine.js`)](#graphs-and-invariants-enginejs)
  - [Construction language (`construct.js`)](#construction-language-constructjs)
  - [SAT solver and colouring (`sat.js`)](#sat-solver-and-colouring-satjs)
  - [Bounds (`bounds.js`)](#bounds-boundsjs)
  - [Datasets and samples](#datasets-and-samples)
  - [Import (`ingest.js`)](#import-ingestjs)
  - [Embedding and layouts (`embed.js`)](#embedding-and-layouts-embedjs)
  - [Dimensions → channels and glyphs (`channels.js`)](#dimensions--channels-and-glyphs-channelsjs)
  - [Field relationships (`fieldml.js`)](#field-relationships-fieldmljs)
- [Rendering](#rendering)
- [Charts (`charts.js`)](#charts-chartsjs)
- [UI modules](#ui-modules)
- [Links and saved settings](#links-and-saved-settings)
- [Limits](#limits)
- [Testing](#testing)
- [Extending](#extending)
- [Conventions](#conventions)

## Design principles

- **One file, no dependencies.** The deliverable is `index.html`. It needs no server, no network and no third-party libraries, and it opens from disk, in a sandboxed artifact frame or behind a strict content security policy. Exports go to the clipboard because downloads may be blocked.
- **Exact first.** Unit-distance geometry is decided in exact arithmetic over ℚ(√g₁, …, √gₖ). Floating point only proposes candidates, which are then verified exactly.
- **The UI never blocks.** Anything that can take more than a few milliseconds runs in a Web Worker, reports progress, and can be stopped.
- **Deterministic.** Every randomised method takes a seed, so the same input gives the same layout, sample and score.
- **Honest numbers.** Bounds say which side they bound. Solver results say whether they are exact or time-limited. Scores are corrected for chance. Layouts report how well they keep graph distances.
- **Accessible.** ARIA tabs, keyboard paths through views and charts, a table view behind every chart, and a colour-blind-checked palette.

## Repository layout

```
index.html          built app (generated; committed so the repo works without building, and served by GitHub Pages)
VERSION             semantic version stamped into index.html by build.py
build.py            assembles index.html from src/ and original/
scripts/            release.sh, publish.sh, github-meta.sh
.github/workflows/  test.yml (CI)
LICENSE, CITATION.cff, .gitattributes, .nojekyll
src/
  page.html         HTML + CSS template with /*LIB*/ /*GFX*/ /*APP*/ /*TS*/ /*SRC*/ slots
  core.js           exact multiquadratic field arithmetic (BigInt)
  engine.js         graph construction from parameters, adjacency, DSATUR, cliques, invariants
  construct.js      construction language and exact unit-edge finder
  sat.js            CDCL SAT solver + graph colouring encodings
  bounds.js         dense eigensolver, spectrum/Hoffman, Lovász ϑ, fractional χ
  datasets.js       51 datasets (construction scripts and generators)
  ingest.js         format sniffing, parsing, record discovery, profiling, roles, graph building
  samples.js        example files in every import format, generated from datasets
  embed.js          dimensionality reduction, eigensolvers, layout quality
  fieldml.js        field profiling, chance-adjusted relationships, contradictions
  workers.js        worker message router (runs only inside workers)
  charts.js         SVG chart component
  glgraph.js        WebGL2 graph renderer
  app.js            state, job runner, Graph/Directions/Analysis/Import/Datasets/Proof views
  layouts.js        layout catalogue, computation, quality, Layouts view, compare mode
  datafields.js     Data fields view and its persistent worker client
  graphux.js        selection, queries, focus, size by field, labels helpers, minimap, links
  channels.js       dimensions → colour/size channels, glyph signatures, field signatures
  codemap.js        Code map view (static call graph of any JS) and startup
original/           the Q(√2,√3,√5,√11) explorer this grew out of; parts are reused
docs/screenshots/   README images
test/               Node and Playwright tests, fixtures, generators
```

## Build

```mermaid
flowchart LR
  subgraph src
    L1[core engine construct sat bounds datasets ingest samples embed fieldml]
    W[workers.js]
    A[charts glgraph app layouts datafields graphux channels codemap]
    P[page.html]
  end
  subgraph original
    O1[dimreduce.js projection-math.js]
    O2[projections.js field-shader.js postfx.js particles.js gpu.js]
    O3[directions.js visualizer.js *.js]
  end
  V[VERSION]
  L1 --> LIB
  O1 -->|wrapped as modules Dim, PM| LIB
  W --> LIB
  O2 -->|wrapped as PROJ, FS, PFX, PT, GPU| GFX
  A --> APP
  O3 -->|t-values| TS
  O3 -->|sources| SRC
  LIB & GFX & APP & TS & SRC & V & P --> B[build.py] --> H[index.html]
```

`build.py` does the following:

1. Reads `src/page.html` and fills its five slots:
   - `/*LIB*/`, a classic `<script id="lib">`: the engine files in dependency order, then two original modules wrapped as IIFEs (`Dim` from `dimreduce.js`, `PM` from `projection-math.js`), then `workers.js`.
   - `/*GFX*/`: the original projections and shader modules, each wrapped as an IIFE (`PROJ`, `FS`, `PFX`, `PT`, `GPU`).
   - `/*APP*/`: the UI files in order: charts, glgraph, app, layouts, datafields, graphux, channels, codemap.
   - `/*TS*/`: the original app's t-parameters as JSON.
   - `/*SRC*/`: the original app's sources as JSON, for the Code map view.
2. Converts the original ES modules by removing `import` lines and `export` keywords and returning the named exports from an IIFE. A few literal patches adapt `dimreduce.js` to field vectors of any length. The invariant functions are extracted from `visualizer.js`.
3. Checks that every slot exists, and that no inlined script contains `</script`. JSON is escaped with `<\/`.
4. Replaces `%%VERSION%%` with the contents of `VERSION`, validated as semantic versioning.

The build is reproducible: the same sources give a byte-identical `index.html`. The repository commits both the sources and the built page.

## Runtime model

The page holds three executable script blocks:

| Block | Runs in | Contents |
|---|---|---|
| `<script id="lib">` | page **and** every worker | `FieldCore`, `Engine`, `Construct`, `SAT`, `Coloring`, `Bounds`, `Datasets`, `Ingest`, `Samples`, `Embed`, `FieldML`, `Dim`, `PM`, worker router |
| GFX `<script>` | page | original projections and the WebGL shaders of the Directions view |
| APP `<script>` | page | UI: state `S`, views, renderers, charts |

Workers are created from the library itself, with no second file:

```js
const LIBURL = URL.createObjectURL(new Blob([$('#lib').textContent], {type:'text/javascript'}));
new Worker(LIBURL);
```

`workers.js` installs `self.onmessage` only when `typeof document === 'undefined'`. In the page the same code is inert, and the engines are callable directly for small synchronous work, such as building a small graph or computing a quick invariant.

## Background work

### Terminating jobs: `job(name, msg, on, timeout)`

Most work uses one fresh worker per job, terminated when the job ends:

- At most one job runs per name (`stats`, `solve`, `bound`, `build`, `ingest`, `bench`, `proof`, `gallery`, `project` and so on). Starting a job with a name that is already running stops the old one.
- `on(data)` receives every message. The worker is terminated on a terminal type: `built`, `done`, `solved`, `error` or `inspected`.
- An optional timeout posts a synthetic `error` and terminates the worker.
- Worker crashes, messages that cannot be transferred, and exceptions in `on` become error toasts, never silent failures.
- The header indicator lists the running jobs, and **Stop all** terminates them.

Terminating the worker is the cancellation mechanism, so long computations need no cooperative checks to be stoppable.

### Persistent RPC: the field worker

The Data fields view keeps one worker alive with the loaded table in `self.FIELDS_STATE`, so pair details, contradictions and row lookups don't re-send the data:

```
fcall(cmd, payload, onProgress) → Promise
  page   → worker  {id, cmd:'fields.load' | 'fields.pair' | 'fields.contra' | 'fields.parallel' | 'fields.rows', ...}
  worker → page    {id, type:'progress', m} …  {id, type:'done', ...} | {id, type:'error', m}
```

`fwReset()` terminates the worker and rejects every pending promise. It runs on Stop all, on error, and when a new table is loaded.

### Worker commands

| `cmd` | Does | Replies |
|---|---|---|
| `build` | parameter generator (`Engine.graph`) | `progress`, `built` |
| `script` | construction script (`Construct.run`) | `progress`, `built` |
| `ingest` | parse + build an imported file | `progress`, `inspected` / `built` |
| `inspect` | parse only (tables, fields, roles) | `inspected` |
| `stats` | invariants (girth, diameter, α estimate, clustering, …) | `done` |
| `solve` | χ or k-colourability via SAT, optional CNF/DRAT | `progress` (with SAT stats), `solved` |
| `critical`, `forced` | vertex-critical subgraph; forced colour equality | `progress`, `solved` |
| `spectrum`, `theta`, `fractional` | bounds | `progress`, `done` |
| `bench` | every dataset with time limits | `progress` per dataset, `done` |
| `degrey` | the χ(plane) ≥ 5 proof pipeline | `progress` (steps + SAT series), `done` |
| `project` | one or more layouts (`Embed.run`, LiveForce, original layouts) + quality; also the `chan` job behind Dimensions ▾ | `progress` every 250 ms, `layout` per key, `done` |
| `quality` | `Embed.quality` for an existing layout | `done` |
| `fields.*` | persistent field analysis (above) | `progress`, `done` |

## Application state

The UI keeps one state object, `S` (in `app.js`), extended by the view modules:

| Field | Meaning |
|---|---|
| `S.F` | current number field (`FieldCore.create(gens)`), or `null` for abstract or imported graphs |
| `S.g` | current graph `{vertices, edges, info}` |
| `S.adj` | adjacency lists |
| `S.pos` | current layout positions `[{x,y}]`, normalised |
| `S.layouts` | computed layouts by key, aligned to a reference |
| `S.meta` | title, source, preset, `groupField`, `attrFields`, import summary |
| `S.gen` | **generation counter**, incremented on every `setGraph` |
| `S.color`, `S.coloring`, `S.exact` | DSATUR colouring, solver colouring, exact χ result |
| `S.stats`, `S.bounds`, `S.spectrum` | invariants and bounds |
| `S.view` | pan and zoom `{s,x,y}` |
| `S.pin`, `S.hover` | pinned and hovered vertex |
| `S.sel`, `S.selVer` | selection set and its version counter |
| `S.focusK`, `S.sizeBy`, `S.emode`, `S.labels`, `S.renderer` | view options |
| `S.history` | Back stack of earlier graphs (Isolate, imports, datasets) |
| `S.dimc`, `S.dimcVer` | the channel embedding of the current graph: components `c1`, `c2`, percentile ranks `u`, `v`, outlier score `out`, distance from centre `rad`, explanations; valid while `S.dimc.gen === S.gen` |
| `S.glyph` | glyph mode (`off`, `star`, `rose`), auto or chosen fields |

Caches are keyed rather than invalidated by hand. Colours, edge colours, the 2D edge layer, the focus set, label widths, chart data, glyph axes and the minimap each store the key they were computed for: a combination of `S.gen`, the layout key, the colour mode, `focusKey()`, `sizeKey()`, `S.selVer` and `S.dimcVer`. A render recomputes a cache only when its key differs. A worker result whose generation is no longer current is dropped.

## Data flow

```mermaid
flowchart TD
  P[Parameter generator] -->|job build| G
  C[Construction script] -->|job script| G
  D[Dataset] --> P & C & AB[Abstract generator]
  AB --> G
  I[File / paste / sample] -->|job inspect| T[Tables + field profiles + roles]
  T -->|job ingest| G
  G[graph: vertices, edges, info] --> SG[showGraph: history, preset, meta]
  SG --> SET[setGraph: adjacency, DSATUR, reset caches, S.gen++]
  SET -->|job stats| ST[invariants]
  SET -->|auto, n ≤ 3000| SP[spectrum + Hoffman]
  SET --> R[render loop]
  SET --> CH[charts]
  SET -.-> DF[Data fields: vertex source]
  R --> GL{WebGL2 and n > 2000?}
  GL -->|yes| W2[GLGraph]
  GL -->|no| C2[canvas 2D + cached edge layer]
  LY[Layouts view] -->|job project| S2[S.layouts] --> R
```

The vertex objects carry:

- `x`, `y`: floats from the field embedding, or imported coordinates;
- `label`, plus `group` and `attrs` for imported data;
- for exact constructions, `exact` (formatted coordinates) and `fieldVec`: the coefficient vector of (x, y), 2·2ᵏ floats, used for Galois conjugates and as an embedding input.

## Engines

### Exact field arithmetic (`core.js`)

`FieldCore.create(gens)` builds K = ℚ(√g₁, …, √gₖ) for k ≤ 5 square-free, multiplicatively independent generators.

- An element is `{n: BigInt[2ᵏ], d: BigInt}`: integer coefficients over the basis {√m : m a square-free product of generators}, plus a common denominator. Results are reduced by the gcd.
- Multiplication combines basis elements by XOR of their masks, with the square factor pulled out of each product. Every product is exact.
- `F.val(a)` evaluates to a float, `F.floats(a)` gives the coefficient vector, and `F.key(a)` gives a canonical string for hashing.
- Square roots descend the tower one generator at a time: write a = b + c√g with b, c in the smaller field and solve.
- Galois automorphisms are masks over the generators. Basis element i maps to (−1)^popcount(i & mask) times itself. Since |σ(u) − σ(v)|² = σ(|u − v|²) = σ(1) = 1, every conjugate of a unit-distance drawing is another unit-distance drawing.

### Graphs and invariants (`engine.js`)

- `Engine.graph(F, seeds, opt)` is the parameter generator. It closes a seed set under unit-distance intersections in `intersect` mode, or builds a dense core in `core` mode. `maxVerts` and `rounds` cap the closure.
- `directions` lists the distinct exact unit directions carried by the edges.
- Colouring and structure: `dsatur`, `colorable` (small backtracking), `maxClique` / `cliqueBB` (branch and bound), `components`, `degeneracy` (core numbers), `greedyIndependent` and `stats`.

### Construction language (`construct.js`)

A script starts with `field g₁ g₂ …`, followed by lines `name = expr`. Its operations are:

`point(x,y)`, `hex`, `lattice`, `union`, `sum` (Minkowski sum), `rotate`, `turn60`, `mirror`, `orbit`, `translate`, `within`, `remove`, `spin`, `spindle`, `core`, `trim`.

Coordinates are exact field expressions such as `(√33-3)/6` or `1/√12`. Unit edges are found in two passes:

1. `floatEdges` hashes the float coordinates into a unit grid and proposes the pairs in the 3×3 neighbouring cells whose squared distance is within 10⁻⁷ of 1.
2. `graph` checks each candidate exactly (`dx² + dy² = 1` in K) and counts false positives. Only verified edges are kept.

The point limit is 100,000 per script.

### SAT solver and colouring (`sat.js`)

`SAT.Solver` is a CDCL solver with:

- a flat clause arena, blocker literals and implicit binary clauses;
- 1-UIP learning with recursive minimisation;
- VSIDS with phase saving;
- glucose-style adaptive restarts;
- LBD-tiered clause deletion;
- incremental solving under assumptions;
- an optional DRAT log.

A literal is encoded as `2·var + negated`.

`Coloring` builds on it:

- `peel` removes vertices of degree < k repeatedly, since they never affect k-colourability, and restores them greedily afterwards.
- `solve(n, adj, k)` encodes the core with variables x(v,c):
  - one at-least-one clause per vertex;
  - one conflict clause per edge and colour.
- Symmetry breaking:
  - the colours of a greedy maximal clique are fixed;
  - with a precolouring, value precedence applies to the colours it leaves unused.
- `chromatic` narrows lower ≤ χ ≤ upper. Starting from the best known colouring, it first tries upper − 1 repeatedly with 60 % of the time budget, then raises the lower bound by deciding k = lower. The result is marked exact only when the bounds meet.
- `critical` shrinks a graph that is not k-colourable to a vertex-critical subgraph. It uses one selector variable per vertex, narrows with assumption cores, then deletes vertices one by one.
- `forced` asks whether two vertices must share a colour. It precolours them 0 and 1; UNSAT means they are forced equal.
- CNF (DIMACS) and DRAT proofs can be copied. `test/drat_check.py` checks the proofs independently by reverse unit propagation.

### Bounds (`bounds.js`)

Every value in this module is a lower bound on χ unless marked.

| Bound | Method |
|---|---|
| ω | branch-and-bound clique |
| Hoffman 1 − λmax/λmin | `eigsym` (Householder tridiagonalisation + implicit QL) up to 1,600 vertices; Lanczos above |
| Lovász ϑ(Ḡ) | ADMM; the reported value comes from an exactly feasible matrix, so it is certified up to eigenvalue rounding |
| fractional χ | column generation with a maximum-weight independent set oracle (`mwis`) |
| upper bounds | best colouring found (DSATUR or solver), degeneracy + 1 |

### Datasets and samples

- `datasets.js` defines 18 unit-distance datasets as construction scripts, including the de Grey family J, K, L, S, Sa, Y, G, W and M. It defines 33 abstract benchmarks as generators (Petersen, Mycielski, Kneser, Queen, Paley, Hoffman–Singleton, random G(n, p) and others).
- `Datasets.proof` is the χ(plane) ≥ 5 pipeline:
  1. build Y (791 vertices);
  2. rotate two copies;
  3. form G (1,581 vertices, 7,877 edges);
  4. SAT lemma: no 4-colouring of Y in which (−2, 0) and (2, 0) get different colours;
  5. conclude χ(G) ≥ 5.
- `samples.js` generates one example file per import format from the datasets, plus the network inventory sample.

### Import (`ingest.js`)

```mermaid
flowchart LR
  T[text / file] --> SN[sniff format]
  SN --> PA[parse: delimited, JSON/NDJSON/GeoJSON, XML GraphML/GEXF, GML, Pajek, MTX, DIMACS]
  PA --> DIS[discover record tables, flatten nested fields]
  DIS --> PR[profile fields: type, fill, distinct, range, samples]
  PR --> RO[guess roles: id, source, target, x, y, label, group, weight, neighbours]
  RO --> SPEC[spec: mode, roles, filter, chain, idMode, reduction]
  SPEC --> BU[build]
  BU --> SE[semantics: net.role, net.vendor, net.alarm]
  BU --> RE[reduce: k-core, largest component, BFS sample]
  RE --> G[graph + attrs + groupField]
```

- **Sniffing** detects delimiter, header row, decimal comma, JSON shapes and XML dialects. Each choice can be overridden in the UI.
- **Record discovery** finds every array of records, nested ones included, and flattens their paths (`data.source`, `pos[0]`, `viz:position.@x`).
- **Build modes**:
  - edge list, with an optional node table;
  - adjacency lists;
  - adjacency matrix;
  - unit-distance points: exact coordinates infer their number field (`inferField`), and float coordinates estimate the unit (`estimateUnit`).
- **Chains** (`isChained(spec)`): with more than one source or target field, or a field-qualified id mode, each row becomes a path. Vertices carry `side` and `rows` attributes.
- **Roll-up** (`spec.rollup`, default on): an edge list without a node table gives each vertex the fields of the rows where it is the source, or, if it never is, where it is the target.
  - Numbers are averaged and other values take their most common value.
  - Strings with more distinct values than max(8, half the endpoints) are treated as identifiers and left out.
  - Semantics run afterwards.
- **Filters** (`compileFilter(expr, columns)`) compile `field op value` clauses joined by and/or into a row predicate. The Graph view's query selection reuses the same compiler over vertex fields.
- **Limits**: `Ingest.LIMIT` is 60,000 vertices and 600,000 edges after reduction.

### Embedding and layouts (`embed.js`)

`Embed.run(method, input, opts)` returns `{pos, info}`.

| Family | Methods | Notes |
|---|---|---|
| Linear | `pca`, `random` | exact covariance eigendecomposition; scree, loadings, component names |
| Distance | `mds`, `landmark`, `stress`, `kamada`, `sammon` | classical MDS is dense up to 2,500 vertices, landmark (farthest point) above; SMACOF with weights d⁻²; Kamada–Kawai by per-vertex Newton with backtracking; the iterative ones never increase their objective |
| Spectral | `spectral`, `diffusion`, `kernel` | normalised Laplacian with τ regularisation only when disconnected; CSR operators |
| Manifold | `isomap`, `lle`, `tsne`, `umap` | Isomap is exact up to 1,200 vertices, landmark above; LLE by shift-invert (Cholesky); t-SNE exact up to 1,500, Barnes–Hut θ = 0.5 above; UMAP fits a, b to min_dist with negative sampling |
| Algebraic | `galoisN` | conjugate drawings from `fieldVec` |

**Eigensolver `eigs()`:**

- Dense decomposition for n ≤ 400.
- Above that, Lanczos with full reorthogonalisation, repeated when the Kahan–Parlett test shows cancellation.
- Convergence is checkpointed, and deflated restarts keep eigenvalue multiplicities, which matters for symmetric graphs such as Petersen and grids.
- An optional Chebyshev filter of degree 24 (12 above 20,000 vertices) speeds up the extremal eigenvalues.

**Features** (`features`):

- `auto`;
- `conjugates`: Minkowski embedding of the exact coordinates;
- `coefficients`;
- `coords`;
- `structure`: hop distances to 32 landmarks;
- `sketch`: a random adjacency projection;
- `attributes`: numbers z-scored, the top 6 categories one-hot.

**Quality** (`quality(pos, edges)`) reports:

- neighbour recall and Spearman ρ between hop and layout distance;
- normalised stress and the coefficient of variation of edge lengths;
- a Shepard diagram;
- per-vertex distortion within two hops (`local`, a Float32Array) and its mean.

**Alignment** (`align`): orthogonal Procrustes with rotation or reflection, returning the disparity. `normalize` keeps the aspect ratio.

### Dimensions → channels and glyphs (`channels.js`)

**The reduction.**
- `computeDim` runs `Embed.run` in a `chan` job over the chosen method and features.
  - *auto* means `conjugates` for exact graphs and `mixed` otherwise.
  - `mixed` is the imported vertex fields together with 32-landmark hop distances. Each block is z-scored and weighted by 1/√(its dimension), so both blocks carry equal total variance.
- `setDim` turns the result into channels:
  - the two components, each signed so its long tail is positive;
  - their percentile ranks;
  - `knnOutlier`: the distance to the 10th nearest neighbour over its median, from a uniform-grid search that scans rings until the k-th distance is inside the scanned square (test: equal to brute force within 10⁻⁷);
  - the distance from the median centre;
  - `dimExplain`, which names the fields each component follows: |Spearman ρ| for numbers, and for categories the correlation ratio η adjusted for the number of groups, √(1 − (1 − η²)(n − 1)/(n − k)).

**Channels.**
- `dimColours`:
  - one-hue ramps quantised to 48 steps;
  - the bivariate map, a bilinear blend of four corners (slate, blue `#338ced`, orange `#e76624`, light gold) over 16 × 16 rank cells, so at most 256 colours reach the renderers.
- `dimSizeGetter` feeds `vertexSizes`.
- `vertexFields()` adds `embedding 1`, `embedding 2` and `embedding outlier`, so queries, CSV, layouts and the Data fields view see them.

**Glyphs.**
- `glyphAxis` maps a field to [0, 1]:
  - numbers between their 2nd and 98th percentiles, on a log scale when positive and spanning three decades;
  - categories (top 15 + other) ordered by their mean of embedding 1, or by frequency without one.
- `autoGlyphFields` keeps fields that are filled in 30 %+ of vertices: numbers with 3+ values, or categories with 2 to 16. It drops identifiers and, when the Data fields matrix is available, near-copies (score ≥ 0.9). When fewer than three remain, it adds the embedding fields, computing the dimensions first if needed.
- `glyphShape` writes the geometry into any path sink, a `Path2D` or the `SvgPath` recorder, so canvas and SVG export draw the same thing.
- `glyphPlan` chooses which vertices in view get a glyph (all of them up to 2,500; otherwise pinned, hovered and selected) and the radius, clamp(0.42 √(area / count), 7, 30) · √(vertex size).
- `glyphSVG` draws signature comparisons for the key, the inspector and the selection card.

**Field signatures.** `drawFieldSignatures` draws one SVG rose per analysed field: wedge area ∝ the lens value to each other field, in matrix order, with the strongest partner outlined. `glyphFromFields` turns the most connected fields into glyph axes, skipping near-copies.

### Field relationships (`fieldml.js`)

1. **Encode** (`encodeField`):
   - numbers and times go into up to 16 quantile bins;
   - categories keep their top 1,022 values plus "(other)";
   - identifiers are detected and left out.
2. **Score** every pair by adjusted mutual information, (MI − E)/(max − E). E is the mean MI over two fixed shuffles. The result is multiplied by √(coverage_a · coverage_b).
3. **Describe**:
   - uncertainty coefficients U(B|A) and U(A|B), also chance-adjusted;
   - Spearman ρ for numeric pairs;
   - split-half stability;
   - a spectral seriation order for the matrix, via `Embed.eigs`.
4. **Explain**:
   - `insights` gives plain-language sentences;
   - `suggest` maps fields to axes, colour and size (coordinate-named fields are excluded from colour and size);
   - `bundle` and `parallel` give a parallel-coordinates bundle;
   - `pairDetail` gives points, quartile groups or a crosstab, with PMI over and under chance.
5. **Contradictions** (`contradictions`), four rules chosen by type:
   - mode per category;
   - robust z per category, using the median absolute deviation with a mean-absolute-deviation fallback;
   - mode per quintile;
   - residual from a Theil–Sen line.

## Rendering

The Graph view draws on a stack of canvases:

| Layer | Content | Notes |
|---|---|---|
| base | edges + vertices | WebGL2 (`GLGraph`) or canvas 2D |
| overlay | glyphs, selection rings, box, pinned and hover highlight, labels | canvas 2D, redrawn per frame |
| `#glyphkey` | glyph key with the median signature | SVG, rebuilt when its key changes |
| `#mini` | minimap | cached offscreen image + viewport rectangle |

**Renderer choice.** `auto` uses WebGL2 above 2,000 vertices, unless WebGL2 is missing or the GPU is a software renderer (SwiftShader, llvmpipe and others are detected through `WEBGL_debug_renderer_info`). In those cases the 2D path is used.

**WebGL2 (`glgraph.js`).**
- Vertex positions live in an RG32F texture that the shaders read by index.
- All edges are one `LINES` call and all vertices one `POINTS` call.
- Animation uploads n float pairs per frame, not 4m edge endpoints.
- Per-vertex and per-edge RGBA colours and per-vertex sizes are attributes.
- Redraws happen only when a key (generation, layout, colours, view) changes.

**Canvas 2D.**
- Up to 15,000 edges are drawn directly every frame.
- Above that, when the view is still, the edges are painted once into an offscreen layer keyed by size, view, generation, layout, edge mode, opacity and focus, and the layer is blitted. While the view moves, a strided subset is drawn instead.
- Vertices are batched as one path per colour: circles, or squares above 3,000 vertices.
- Hit testing is a linear scan with per-vertex radii.

**Labels** (`paintLabels`) use greedy placement on an 8 px occupancy grid, trying four positions per label. Label widths are cached per generation.

**Directions view.** It reuses the original app's WebGL plasma and bolt shaders (`GPU`, `FS`, `PFX`, `PT`) to animate the unit directions.

## Charts (`charts.js`)

`new Charts.Chart(el, options)` draws SVG charts:

- kinds: columns, lines and dots, on linear or log axes;
- formatted ticks and reference lines;
- one shared tooltip: per bar, a crosshair on lines, or the nearest point;
- keyboard stepping, and a legend for two or more series;
- a table view with CSV copy;
- all text set through `textContent`.

Colours come from `SERIES`, the first 8 colours of `PAL`, which are checked for colour-blind separation on the dark panel. Magnitudes use the one-hue `ramp()`, where light means high. There are no dual axes. Charts are updated through `set(data)` and `setOptions(o)`, and `updateCharts` keys each chart on generation, mode and selection version.

## UI modules

| Tab | Module | Main functions |
|---|---|---|
| Graph | `app.js`, `graphux.js`, `channels.js` | `drawGraph`, `paintVertices`, `paintLabels`, `findVertex`, `selectWhere`, `selectIn`, `isolateSel`, `walkStep`, `drawOverlay`, `drawMinimap`, `exportView`, `computeDim`, `dimColours`, `drawGlyphs`, `renderGlyphKey`, `mapEveryChannel` |
| Directions | `app.js` + GFX | `step`, direction table, plasma renderer |
| Analysis | `app.js`, `graphux.js`, `channels.js` | `solve`, bounds buttons, `updateCharts`, `selCard`, `selSignature` |
| Import | `app.js` | file/paste/sample input, field table with roles and uses, chain controls, `setRole`, build |
| Data fields | `datafields.js`, `channels.js` | `analyseFields`, `drawHeat`, `pairView`, `contradictionsFor`, `markContradictions`, `automagic`, `drawFieldSignatures`, `glyphFromFields` |
| Datasets | `app.js` | `datasetTable`, Benchmark all, benchmark chart |
| Proof | `app.js` | proof pipeline with live SAT chart |
| Layouts | `layouts.js` | `PROJ_BASE` catalogue, `mainThreadLayout`, `alignLayout`, `drawPane`, compare mode, quality table, gallery |
| Field lab | `app.js` | exact calculator over the current field, extension tower |
| Code map | `codemap.js` | static function and call analysis of the app's own sources or any `.js` files |

Tabs are ARIA tablists, and the URL hash names the open tab. `show(tab)` lazily initialises the views that need it (`fieldsTab`, `selCard`, chart sizing).

## Links and saved settings

- **View link:** `index.html#<Tab>?preset=<dataset>&layout=<key>&colour=<mode>&edges=<mode>&size=<field>&pin=<index>&dim=<method>:<features>&glyph=<star|rose>&gf=<field|field|…>`.
  - `parseHash()` reads it at startup and on `hashchange`.
  - `applyLink()` applies it after the graph is built, through `S.pendingLink`.
  - Imported data is not part of a link, so a link without a dataset says so when copied.
- **Settings:** `localStorage['udfe.settings.v1']` holds vertex size, edge opacity, labels, renderer, effects, edge mode, size field, focus depth, layout options, the dimension method and features, and the glyph mode and fields.
  - Reads and writes are wrapped in try/catch, so storage that is unavailable or empty never breaks the page.

## Limits

| Area | Limit |
|---|---|
| Number field | ≤ 5 generators (degree 32), square-free, 2…9999, multiplicatively independent |
| Construction | 100,000 points per script |
| Import | 60,000 vertices / 600,000 edges after reduction |
| Graph view | WebGL2 tested to 60,000 vertices; selection rings drawn up to 8,000 selected |
| Auto spectrum | n ≤ 3,000 |
| Hoffman (dense) | n ≤ 1,600, Lanczos above |
| Lovász ϑ | n ≤ 150 |
| Fractional χ | n ≤ 200 |
| Layouts | no limit: PCA, random, MDS (landmark above 2,500), landmark MDS, spectral, diffusion, UMAP; stress 2,500; Kamada–Kawai 1,000; Sammon 1,500; kernel PCA 2,500; Isomap 6,000; LLE 1,500; t-SNE 20,000 |
| Field analysis | up to 48 fields per run (identifiers left out), 1,022 categories per field |
| Glyphs | 2,500 drawn at once, 12 fields, 15 categories per axis (+ other) |
| Dimensions | each method's layout limit above; methods with a limit fall back to PCA above it |

## Testing

| Test | Checks |
|---|---|
| `test/ingest.mjs` | all 16 example files parse to the expected vertex and edge counts; writes `test/fixtures/` |
| `test/datasets.mjs` | every dataset builds; de Grey counts (Sa 397/1974, Y 791/3938, G 1581/7877); χ with the page's SAT solver |
| `test/chi_check.py` | each exact χ cross-checked with python-sat |
| `test/bounds.mjs` | ϑ and χf on graphs with known values; writes CNF and DRAT proofs |
| `test/drat_check.py` | independent RUP check of the DRAT proofs |
| `test/embed.mjs` | PCA exactness, eigenvalue multiplicities, grid layouts, monotone optimisers, conjugate drawings, Barnes–Hut agreement |
| `test/fields.mjs` | dependencies, chance correction, contradictions, multi-field chains |
| `test/browser.py`, `test/ui.py` | headless Chromium end-to-end, large inputs from `test/generate_big.py` |
| `test/channels.py` | dimensions → colour, size and queries; glyph values, key, tooltip, inspector and export; selection and field signatures; links; the outlier score against brute force |
| `test/proof.py` | the Proof tab end to end (about 2 minutes) |

The Node tests load the library sources directly through `test/lib.mjs`, the same code the page and workers run.

**CI** (`.github/workflows/test.yml`) runs on every push to `main` and on every pull request, in two jobs:

1. `engine`:
   - `python3 build.py && git diff --exit-code -- index.html` fails the run when the committed page is not the build of `src/`;
   - every Node test;
   - the python-sat and RUP cross-checks.
2. `browser` (after `engine`): Playwright Chromium runs `browser.py` on generated inputs of up to about 50,000 vertices, then `ui.py` and `channels.py`.

**Hosting.** GitHub Pages serves the repository root of `main` (legacy build, `.nojekyll`), so the committed `index.html` is the live app. Each release also attaches `index.html` as an asset.

## Extending

**A dataset.** Add an entry to `datasets.js`:
- a unit-distance dataset is `[name, note, script]` in the `unit` list;
- an abstract one is `[name, note, make]` in the `abstract` list, where `make()` returns `{vertices, edges}`.

Put `N v` and `χ=K` in the note so the Datasets table can show the size and χ before benchmarking. Then add the expected counts to `test/datasets.mjs`.

**A layout method.**
1. Implement it in `embed.js`, returning `{pos, info}`, and register it in `METHODS` with its size limit.
2. Add `[key, label, group, description]` to `PROJ_BASE` in `layouts.js`, and its parameters to `PARAMS` and `LOPT`.
3. The `project` worker route, quality scoring, alignment and the gallery pick it up automatically.

**An import format.** Add a sniffer and parser in `ingest.js` that returns tables of records; profiling, roles and building are format-independent. Add a generator to `samples.js` and the expected counts to `test/ingest.mjs`.

**A colour mode.**
1. Add an `<option>` to `#cmode` in `page.html`.
2. Handle it in `colours()` in `app.js`, returning per-vertex colours and legend groups.
3. Include whatever it depends on in the colour cache key.

**A worker command.** Add a `cmd === '…'` branch in `workers.js` that posts `progress` and ends with a terminal type. Call it with `job(name, {cmd, ...}, on)`, and add a readable name to `JOBNAME`.

**A field query field.** `vertexFields()` in `layouts.js` lists every per-vertex field. Anything added there becomes available to queries, Size by, field dimensions, the Data fields vertex source and Copy CSV.

## Conventions

- **No `innerHTML` with data.** Every user- or file-derived string goes in through `textContent` or attribute setters (`grep -c innerHTML src/*.js` is 0).
- **Determinism.** Seeds go through `rng(seed)`; randomness is never taken from `Math.random()` in an engine.
- **Units and formatting.** Thousands separators come from `I()`. Durations and sizes are formatted with `Charts.fmt`.
- **Palette.** `PAL[0..7]` is categorical, in a fixed order, and never cycled; categories beyond the eighth fold into "other". `ramp()` is sequential. Status colours are reserved.
- **Errors.** Workers post `{type:'error', m}`, and the page shows a toast. Unexpected exceptions are caught globally and shown once.
