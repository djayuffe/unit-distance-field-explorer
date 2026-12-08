import { zero, one, fromRational, fromBasis, add, sub, mul, div, scale, evaluate, format } from './field.js';

// ── Field: Q(√2, √3, √5, √11) ───────────────────────────────────────────────
// Full 16-dimensional field.  field.js PRIMES=[2,3,5,11]:
//   idx 1  = √2          idx 2  = √3          idx 4  = √5
//   idx 8  = √11         idx 3  = √6          idx 5  = √10
//   idx 6  = √15         idx 9  = √22         idx 10 = √33
//   idx 12 = √55         idx 7  = √30         idx 11 = √66
//   idx 13 = √110        idx 14 = √165        idx 15 = √330

// Pythagorean parametrisation: for t in field,
//   x = (1−t²)/(1+t²),  y = 2t/(1+t²)   →  x²+y²=1  exactly.
function unitFromT(t) {
  const t2 = mul(t, t);
  const one_ = one();
  const numX = sub(one_, t2);
  const denom = add(one_, t2);
  const x = div(numX, denom);
  const y = div(scale(t, 2), denom);
  return { x, y, xVal: evaluate(x), yVal: evaluate(y) };
}

// ── t-values in Q(√3, √5, √11) ───────────────────────────────────────────────
const T_VALUES = [
  // ── NEW: √2 generator — pure and composed ───────────────────────────────────
  { name: '√2',             moser: false, t: () => fromBasis(1, 1) },
  { name: '1/√2',           moser: false, t: () => fromBasis(1, 0.5) },
  { name: '√2/2',           moser: false, t: () => fromBasis(1, 0.5) },
  { name: '(√2−1)',         moser: false, t: () => add(fromBasis(1, 1), fromRational(-1)) },
  { name: '(√2+1)',         moser: false, t: () => add(fromBasis(1, 1), fromRational(1)) },
  { name: '√6',             moser: false, t: () => fromBasis(3, 1) },
  { name: '√6/2',           moser: false, t: () => fromBasis(3, 0.5) },
  { name: '1/√6',           moser: false, t: () => fromBasis(3, 1/6) },
  { name: '√10',            moser: false, t: () => fromBasis(5, 1) },
  { name: '√10/4',          moser: false, t: () => fromBasis(5, 0.25) },
  { name: '1/√10',          moser: false, t: () => fromBasis(5, 1/10) },
  { name: '√22',            moser: false, t: () => fromBasis(9, 1) },
  { name: '√22/4',          moser: false, t: () => fromBasis(9, 0.25) },
  { name: '1/√22',          moser: false, t: () => fromBasis(9, 1/22) },
  { name: '(√2+√3)/2',      moser: true,  t: () => add(fromBasis(1, 0.5), fromBasis(2, 0.5)) },
  { name: '(√2−√3)/2',      moser: true,  t: () => add(fromBasis(1, 0.5), fromBasis(2,-0.5)) },
  { name: '(√2+√5)/2',      moser: false, t: () => add(fromBasis(1, 0.5), fromBasis(4, 0.5)) },
  { name: '(√2+√11)/4',     moser: false, t: () => add(fromBasis(1, 0.25), fromBasis(8, 0.25)) },
  { name: '(√6+√2)/4',      moser: true,  t: () => add(fromBasis(3, 0.25), fromBasis(1, 0.25)) },
  { name: '(√6−√2)/4',      moser: true,  t: () => add(fromBasis(3, 0.25), fromBasis(1,-0.25)) },
  { name: '√6/√11',         moser: false, t: () => div(fromBasis(3,1), fromBasis(8,1)) },
  { name: '√10/√3',         moser: false, t: () => div(fromBasis(5,1), fromBasis(2,1)) },
  { name: '(√2+√3+√5)/4',   moser: true,  t: () => add(add(fromBasis(1,0.25), fromBasis(2,0.25)), fromBasis(4,0.25)) },
  { name: '(√2+√3+√11)/4',  moser: true,  t: () => add(add(fromBasis(1,0.25), fromBasis(2,0.25)), fromBasis(8,0.25)) },
  { name: '(√2+√5+√11)/4',  moser: false, t: () => add(add(fromBasis(1,0.25), fromBasis(4,0.25)), fromBasis(8,0.25)) },
  { name: '√2/(√5+1)',       moser: false, t: () => div(fromBasis(1,1), add(fromBasis(4,1), fromRational(1))) },
  { name: '√2/(√11+3)',      moser: false, t: () => div(fromBasis(1,1), add(fromBasis(8,1), fromRational(3))) },
  { name: '(√2·√11−√3)/4',  moser: true,  t: () => add(fromBasis(9,0.25), fromBasis(2,-0.25)) },
  { name: '(√6+√5)/4',      moser: false, t: () => add(fromBasis(3,0.25), fromBasis(4,0.25)) },
  { name: '√30/4',           moser: false, t: () => fromBasis(7, 0.25) },
  { name: '1/√30',           moser: false, t: () => fromBasis(7, 1/30) },
  { name: '√66/8',           moser: false, t: () => fromBasis(11, 0.125) },
  { name: '√110/8',          moser: false, t: () => fromBasis(13, 0.125) },
  { name: '√330/8',          moser: false, t: () => fromBasis(15, 0.125) },
  { name: '(√2−1)/√3',       moser: true,  t: () => div(add(fromBasis(1,1),fromRational(-1)), fromBasis(2,1)) },
  { name: '(√2+1)/√5',       moser: false, t: () => div(add(fromBasis(1,1),fromRational(1)), fromBasis(4,1)) },

  // ── Original Q(√3,√11) directions ──────────────────────────────────────────
  { name: '1',              moser: false, t: () => one() },
  { name: '√3',             moser: true,  t: () => fromBasis(2, 1) },
  { name: '1/√3',           moser: true,  t: () => fromBasis(2, 1/3) },
  { name: '√11',            moser: false, t: () => fromBasis(8, 1) },
  { name: '1/√11',          moser: false, t: () => fromBasis(8, 1/11) },
  { name: '√3/2',           moser: true,  t: () => fromBasis(2, 0.5) },
  { name: '2/√3',           moser: true,  t: () => fromBasis(2, 2/3) },
  { name: '(√3−1)/2',       moser: true,  t: () => add(fromBasis(2,0.5), fromRational(-0.5)) },
  { name: '(√3+1)/2',       moser: true,  t: () => add(fromBasis(2,0.5), fromRational(0.5)) },
  { name: '(√11−3)/2',      moser: false, t: () => add(fromBasis(8,0.5), fromRational(-1.5)) },
  { name: '(√11+1)/4',      moser: false, t: () => add(fromBasis(8,0.25), fromRational(0.25)) },
  { name: '√33',            moser: false, t: () => fromBasis(10, 1) },
  { name: '√33/4',          moser: false, t: () => fromBasis(10, 0.25) },
  { name: '1/√33',          moser: false, t: () => fromBasis(10, 1/33) },
  { name: '(√11−√3)/2',     moser: true,  t: () => add(fromBasis(8, 0.5), fromBasis(2,-0.5)) },
  { name: '(√11+√3)/4',     moser: true,  t: () => add(fromBasis(8, 0.25), fromBasis(2, 0.25)) },
  { name: '3/√11',          moser: false, t: () => fromBasis(8, 3/11) },
  { name: '(3√3−√11)/2',    moser: true,  t: () => add(fromBasis(2, 1.5), fromBasis(8,-0.5)) },
  { name: '√33/3',          moser: false, t: () => fromBasis(10, 1/3) },
  { name: '√3/(√11+2)',     moser: false, t: () => {
      const num = fromBasis(2, 1);
      const den = add(fromBasis(8, 1), fromRational(2));
      return div(num, den);
    }
  },
  { name: '√11/(√3+2)',     moser: false, t: () => {
      const num = fromBasis(8, 1);
      const den = add(fromBasis(2, 1), fromRational(2));
      return div(num, den);
    }
  },
  { name: '(√33−1)/4',      moser: false, t: () => add(fromBasis(10, 0.25), fromRational(-0.25)) },
  { name: '(2√3−1)/√11',    moser: true,  t: () => {
      const num = add(fromBasis(2, 2), fromRational(-1));
      return div(num, fromBasis(8, 1));
    }
  },
  { name: '(√11−2)/√3',     moser: true,  t: () => {
      const num = add(fromBasis(8, 1), fromRational(-2));
      return div(num, fromBasis(2, 1));
    }
  },

  // ── NEW: √5 generator — pure and composed ──────────────────────────────────
  { name: '√5',             moser: false, t: () => fromBasis(4, 1) },
  { name: '1/√5',           moser: false, t: () => fromBasis(4, 1/5) },
  { name: '√5/2',           moser: false, t: () => fromBasis(4, 0.5) },
  { name: '2/√5',           moser: false, t: () => fromBasis(4, 2/5) },
  { name: '(√5−1)/2',       moser: false, t: () => add(fromBasis(4, 0.5), fromRational(-0.5)) },
  { name: '(√5+1)/2',       moser: false, t: () => add(fromBasis(4, 0.5), fromRational(0.5)) },

  // ── NEW: √15 = √3·√5 ────────────────────────────────────────────────────────
  { name: '√15',            moser: false, t: () => fromBasis(6, 1) },
  { name: '√15/4',          moser: false, t: () => fromBasis(6, 0.25) },
  { name: '1/√15',          moser: false, t: () => fromBasis(6, 1/15) },
  { name: '(√15−√3)/2',     moser: true,  t: () => add(fromBasis(6, 0.5), fromBasis(2,-0.5)) },
  { name: '(√15+√3)/4',     moser: true,  t: () => add(fromBasis(6, 0.25), fromBasis(2, 0.25)) },
  { name: '(√15−1)/4',      moser: false, t: () => add(fromBasis(6, 0.25), fromRational(-0.25)) },
  { name: '√15/(√11+1)',    moser: false, t: () => {
      const num = fromBasis(6, 1);
      const den = add(fromBasis(8, 1), fromRational(1));
      return div(num, den);
    }
  },

  // ── NEW: √55 = √5·√11 ───────────────────────────────────────────────────────
  { name: '√55',            moser: false, t: () => fromBasis(12, 1) },
  { name: '√55/4',          moser: false, t: () => fromBasis(12, 0.25) },
  { name: '1/√55',          moser: false, t: () => fromBasis(12, 1/55) },
  { name: '(√55−√5)/4',     moser: false, t: () => add(fromBasis(12, 0.25), fromBasis(4,-0.25)) },
  { name: '(√55+√3)/4',     moser: true,  t: () => add(fromBasis(12, 0.25), fromBasis(2, 0.25)) },
  { name: '√5/(√11+2)',     moser: false, t: () => {
      const num = fromBasis(4, 1);
      const den = add(fromBasis(8, 1), fromRational(2));
      return div(num, den);
    }
  },
  { name: '√11/(√5+2)',     moser: false, t: () => {
      const num = fromBasis(8, 1);
      const den = add(fromBasis(4, 1), fromRational(2));
      return div(num, den);
    }
  },

  // ── NEW: √165 = √3·√5·√11 ───────────────────────────────────────────────────
  { name: '√165',           moser: false, t: () => fromBasis(14, 1) },
  { name: '√165/4',         moser: false, t: () => fromBasis(14, 0.25) },
  { name: '1/√165',         moser: false, t: () => fromBasis(14, 1/165) },
  { name: '(√165−√15)/4',   moser: false, t: () => add(fromBasis(14, 0.25), fromBasis(6,-0.25)) },
  { name: '(√165−√33)/4',   moser: false, t: () => add(fromBasis(14, 0.25), fromBasis(10,-0.25)) },
  { name: '(√165+√55)/8',   moser: false, t: () => add(fromBasis(14, 0.125), fromBasis(12, 0.125)) },

  // ── Cross-generator coupled t-values ────────────────────────────────────────
  { name: '(√5+√3)/2',      moser: true,  t: () => add(fromBasis(4, 0.5), fromBasis(2, 0.5)) },
  { name: '(√5−√3)/2',      moser: true,  t: () => add(fromBasis(4, 0.5), fromBasis(2,-0.5)) },
  { name: '(√11+√5)/4',     moser: false, t: () => add(fromBasis(8, 0.25), fromBasis(4, 0.25)) },
  { name: '(√11−√5)/4',     moser: false, t: () => add(fromBasis(8, 0.25), fromBasis(4,-0.25)) },
  { name: '(2√5−1)/√11',    moser: false, t: () => div(add(fromBasis(4, 2), fromRational(-1)), fromBasis(8, 1)) },
  { name: '(√11−2)/√5',     moser: false, t: () => div(add(fromBasis(8, 1), fromRational(-2)), fromBasis(4, 1)) },
  { name: '(√5·√3)/√11',    moser: false, t: () => div(fromBasis(6, 1), fromBasis(8, 1)) },
  { name: '(√3+√5+√11)/4',  moser: true,  t: () => add(add(fromBasis(2, 0.25), fromBasis(4, 0.25)), fromBasis(8, 0.25)) },
  { name: '(√2+√3+√5+√11)/4', moser: true, t: () => add(add(add(fromBasis(1,0.25), fromBasis(2,0.25)), fromBasis(4,0.25)), fromBasis(8,0.25)) },
  { name: '(√6+√10)/4',     moser: false, t: () => add(fromBasis(3, 0.25), fromBasis(5, 0.25)) },
  { name: '(√22+√2)/4',     moser: false, t: () => add(fromBasis(9, 0.25), fromBasis(1, 0.25)) },
  { name: '(√33+√2)/4',     moser: true,  t: () => add(fromBasis(10, 0.25), fromBasis(1, 0.25)) },
  { name: '(√55+√2)/8',     moser: false, t: () => add(fromBasis(12, 0.125), fromBasis(1, 0.125)) },
  { name: '√6/(√5+1)',      moser: false, t: () => div(fromBasis(3,1), add(fromBasis(4,1), fromRational(1))) },
  { name: '√10/(√3+1)',     moser: false, t: () => div(fromBasis(5,1), add(fromBasis(2,1), fromRational(1))) },
  { name: '√22/(√5+2)',     moser: false, t: () => div(fromBasis(9,1), add(fromBasis(4,1), fromRational(2))) },
  { name: '(√2·√5−√3)/2',  moser: true,  t: () => add(fromBasis(5, 0.5), fromBasis(2,-0.5)) },
  { name: '(√2·√3+√5)/4',  moser: true,  t: () => add(fromBasis(3, 0.25), fromBasis(4, 0.25)) },
  { name: '(√2·√11−√5)/4', moser: false, t: () => add(fromBasis(9, 0.25), fromBasis(4,-0.25)) },
];

export function generateDirections() {
  return T_VALUES.map(({ name, moser, t }) => {
    try {
      const tVal = t();
      const dir = unitFromT(tVal);
      const angle = Math.atan2(dir.yVal, dir.xVal);
      return {
        name,
        moser,
        tLabel: name,
        xLabel: format(dir.x),
        yLabel: format(dir.y),
        xVal: dir.xVal,
        yVal: dir.yVal,
        angle,
        _xField: dir.x,  // exact 16-dim field element
        _yField: dir.y,  // exact 16-dim field element
        valid: isFinite(dir.xVal) && isFinite(dir.yVal),
      };
    } catch (e) {
      return null;
    }
  }).filter(d => d && d.valid);
}

// Couple directions: pair by angular adjacency (sorted by angle)
// Mark pairs where both are Moser-spindle relevant
export function coupleDirections(dirs) {
  const sorted = [...dirs].sort((a, b) => a.angle - b.angle);
  const pairs = [];
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const b = sorted[(i + 1) % sorted.length];
    const angleDiff = Math.abs(b.angle - a.angle);
    pairs.push({ a, b, angleDiff, moser: a.moser && b.moser });
  }
  return { sorted, pairs };
}

// ── BFS unit-distance graph expansion ────────────────────────────────────────
// Given seed points, find all points at unit distance from pairs of seeds.
// Two unit circles centered at P and Q intersect iff |PQ| ≤ 2.
// Intersection points: for centers (px,py),(qx,qy) with |PQ|=d,
//   midpoint M + perpendicular offset h = sqrt(1 - (d/2)^2)
// ── Exact field representation of unit-circle points ─────────────────────────
// Each point stores its 16-dim x-field-vec and 16-dim y-field-vec
// for true algebraic PCA/spectral analysis
function makeFieldVec(xCoeffs, yCoeffs) {
  // Returns a Float64Array of length 32: [x0..x15, y0..y15]
  const v = new Float64Array(32);
  if (xCoeffs) for (let i = 0; i < 16; i++) v[i] = xCoeffs[i] ?? 0;
  if (yCoeffs) for (let i = 0; i < 16; i++) v[i + 16] = yCoeffs[i] ?? 0;
  return v;
}

export function expandUnitGraph(dirs, maxVerts = 400, maxRounds = 2) {
  const EPS = 1e-7;
  const pts = [];
  const keySet = new Set();

  function ptKey(x, y) { return `${x.toFixed(7)},${y.toFixed(7)}`; }

  function addPt(x, y, moser = false, label = '', fieldVec = null) {
    if (!isFinite(x) || !isFinite(y)) return -1;
    const k = ptKey(x, y);
    if (keySet.has(k)) {
      return pts.findIndex(p => Math.abs(p.x - x) < EPS && Math.abs(p.y - y) < EPS);
    }
    if (pts.length >= maxVerts) return -1;
    keySet.add(k);
    // Synthesize field vec from float coords if not provided
    const fv = fieldVec ?? makeFieldVec(null, null);
    if (!fieldVec) { fv[0] = x; fv[16] = y; } // rational approximation
    pts.push({ x, y, moser, label, fieldVec: fv });
    return pts.length - 1;
  }

  // Seed: direction unit vectors and their negatives, plus origin
  const originVec = new Float64Array(32); // zero vector
  addPt(0, 0, false, 'O', originVec);
  for (const d of dirs) {
    // Build exact 32-dim field vector from field elements
    const fv = makeFieldVec(d._xField, d._yField);
    const fvN = makeFieldVec(d._xField?.map(v => -v), d._yField?.map(v => -v));
    addPt(d.xVal, d.yVal, d.moser, d.name, fv);
    addPt(-d.xVal, -d.yVal, d.moser, '-' + d.name, fvN);
  }

  const edges = new Set();
  function edgeKey(i, j) { return i < j ? `${i},${j}` : `${j},${i}`; }

  function checkEdge(i, j) {
    if (i === j) return;
    const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y;
    if (Math.abs(dx * dx + dy * dy - 1) < EPS) {
      edges.add(edgeKey(i, j));
    }
  }

  // BFS rounds: intersect all pairs of current points
  for (let round = 0; round < maxRounds; round++) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        checkEdge(i, j);
        if (pts.length >= maxVerts) continue;
        const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 4 + EPS || d2 < EPS) continue;
        // intersection points of two unit circles
        const d = Math.sqrt(d2);
        const a = d / 2;
        const h = Math.sqrt(Math.max(0, 1 - a * a));
        const mx = (pts[i].x + pts[j].x) / 2;
        const my = (pts[i].y + pts[j].y) / 2;
        const px = -dy / d * h, py = dx / d * h;
        const isM = pts[i].moser && pts[j].moser;
        addPt(mx + px, my + py, isM, `∩${i},${j}+`);
        addPt(mx - px, my - py, isM, `∩${i},${j}-`);
      }
    }
  }

  // Final edge pass on all points
  const nn = pts.length;
  for (let i = 0; i < nn; i++) for (let j = i + 1; j < nn; j++) checkEdge(i, j);

  const edgeList = [...edges].map(k => k.split(',').map(Number));
  return { vertices: pts, edges: edgeList };
}

// ── Backtracking k-colorability check (for small graphs) ─────────────────────
export function canColor(vertices, edges, k, timeoutMs = 800) {
  const n = vertices.length;
  if (n === 0) return { ok: true, coloring: {} };
  const adj = Array.from({ length: n }, () => []);
  for (const [i, j] of edges) { adj[i].push(j); adj[j].push(i); }
  const color = new Int8Array(n).fill(-1);
  const t0 = performance.now();
  function bt(v) {
    if (performance.now() - t0 > timeoutMs) return null; // timeout
    if (v === n) return true;
    const forbidden = new Set(adj[v].map(u => color[u]).filter(c => c >= 0));
    for (let c = 0; c < k; c++) {
      if (forbidden.has(c)) continue;
      color[v] = c;
      const r = bt(v + 1);
      if (r === true) return true;
      if (r === null) return null;
      color[v] = -1;
    }
    return false;
  }
  const result = bt(0);
  if (result === true) {
    const coloring = {};
    for (let i = 0; i < n; i++) coloring[i] = color[i];
    return { ok: true, coloring, timedOut: false };
  }
  return { ok: result === false ? false : null, coloring: null, timedOut: result === null };
}