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
  - inputs that are too large are reduced by k-core, largest component or a breadth-first sample, up to 60,000 vertices and 600,000 edges.
- **Views.** 26 layouts (projections that are too slow for a given size are skipped), colouring by solver result, degree, component, distance or any imported field, a searchable vertex table, Back to the previous graph, GPU unit-direction view, field calculator, and a call-graph map of the source.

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
                  sat, bounds, datasets, ingest, samples, workers, app, codemap, page.html (template)
original/         the original Q(√2,√3,√5,√11) explorer this grew out of; layout and shader code is reused
test/             tests and fixtures
```

## Notes

- One point of de Grey's set S, (1/2, √11/6), was recovered by search because the available paper text was garbled. With it, Sa, Y and G have exactly the published vertex and edge counts (397/1974, 791/3938, 1581/7877).
- The unit length for float point data defaults to 1. "auto" estimates it and lists the other candidate lengths; on some constructions (de Grey G) it picks the wrong one.
- References: A. D. N. J. de Grey, *The chromatic number of the plane is at least 5*, arXiv:1804.02385.
