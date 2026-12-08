import {PROJECTIONS as LAYOUT_MODES} from './projections.js';
import { generateDirections, coupleDirections, expandUnitGraph, canColor } from './directions.js';
import { spectralLayout, mdsLayout, forceLayout, pcaLayout, normalizeLayout, LiveForce, lovaszTheta } from './dimreduce.js';
// Re-export reference so we can read _lastVar static property
const _pcaLayout = pcaLayout;

// ── Low-level graph invariants ────────────────────────────────────────────────
function computeDiameter(adjList, n, limit = 100) {
  const sample = Math.min(n, limit);
  let diam = 0;
  for (let s = 0; s < sample; s++) {
    const dist = new Int32Array(n).fill(-1);
    dist[s] = 0; const q = [s];
    for (let qi = 0; qi < q.length; qi++) {
      for (const nb of adjList[q[qi]]) {
        if (dist[nb] === -1) { dist[nb] = dist[q[qi]] + 1; q.push(nb); }
      }
    }
    for (let i = 0; i < n; i++) if (dist[i] > diam) diam = dist[i];
  }
  return diam;
}

function computeClique(adjList, n) {
  // Greedy max clique via Bron–Kerbosch with pivot (limited to n≤200)
  const nn = Math.min(n, 200);
  let best = 1;
  function bk(R, P, X) {
    if (P.length === 0 && X.length === 0) { if (R.length > best) best = R.length; return; }
    if (R.length + P.length <= best) return; // pruning
    // choose pivot with max connections to P
    let pivot = P[0] ?? X[0];
    let pivMax = -1;
    for (const u of [...P, ...X]) {
      const cnt = P.filter(v => adjList[u].includes(v)).length;
      if (cnt > pivMax) { pivMax = cnt; pivot = u; }
    }
    const branch = P.filter(v => !adjList[pivot].includes(v));
    for (const v of branch) {
      const nbrs = new Set(adjList[v]);
      bk([...R, v], P.filter(u => nbrs.has(u)), X.filter(u => nbrs.has(u)));
      P = P.filter(u => u !== v); X = [...X, v];
    }
  }
  const P = Array.from({ length: nn }, (_, i) => i);
  bk([], P, []);
  return best;
}

function computeClusteringCoeff(adjList, n) {
  let sum = 0, cnt = 0;
  const limit = Math.min(n, 150);
  for (let v = 0; v < limit; v++) {
    const nb = adjList[v];
    const deg = nb.length;
    if (deg < 2) continue;
    const nbSet = new Set(nb);
    let triangles = 0;
    for (let i = 0; i < nb.length; i++)
      for (let j = i + 1; j < nb.length; j++)
        if (adjList[nb[i]].includes(nb[j])) triangles++;
    sum += (2 * triangles) / (deg * (deg - 1));
    cnt++;
  }
  return cnt ? (sum / cnt).toFixed(3) : '—';
}

function computeOddGirth(adjList, n) {
  // Shortest odd cycle
  const limit = Math.min(n, 80);
  let best = Infinity;
  for (let s = 0; s < limit && best > 3; s++) {
    const dist = new Int32Array(n).fill(-1);
    const color = new Int32Array(n).fill(-1);
    dist[s] = 0; color[s] = 0;
    const q = [s];
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      for (const v of adjList[u]) {
        if (dist[v] === -1) {
          dist[v] = dist[u] + 1; color[v] = 1 - color[u]; q.push(v);
        } else if (color[v] === color[u]) {
          const cycle = dist[u] + dist[v] + 1;
          if (cycle < best && cycle % 2 === 1) best = cycle;
        }
      }
    }
  }
  return best === Infinity ? '∞' : best;
}

// ── Moser spindle: exact unit-distance coordinates ────────────────────────────
const MOSER_VERTS = (() => {
  const cos60 = 0.5, sin60 = Math.sqrt(3)/2;
  const A = [0, 0], B = [1, 0], C = [cos60, sin60];
  function intersect(P, Q, side=1) {
    const mx=(P[0]+Q[0])/2, my=(P[1]+Q[1])/2;
    const dx=Q[0]-P[0], dy=Q[1]-P[1], dd=Math.sqrt(dx*dx+dy*dy);
    const h=Math.sqrt(Math.max(0,1-dd*dd/4));
    const px=-dy/dd*h, py=dx/dd*h;
    return [mx+side*px, my+side*py];
  }
  const D = intersect(B, C, 1);
  const E = intersect(A, D, 1);
  const F = intersect(D, E, -1);
  const G = intersect(A, F, -1);
  return [A,B,C,D,E,F,G];
})();
const MOSER_EDGES = [[0,1],[0,2],[1,2],[1,3],[2,4],[3,4],[3,5],[4,5],[0,6],[5,6],[2,3]];
const MOSER_COLORS = [0,1,2,3,0,1,3];

const CHR_COLORS = ['#d62728','#1f77b4','#2ca02c','#ff7f0e','#9467bd','#8c564b'];
const COLOR_NAMES = ['Red','Blue','Green','Orange','Purple','Brown'];



// ── Trim graph to first n vertices (and their induced edges) ─────────────────
function trimGraph({ vertices, edges }, n) {
  const vv = vertices.slice(0, n);
  const ee = edges.filter(([i, j]) => i < n && j < n);
  return { vertices: vv, edges: ee };
}

// ── DSATUR coloring (Brélaz 1979) — provably better chromatic estimates ───────
// Vertices are colored in order of decreasing "saturation" (number of distinct
// neighbor colors), with degree as tie-breaker. Produces tighter χ upper bounds
// than simple greedy, and often finds the true χ for small graphs.
function greedyColor({ vertices, edges }) {
  const n = vertices.length;
  if (!n) return {};
  const adj = Array.from({ length: n }, () => new Set());
  for (const [i, j] of edges) { adj[i].add(j); adj[j].add(i); }

  const color = new Int32Array(n).fill(-1);
  // saturation[v] = number of distinct colors in N(v)
  const saturation = new Int32Array(n);
  // neighborColorSets[v] = Set of colors used by neighbors
  const nbColors = Array.from({ length: n }, () => new Set());
  const colored = new Uint8Array(n);

  for (let step = 0; step < n; step++) {
    // Pick uncolored vertex with max saturation; break ties by degree
    let best = -1, bestSat = -1, bestDeg = -1;
    for (let v = 0; v < n; v++) {
      if (colored[v]) continue;
      const s = saturation[v], d = adj[v].size;
      if (s > bestSat || (s === bestSat && d > bestDeg)) {
        best = v; bestSat = s; bestDeg = d;
      }
    }
    // Assign smallest available color
    let c = 0;
    while (nbColors[best].has(c)) c++;
    color[best] = c;
    colored[best] = 1;
    // Update saturation of uncolored neighbors
    for (const u of adj[best]) {
      if (!colored[u] && !nbColors[u].has(c)) {
        nbColors[u].add(c);
        saturation[u]++;
      }
    }
  }
  const result = {};
  for (let i = 0; i < n; i++) result[i] = color[i];
  return result;
}

// ── Canvas HUD helpers ────────────────────────────────────────────────────────
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, { fill = '#fafafa', stroke = '#e0e0e0', r = 5, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function badge(ctx, x, y, label, { bg = '#111', fg = '#fff', font = '9px Space Mono,monospace' } = {}) {
  ctx.font = font;
  const tw = ctx.measureText(label).width;
  const pw = tw + 10, ph = 16;
  ctx.fillStyle = bg;
  roundRect(ctx, x, y - ph * 0.7, pw, ph, 3);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 5, y + ph * 0.3);
  return pw + 4;
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

export class Visualizer {
  constructor(canvas, infoEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dirs = [];
    this.pairs = [];
    this.sorted = [];
    this.pairIdx = 0;
    this.animFrame = null;
    this.lastSwitch = 0;
    this.DWELL = 4000;
    this.autoCycle = true;
    this.progress = 0;
    this.moserCount = 0;
    this.layoutMode = 0;
    this._prevLayoutMode = 0;
    this._layoutTransStart = 0;
    this._layoutTransDur = 500;
    this._layoutTransFrom = null;
    this.layouts = {};
    this.layoutComputing = false;
    this.coloringMode = 0; // 0=greedy,1=4col,2=5col
    this._bindMove = this._onMouseMove.bind(this);
    this._bindKey = this._onKey.bind(this);
    this._bindClick = this._onCanvasClick.bind(this);
    this._touchStartX = 0;
    this._touchStartY = 0;
    canvas.addEventListener('click', this._bindClick);
    canvas.addEventListener('mousemove', this._bindMove);
    canvas.addEventListener('mouseleave', () => { this._hoverVert = -1; this._updateNeighborSet(this._selectedVert); });
    canvas.addEventListener('touchstart', (e) => {
      this._touchStartX = e.touches[0].clientX;
      this._touchStartY = e.touches[0].clientY;
    }, { passive: true });
    canvas.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - this._touchStartX;
      const dy = e.changedTouches[0].clientY - this._touchStartY;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 30) {
        if (dx < 0) this._nextPair();
        else this._prevPair();
      }
    }, { passive: true });
    window.addEventListener('keydown', this._bindKey);
    this._hoverVert = -1;
    this._selectedVert = -1;
    this._graphPosCache = null;
    this._neighborSet = new Set();
    this._adjList = null;
    this.fiveColorStatus = '…';
    this.fiveColorColoring = null;
    this.componentInfo = null;
    this._girth = null;
    this._indepNum = null;
    this._liveForce = null;
    this._particles = []; // edge particles
    this._lastParticleSpawn = 0;
  }

  _onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (!this._graphPosCache) { this._hoverVert = -1; return; }
    const { gcx, gcy, gr, pos } = this._graphPosCache;
    let best = -1, bestD = 14 * 14;
    for (let i = 0; i < pos.length; i++) {
      const vx = gcx + pos[i].x * gr * 0.9;
      const vy = gcy + pos[i].y * gr * 0.9;
      const d2 = (mx - vx) ** 2 + (my - vy) ** 2;
      if (d2 < bestD) { bestD = d2; best = i; }
    }
    if (best !== this._hoverVert) {
      this._hoverVert = best;
      this._updateNeighborSet(this._selectedVert >= 0 ? this._selectedVert : best);
    }
  }

  _updateNeighborSet(v) {
    this._neighborSet = new Set();
    if (v < 0 || !this._adjList) return;
    for (const u of (this._adjList[v] ?? [])) this._neighborSet.add(u);
  }

  _onCanvasClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const hit = (r) => r && mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;

    // Tab bar clicks
    if (this._tabRects) {
      for (let i = 0; i < this._tabRects.length; i++) {
        if (hit(this._tabRects[i])) { this._switchLayout(i); return; }
      }
    }
    // Auto-cycle toggle button
    if (hit(this._autoCycleRect)) { this.autoCycle = !this.autoCycle; return; }
    // Coloring mode button
    if (hit(this._colorModeRect)) { this._cycleColoringMode(); return; }
    // Prev/Next nav arrows
    if (hit(this._prevRect)) { this._prevPair(); return; }
    if (hit(this._nextRect)) { this._nextPair(); return; }
    // Graph vertex selection
    if (this._hoverVert >= 0) {
      this._selectedVert = (this._selectedVert === this._hoverVert) ? -1 : this._hoverVert;
      this._updateNeighborSet(this._selectedVert);
    }
  }

  _switchLayout(i) {
    if (!LAYOUT_MODES[i] || (i === this.layoutMode && !this.layoutError)) return;
    const cur = this._graphPosCache?.pos || this.layouts[LAYOUT_MODES[this.layoutMode].key];
    if (cur) this._layoutTransFrom = cur.map(p => ({ ...p }));
    this._prevLayoutMode = this.layoutMode;
    this.layoutMode = i;
    this._layoutTransStart = performance.now();
    const key = LAYOUT_MODES[i].key;
    this._projectionWorker?.terminate();
    clearTimeout(this._projectionTimeout);
    this.layoutComputing = false;
    this.layoutError = '';
    if (!this.layouts[key]) this._requestProjection(key);
  }

  _requestProjection(key) {
    this.layoutComputing = true;
    let worker;
    const fail = (message) => {
      if (worker && worker !== this._projectionWorker) return;
      worker?.terminate();this._projectionWorker = null;clearTimeout(this._projectionTimeout);
      this.layoutComputing = false;this.layoutError = message;
    };
    try {
      worker = this._projectionWorker = new Worker('./projection-worker.js', {type:'module'});
      worker.onmessage = ({data}) => {
        if (data.key !== key || worker !== this._projectionWorker) return;
        if (data.error) {fail(data.error);return;}
        this.layouts[key] = data.positions;
        this._layoutTransFrom = (this._graphPosCache?.pos || this.layouts.geometric).map(p=>({...p}));
        this._layoutTransStart = performance.now();
        this.layoutComputing = false;
        clearTimeout(this._projectionTimeout);worker.terminate();this._projectionWorker = null;
      };
      worker.onerror = () => fail('Projection unavailable; select again to retry');
      this._projectionTimeout = setTimeout(()=>fail('Projection timed out; select again to retry'),20000);
      worker.postMessage({key,vertices:this.graphData.vertices.slice(0,this._layoutN),edges:this._layoutEdges});
    } catch (e) { fail('Worker unavailable: '+e.message); }
  }

  _cycleColoringMode() {
    const modes = ['greedy', '4-col', '5-col'];
    this.coloringMode = (this.coloringMode + 1) % modes.length;
  }

  _onKey(e) {
    switch (e.key) {
      case 'ArrowRight': case 'l': this._nextPair(); break;
      case 'ArrowLeft': case 'h': this._prevPair(); break;
      case ' ': this.autoCycle = !this.autoCycle; break;
      case '1': case '2': case '3': case '4': case '5': case '6': case '7': {
        const idx = parseInt(e.key) - 1;
        if (idx < LAYOUT_MODES.length) this._switchLayout(idx);
        break;
      }
      case 'c': this._cycleColoringMode(); break;
      case 'Escape': this._selectedVert = -1; break;
    }
  }

  _nextPair() {
    this.pairIdx = (this.pairIdx + 1) % this.pairs.length;
    this.lastSwitch = performance.now();
    this.progress = 0;
  }

  _prevPair() {
    this.pairIdx = (this.pairIdx - 1 + this.pairs.length) % this.pairs.length;
    this.lastSwitch = performance.now();
    this.progress = 0;
  }

  load() {
    this.dirs = generateDirections();
    const { sorted, pairs } = coupleDirections(this.dirs);
    this.sorted = sorted;
    this.pairs = pairs;
    this.pairIdx = 0;
    this.moserCount = pairs.filter(p => p.moser).length;

    // Use BFS-expanded unit graph
    this.graphData = expandUnitGraph(this.dirs, 350, 2);
    this.coloring = greedyColor(this.graphData);
    const vals = Object.values(this.coloring);
    this.chrNum = vals.length ? Math.max(...vals) + 1 : 0;

    // Build adjacency list
    const nv = this.graphData.vertices.length;
    this._adjList = Array.from({ length: nv }, () => []);
    for (const [i, j] of this.graphData.edges) {
      this._adjList[i].push(j);
      this._adjList[j].push(i);
    }

    // Connected components
    this._computeComponents();

    // Additional graph invariants (async)
    setTimeout(() => { this._diameter = computeDiameter(this._adjList, nv, 80); }, 20);
    setTimeout(() => { this._clique = computeClique(this._adjList, nv); }, 60);
    setTimeout(() => { this._clustering = computeClusteringCoeff(this._adjList, nv); }, 80);
    setTimeout(() => { this._oddGirth = computeOddGirth(this._adjList, nv); }, 35);
    // Lovász theta on subgraph (bounded n for SDP cost)
    this._lovaszTheta = null;
    setTimeout(() => {
      const subN = Math.min(nv, 40);
      const subV = this.graphData.vertices.slice(0, subN);
      const subE = this.graphData.edges.filter(([i,j]) => i < subN && j < subN);
      this._lovaszTheta = lovaszTheta(subV, subE).toFixed(3);
    }, 200);

    // Async 4-color check (backtracking, small subgraph)
    this.fourColorStatus = 'checking…';
    this.fiveColorStatus = 'checking…';
    this.fourColorColoring = null;
    const sub80 = trimGraph(this.graphData, 80);
    const sub120 = trimGraph(this.graphData, 120);
    setTimeout(() => {
      const r4 = canColor(sub80.vertices, sub80.edges, 4, 1200);
      if (r4.timedOut) this.fourColorStatus = 'timeout (≤80v)';
      else if (r4.ok === true) { this.fourColorStatus = '4-col ✓'; this.fourColorColoring = r4.coloring; }
      else this.fourColorStatus = 'NOT 4-col!';
    }, 0);
    setTimeout(() => {
      const r5 = canColor(sub120.vertices, sub120.edges, 5, 1200);
      if (r5.timedOut) this.fiveColorStatus = 'timeout (≤120v)';
      else if (r5.ok === true) { this.fiveColorStatus = '5-col ✓'; this.fiveColorColoring = r5.coloring; }
      else this.fiveColorStatus = 'NOT 5-col!';
    }, 10);

    // Build degree map for histogram
    const degArr = new Array(this.graphData.vertices.length).fill(0);
    for (const [i, j] of this.graphData.edges) { degArr[i]++; degArr[j]++; }
    this._degArr = degArr;
    this._maxDeg = Math.max(0, ...degArr);
    this._avgDeg = degArr.length ? (degArr.reduce((a, b) => a + b, 0) / degArr.length).toFixed(1) : 0;

    // Girth (shortest cycle) — BFS per vertex up to limit
    setTimeout(() => { this._girth = computeGirth(this.graphData, 80); }, 30);
    // Independence number estimate (greedy)
    setTimeout(() => { this._indepNum = estimateIndependence(this.graphData); }, 40);

    // Precompute layouts async
    this._computeLayouts();
  }

  _computeLayouts() {
    const { graphData } = this;
    if (!graphData) return;
    const n = Math.min(graphData.vertices.length, 120);
    const verts = graphData.vertices.slice(0, n);
    const edges = graphData.edges.filter(([i, j]) => i < n && j < n);

    // Geometric: use actual coordinates
    this.layouts['geometric'] = normalizeLayout(verts.map(v => ({ x: v.x, y: v.y })));

    // Circular
    this.layouts['circular'] = verts.map((_, i) => ({
      x: Math.cos(2 * Math.PI * i / n - Math.PI / 2),
      y: Math.sin(2 * Math.PI * i / n - Math.PI / 2),
    }));

    // Numerical projections are computed on demand in a cancellable worker.
    // The force layout has its own fixed-timestep simulation.
    this.layouts.force = this.layouts.circular;

    // Spindle (gadget) layout: Moser verts clustered center, rest on ring
    setTimeout(() => {
      const spindle = verts.map((v, i) => {
        if (v.moser) {
          const a = (i * 2.399) % (2 * Math.PI);
          return { x: Math.cos(a) * 0.4, y: Math.sin(a) * 0.4 };
        }
        const a = (i / n) * 2 * Math.PI;
        return { x: Math.cos(a), y: Math.sin(a) };
      });
      this.layouts['spindle'] = spindle;
    }, 20);

    // Live force simulation
    this._liveForce = new LiveForce(verts, edges);
    // Warm up
    this._liveForce.step(120);

    this._layoutN = n;
    this._layoutEdges = edges;
  }

  start() {
    this.lastSwitch = performance.now();
    const loop = (t) => {
      this.update(t);
      this.draw(t);
      this.animFrame = requestAnimationFrame(loop);
    };
    this.animFrame = requestAnimationFrame(loop);
  }

  stop() {
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
  }

  _computeComponents() {
    const n = this.graphData.vertices.length;
    const visited = new Uint8Array(n);
    const comp = new Int32Array(n).fill(-1);
    let numComp = 0, maxCompSize = 0;
    for (let s = 0; s < n; s++) {
      if (visited[s]) continue;
      const q = [s]; visited[s] = 1; comp[s] = numComp;
      for (let qi = 0; qi < q.length; qi++) {
        for (const nb of this._adjList[q[qi]]) {
          if (!visited[nb]) { visited[nb] = 1; comp[nb] = numComp; q.push(nb); }
        }
      }
      maxCompSize = Math.max(maxCompSize, q.length);
      numComp++;
    }
    this._comp = comp;
    this.componentInfo = { numComp, maxCompSize };
  }

  update(t) {
    const dt = Math.min(100, Math.max(0, t - (this._simulationTime ?? t)));
    this._simulationTime = t;
    const elapsed = t - this.lastSwitch;
    this.progress = Math.min(elapsed / this.DWELL, 1);
    if (this.autoCycle && elapsed >= this.DWELL) {
      this.pairIdx = (this.pairIdx + 1) % this.pairs.length;
      this.lastSwitch = t;
      this.progress = 0;
    }
    // Step live force simulation
    if (this._liveForce) {
      this._forceAccumulator = (this._forceAccumulator || 0) + dt;
      const ticks = Math.min(12, Math.floor(this._forceAccumulator / (1000 / 120)));
      this._forceAccumulator -= ticks * (1000 / 120);
      if (ticks) this._liveForce.step(ticks);
      if (LAYOUT_MODES[this.layoutMode].key === 'force') {
        const raw = normalizeLayout(this._liveForce.getPositions());
        this.layouts['force'] = raw;
      }
    }
    // Spawn edge particles
    this._updateParticles(t);
  }

  _updateParticles(t) {
    // Spawn
    if (t - this._lastParticleSpawn > 120 && this._layoutEdges && this.layouts[LAYOUT_MODES[this.layoutMode].key]) {
      this._lastParticleSpawn = t;
      const edges = this._layoutEdges;
      if (edges.length) {
        const ei = Math.floor(Math.random() * edges.length);
        const [i, j] = edges[ei];
        const dispColor = this._getDispColor?.() ?? {};
        const c = CHR_COLORS[(dispColor[i] ?? 0) % CHR_COLORS.length];
        this._particles.push({ i, j, t: 0, color: c, speed: 0.012 + Math.random() * 0.016 });
      }
    }
    // Advance & prune
    this._particles = this._particles.filter(p => {
      p.t += p.speed * Math.min(3, (this._particleTime ? t - this._particleTime : 16.667) / 16.667);
      return p.t < 1;
    });
    this._particleTime = t;
    if (this._particles.length > 40) this._particles.splice(0, this._particles.length - 40);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.canvas.style.width = rect.width + 'px';
    this.canvas.style.height = rect.height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.W = rect.width;
    this.H = rect.height;
  }

  draw() {
    const { ctx, W, H } = this;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const now = performance.now() / 1000;
    // Animated subtle noise-like background using layered radials
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, '#fefefe');
    bg.addColorStop(0.6, '#f7f7fa');
    bg.addColorStop(1, '#f0f0f4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // Slow-drifting secondary highlight
    const sx = W * (0.3 + 0.15 * Math.sin(now * 0.11));
    const sy = H * (0.35 + 0.12 * Math.cos(now * 0.09));
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.min(W, H) * 0.45);
    sg.addColorStop(0, 'rgba(230,235,255,0.22)');
    sg.addColorStop(1, 'rgba(230,235,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);

    const isNarrow = W < 500;
    // Layout: circle in center, HUD panels around it
    const PAD = 10;
    const leftW = isNarrow ? 0 : Math.min(170, W * 0.22);
    const rightW = Math.min(140, W * 0.2);
    const topH = 36;
    const botH = 80;
    const circleAreaX = PAD + leftW;
    const circleAreaW = W - PAD - leftW - rightW - PAD;
    const circleAreaY = topH + PAD;
    const circleAreaH = H - topH - botH - PAD * 2;
    const cx = circleAreaX + circleAreaW / 2;
    const cy = circleAreaY + circleAreaH / 2;
    const R = Math.min(circleAreaW, circleAreaH) * 0.42;

    // ── Top bar ───────────────────────────────────────────────────────────────
    this.drawTopBar(PAD, 4, W - PAD * 2, topH - 6);

    // ── Circle ───────────────────────────────────────────────────────────────
    this.drawCircle(cx, cy, R);
    this.drawAllDirs(cx, cy, R);
    this.drawPair(cx, cy, R);

    // ── Left panel: field info + pair details ─────────────────────────────────
    if (!isNarrow) {
      this.drawLeftPanel(PAD, topH + PAD, leftW - PAD, H - topH - PAD * 2);
    }

    // ── Right panel: graph inset + chromatic info ─────────────────────────────
    this.drawRightPanel(W - rightW, topH + PAD, rightW - PAD, H - topH - botH - PAD * 2);

    // ── Bottom panel: pair A/B + progress ────────────────────────────────────
    this.drawBottomPanel(PAD, H - botH, W - PAD * 2, botH - PAD);
  }

  // ── Top bar ─────────────────────────────────────────────────────────────────
  drawTopBar(x, y, w, h) {
    const { ctx } = this;
    panel(ctx, x, y, w, h, { fill: '#111', stroke: '#111', r: 4 });
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px Space Mono, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('χ(Γ(ℚ(√2,√3,√5,√11)²))', x + 10, y + h / 2 - 1);

    // Badges right side
    ctx.textAlign = 'right';
    ctx.font = '9px Space Mono, monospace';
    ctx.fillStyle = '#aaa';
    ctx.fillText('Madore 2015 · arXiv:1509.07023', x + w - 10, y + h / 2 - 1);

    // OPEN / lb / ub badges
    const bx = x + w * 0.46;
    let bxx = bx;
    ctx.textAlign = 'left';
    const items = [
      { label: 'OPEN', bg: '#fff', fg: '#111' },
      { label: 'χ ≥ 4', bg: '#e0e0e0', fg: '#111' },
      { label: 'χ ≤ 5', bg: '#888', fg: '#fff' },
    ];
    for (const it of items) {
      ctx.font = 'bold 9px Space Mono, monospace';
      const tw = ctx.measureText(it.label).width + 10;
      roundRect(ctx, bxx, y + 5, tw, h - 10, 3);
      ctx.fillStyle = it.bg;
      ctx.fill();
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.fillStyle = it.fg;
      ctx.textAlign = 'center';
      ctx.fillText(it.label, bxx + tw / 2, y + h / 2 - 1);
      bxx += tw + 4;
    }
    ctx.textBaseline = 'alphabetic';
  }

  // ── Left panel ──────────────────────────────────────────────────────────────
  drawLeftPanel(x, y, w, h) {
    const { ctx, dirs, pairs, sorted, moserCount, chrNum, graphData } = this;
    panel(ctx, x, y, w, h, { r: 5 });

    const lx = x + 10;
    let ly = y + 14;
    const lh = 13;
    const rx = x + w - 8;

    function sep() {
      ly += 3;
      ctx.strokeStyle = '#eee'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(rx, ly); ctx.stroke();
      ly += 6;
    }

    function sectionHead(title) {
      ctx.font = 'bold 8px Space Mono, monospace';
      ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(title, lx, ly); ly += lh;
    }

    function label(text, val, bold = false, valColor = '#111') {
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '8px Space Mono, monospace'; ctx.fillStyle = '#999';
      ctx.fillText(text, lx, ly);
      ctx.font = (bold ? 'bold ' : '') + '8px Space Mono, monospace';
      ctx.fillStyle = valColor;
      ctx.textAlign = 'right';
      ctx.fillText(String(val), rx, ly);
      ly += lh;
    }

    function statusLabel(text, val) {
      const ok = val.includes('✓');
      const bad = val.includes('NOT');
      const col = ok ? '#2ca02c' : bad ? '#d62728' : '#888';
      label(text, val, ok || bad, col);
    }

    sectionHead('FIELD  Q(√2,√3,√5,√11)');
    label('basis dim/ℚ', 16);
    label('√-generators', '2,3,5,11');
    label('unit dirs', dirs.length, true);
    label('angular pairs', pairs.length);
    label('Moser pairs', moserCount);

    sep();
    sectionHead('GRAPH  Γ(ℚ(√2,√3,√5,√11)²)');
    label('vertices', graphData?.vertices.length ?? 0, true);
    label('edges', graphData?.edges.length ?? 0);
    label('greedy χ', chrNum, true);
    label('max degree', this._maxDeg ?? '…');
    label('avg degree', this._avgDeg ?? '…');
    label('components', this.componentInfo?.numComp ?? '…');
    label('max comp', this.componentInfo?.maxCompSize ?? '…');
    label('girth', this._girth != null ? (this._girth === Infinity ? '∞' : this._girth) : '…');
    label('odd girth', this._oddGirth ?? '…');
    label('diameter', this._diameter ?? '…');
    label('clique ω', this._clique ?? '…');
    label('clustering', this._clustering ?? '…');
    label('indep. α', this._indepNum ?? '…');
    // Fractional χ bounds: χ_f ≥ n/α (fractional relaxation lower bound)
    const n = this.graphData?.vertices.length ?? 0;
    const alpha = this._indepNum;
    const omega = this._clique;
    const fracLB = (n && alpha) ? (n / alpha).toFixed(2) : '…';
    const fracUB = omega ? `≥ ${omega}` : '…';
    label('χ_f ≥ n/α', fracLB, false, '#d62728');
    label('ω (clique)', omega ? `${omega}` : '…', false, '#1f77b4');
    label('θ(G) ≤40v', this._lovaszTheta ?? '…', false, '#9467bd');

    sep();
    sectionHead('COLORING CHECKS');
    label('lower bound', '4', false, '#d62728');
    label('upper bound', '5', false, '#1f77b4');
    statusLabel('4-col? (≤80v)', this.fourColorStatus ?? '…');
    statusLabel('5-col? (≤120v)', this.fiveColorStatus ?? '…');

    sep();
    sectionHead('SPINDLE GADGET');
    label('type', 'Moser (1961)');
    label('vertices', 7);
    label('edges', 11);
    label('forces χ≥4', 'yes', true, '#d62728');
    label('resolution', 'OPEN', true, '#888');

    // Color legend
    sep();
    sectionHead('COLOR LEGEND');
    const dispColor = this._getDispColor();
    const usedColors = new Set(Object.values(dispColor));
    for (const c of [...usedColors].sort()) {
      if (c < 0) continue;
      const cw = 8, ch = 8;
      roundRect(ctx, lx, ly - 4, cw, ch, 2);
      ctx.fillStyle = CHR_COLORS[c % CHR_COLORS.length];
      ctx.fill();
      ctx.font = '8px Space Mono, monospace';
      ctx.fillStyle = '#555'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`Color ${c + 1}`, lx + cw + 5, ly);
      ly += lh;
    }

    // Degree histogram
    sep();
    const degArr = this._degArr;
    if (degArr && degArr.length && ly + 44 < y + h - 10) {
      ctx.font = '8px Space Mono, monospace'; ctx.fillStyle = '#bbb';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('degree histogram', lx, ly); ly += 10;
      const maxDeg = this._maxDeg || 1;
      const barW = Math.max(1, (w - 20) / (maxDeg + 1));
      const barMaxH = Math.min(32, y + h - ly - 10);
      if (barMaxH > 4) {
        const freq = new Array(maxDeg + 1).fill(0);
        for (const d of degArr) if (d <= maxDeg) freq[d]++;
        const maxFreq = Math.max(...freq) || 1;
        for (let d = 0; d <= maxDeg; d++) {
          const bh = Math.max(1, (freq[d] / maxFreq) * barMaxH);
          ctx.fillStyle = freq[d] ? CHR_COLORS[d % CHR_COLORS.length] : '#eee';
          ctx.fillRect(lx + d * barW, ly + barMaxH - bh, Math.max(1, barW - 1), bh);
        }
        ly += barMaxH + 2;
        ctx.font = '7px Space Mono, monospace'; ctx.fillStyle = '#bbb';
        ctx.textAlign = 'left';
        ctx.fillText(`0      max=${maxDeg}`, lx, ly); ly += 10;
      }
    }

    // ── Field extension tower ───────────────────────────────────────────────
    sep();
    sectionHead('FIELD TOWER  Q ⊂ … ⊂ K');
    const tower = [
      { label: 'ℚ', deg: '1', note: 'rationals' },
      { label: 'ℚ(√2)', deg: '2', note: '+√2' },
      { label: 'ℚ(√2,√3)', deg: '4', note: '+√3' },
      { label: 'ℚ(√2,√3,√5)', deg: '8', note: '+√5' },
      { label: 'ℚ(√2,√3,√5,√11)', deg: '16', note: '+√11=K' },
    ];
    const towerBarW = w - 26;
    for (let ti = 0; ti < tower.length; ti++) {
      const { label, deg, note } = tower[ti];
      const frac = parseInt(deg) / 16;
      const bw = Math.max(6, frac * towerBarW);
      const bx = lx + (towerBarW - bw);
      // Bar
      roundRect(ctx, bx, ly - 5, bw, 10, 2);
      ctx.fillStyle = `hsl(${220 + ti * 18},${40 + ti * 8}%,${72 - ti * 8}%)`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 0.5; ctx.stroke();
      // Label
      ctx.font = '7px Space Mono, monospace';
      ctx.fillStyle = ti > 2 ? '#fff' : '#444';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(`[${deg}]`, rx, ly);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#888';
      ctx.fillText(note, lx, ly);
      ly += 13;
    }

    // ── χ bound gauge ───────────────────────────────────────────────────────
    sep();
    sectionHead('CHROMATIC BOUND GAUGE');
    {
      const gaugeW = w - 20, gaugeH = 14;
      const gx = lx, gy = ly;
      // Background
      roundRect(ctx, gx, gy, gaugeW, gaugeH, 3);
      ctx.fillStyle = '#f0f0f0'; ctx.fill();
      ctx.strokeStyle = '#ddd'; ctx.lineWidth = 0.5; ctx.stroke();
      // Possible range shaded (4-5 out of 1-6)
      const slots = 6;
      const slotW = gaugeW / slots;
      for (let c = 1; c <= slots; c++) {
        const sx = gx + (c - 1) * slotW;
        roundRect(ctx, sx + 0.5, gy + 0.5, slotW - 1, gaugeH - 1, 2);
        const inRange = c >= 4 && c <= 5;
        ctx.fillStyle = inRange ? CHR_COLORS[(c - 1) % CHR_COLORS.length] + 'cc' : '#e8e8e8';
        ctx.fill();
        ctx.font = 'bold 7px Space Mono, monospace';
        ctx.fillStyle = inRange ? '#fff' : '#ccc';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(c, sx + slotW / 2, gy + gaugeH / 2);
      }
      // χ marker (greedy upper bound)
      const greedyC = chrNum;
      if (greedyC > 0 && greedyC <= slots) {
        const mx2 = gx + (greedyC - 0.5) * slotW;
        ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(mx2, gy - 4); ctx.lineTo(mx2, gy + gaugeH + 2); ctx.stroke();
        ctx.font = '6px Space Mono, monospace';
        ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText('χ', mx2, gy + gaugeH + 2);
      }
      ly += gaugeH + 14;
      ctx.font = '7px Space Mono, monospace'; ctx.fillStyle = '#aaa';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('↑ greedy χ marker  shaded=feasible', lx, ly); ly += 11;
    }

    // Keyboard hints
    if (ly + 22 < y + h - 4) {
      ly = y + h - 28;
      ctx.font = '7px Space Mono, monospace'; ctx.fillStyle = '#ccc';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('← → cycle pairs  1-7 layout', lx, ly); ly += 11;
      ctx.fillText('space pause  esc deselect', lx, ly);
    }

    ctx.textBaseline = 'alphabetic';
  }

  _getDispColor() {
    if (this.coloringMode === 2 && this.fiveColorColoring && Object.keys(this.fiveColorColoring).length)
      return this.fiveColorColoring;
    if (this.coloringMode === 1 && this.fourColorColoring && Object.keys(this.fourColorColoring).length)
      return this.fourColorColoring;
    // fall back to best available
    if (this.coloringMode === 2 && this.fiveColorColoring) return this.fiveColorColoring;
    if (this.coloringMode === 1 && this.fourColorColoring) return this.fourColorColoring;
    return this.coloring;
  }

  drawMoserSpindle(cx, cy, r) {
    const { ctx } = this;
    // Normalize MOSER_VERTS to fit within radius r
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for (const [vx,vy] of MOSER_VERTS) {
      minX=Math.min(minX,vx); maxX=Math.max(maxX,vx);
      minY=Math.min(minY,vy); maxY=Math.max(maxY,vy);
    }
    const scaleX = (maxX-minX)||1, scaleY=(maxY-minY)||1;
    const sc = r / Math.max(scaleX, scaleY) * 1.7;
    const offX = (minX+maxX)/2, offY=(minY+maxY)/2;
    const px = v => cx + (v[0]-offX)*sc;
    const py = v => cy - (v[1]-offY)*sc;

    // Draw edges with unit-length labels
    ctx.lineWidth = 1.5;
    for (const [i,j] of MOSER_EDGES) {
      const vi=MOSER_VERTS[i], vj=MOSER_VERTS[j];
      const isConflict = (i===0&&j===6)||(i===6&&j===0);
      ctx.strokeStyle = isConflict ? '#d62728' : '#bbb';
      ctx.setLineDash(isConflict ? [3,3] : []);
      ctx.beginPath();
      ctx.moveTo(px(vi), py(vi));
      ctx.lineTo(px(vj), py(vj));
      ctx.stroke();
      // unit-length label
      const dist = Math.sqrt((vi[0]-vj[0])**2+(vi[1]-vj[1])**2);
      const mx2=(px(vi)+px(vj))/2, my2=(py(vi)+py(vj))/2;
      ctx.font = '6px Space Mono, monospace';
      ctx.fillStyle = Math.abs(dist-1)<0.01 ? '#bbb' : '#f00';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText('1', mx2, my2);
    }
    ctx.setLineDash([]);

    const labels = ['A','B','C','D','E','F','G'];
    for (let i = 0; i < 7; i++) {
      const vx2=px(MOSER_VERTS[i]), vy2=py(MOSER_VERTS[i]);
      const c = MOSER_COLORS[i];
      ctx.fillStyle = CHR_COLORS[c % CHR_COLORS.length];
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(vx2, vy2, 5.5, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#333'; ctx.font='bold 7px Space Mono, monospace';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(labels[i], vx2, vy2-10);
    }

    // Legend: A and G share a color → contradiction for 3-coloring
    ctx.font = '7.5px Space Mono, monospace'; ctx.fillStyle='#555';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('Moser spindle — forces χ ≥ 4', cx, cy + r + 10);
    ctx.fillStyle='#d62728';
    ctx.fillText('col(A) ≠ col(G) yet |AG|=1 ⟹ 4 colors req.', cx, cy + r + 20);
    ctx.textBaseline='alphabetic';
  }

  // ── Right panel: graph inset with layout tabs ─────────────────────────────
  drawRightPanel(x, y, w, h) {
    const { ctx, graphData, chrNum, layoutMode, layouts } = this;
    panel(ctx, x, y, w, h, { r: 5 });
    if (!graphData || !graphData.vertices.length) return;

    const n = this._layoutN ?? Math.min(graphData.vertices.length, 120);
    const edges = this._layoutEdges ?? graphData.edges;
    const mode = LAYOUT_MODES[layoutMode];

    // Layout transition interpolation
    const now = performance.now();
    const tElapsed = now - this._layoutTransStart;
    const tFrac = Math.min(1, tElapsed / this._layoutTransDur);
    const ease = tFrac < 1 ? (t => t<0.5?2*t*t:(4-(2*t))*t-1)(tFrac) : 1;
    const rawPos = layouts[mode.key];
    let pos = rawPos;
    if (tFrac < 1 && this._layoutTransFrom && rawPos) {
      pos = rawPos.map((p, i) => {
        const from = this._layoutTransFrom[i] ?? p;
        return { x: from.x + (p.x - from.x)*ease, y: from.y + (p.y - from.y)*ease };
      });
    }

    // ── Tab strip ──────────────────────────────────────────────────────────
    const TABS_PER_ROW = 4;
    const TAB_H = 14;
    const ROWS = Math.ceil(LAYOUT_MODES.length / TABS_PER_ROW);
    const tabW = (w - 2) / TABS_PER_ROW;
    this._tabRects = [];
    for (let i = 0; i < LAYOUT_MODES.length; i++) {
      const row = Math.floor(i / TABS_PER_ROW);
      const col = i % TABS_PER_ROW;
      const tx = x + 1 + col * tabW;
      const ty = y + 2 + row * (TAB_H + 1);
      this._tabRects.push({ x: tx, y: ty, w: tabW, h: TAB_H });
      const active = i === layoutMode;
      roundRect(ctx, tx, ty, tabW - 1, TAB_H, 2);
      ctx.fillStyle = active ? '#111' : '#f4f4f4';
      ctx.fill();
      ctx.font = `${active ? 'bold ' : ''}6.5px Space Mono, monospace`;
      ctx.fillStyle = active ? '#fff' : '#888';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${i + 1}:${LAYOUT_MODES[i].label}`, tx + (tabW - 1) / 2, ty + TAB_H / 2);
    }

    // ── Graph draw area ────────────────────────────────────────────────────
    const tabsH = ROWS * (TAB_H + 1) + 4;
    const graphY = y + tabsH + 2;
    const graphH = h - tabsH - 32;
    const gcx = x + w / 2;
    const gcy = graphY + graphH / 2;
    const gr = Math.min(w - 16, graphH) / 2 - 2;

    if (!pos || !pos.length) {
      ctx.font = '8px Space Mono, monospace';
      ctx.fillStyle = '#aaa'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('computing…', gcx, gcy);
      ctx.textBaseline = 'alphabetic';
      return;
    }

    const dispColor = this._getDispColor();
    const dispChr = this.fiveColorStatus?.includes('✓') ? '≤5'
      : this.fourColorStatus?.includes('✓') ? '≤4' : chrNum;

    // If spindle tab: draw actual Moser spindle instead of graph
    if (mode.key === 'spindle') {
      const gcx2 = x + w / 2;
      const gcy2 = y + (h - 60) / 2 + 35;
      const gr2 = Math.min(w - 20, h - 80) / 2 - 8;
      this.drawMoserSpindle(gcx2, gcy2, gr2);
      // χ overlay
      ctx.font='bold 11px Space Mono, monospace'; ctx.fillStyle='#111';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(`χ = ${dispChr}`, x + w/2, y + h - 22);
      ctx.textBaseline='alphabetic';
      return;
    }

    const hv = this._hoverVert;
    const sv = this._selectedVert;
    const activeV = sv >= 0 ? sv : hv;

    // Edges — multi-pass gradient-colored with glow
    // Pass 1: glow for neighbor edges
    ctx.save();
    for (const [i, j] of edges) {
      if (i >= pos.length || j >= pos.length) continue;
      const isNbEdge = activeV >= 0 && (i === activeV || j === activeV);
      if (!isNbEdge) continue;
      const vx1 = gcx + pos[i].x * gr * 0.9, vy1 = gcy + pos[i].y * gr * 0.9;
      const vx2 = gcx + pos[j].x * gr * 0.9, vy2 = gcy + pos[j].y * gr * 0.9;
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 8;
      ctx.strokeStyle = '#333'; ctx.lineWidth = 3.5; ctx.globalAlpha = 0.18;
      ctx.beginPath(); ctx.moveTo(vx1, vy1); ctx.lineTo(vx2, vy2); ctx.stroke();
    }
    ctx.restore();

    // Pass 2: main edges — batched by type for fewer state changes
    const normalEdges = [], nbEdges = [], dimEdges = [];
    for (const [i, j] of edges) {
      if (i >= pos.length || j >= pos.length) continue;
      const isNbEdge = activeV >= 0 && (i === activeV || j === activeV);
      if (isNbEdge) nbEdges.push([i, j]);
      else if (activeV >= 0) dimEdges.push([i, j]);
      else normalEdges.push([i, j]);
    }

    // Dim edges
    ctx.lineWidth = 0.4; ctx.globalAlpha = 0.15;
    ctx.strokeStyle = 'rgba(170,170,195,0.4)';
    ctx.beginPath();
    for (const [i, j] of dimEdges) {
      ctx.moveTo(gcx + pos[i].x * gr * 0.9, gcy + pos[i].y * gr * 0.9);
      ctx.lineTo(gcx + pos[j].x * gr * 0.9, gcy + pos[j].y * gr * 0.9);
    }
    ctx.stroke();

    // Normal edges — color-coded gradients
    ctx.globalAlpha = 1;
    for (const [i, j] of normalEdges) {
      const vx1 = gcx + pos[i].x * gr * 0.9, vy1 = gcy + pos[i].y * gr * 0.9;
      const vx2 = gcx + pos[j].x * gr * 0.9, vy2 = gcy + pos[j].y * gr * 0.9;
      const c1 = CHR_COLORS[(dispColor?.[i] ?? 0) % CHR_COLORS.length];
      const c2 = CHR_COLORS[(dispColor?.[j] ?? 0) % CHR_COLORS.length];
      // Edge length in screen space for opacity
      const edLen = Math.sqrt((vx2-vx1)**2+(vy2-vy1)**2);
      const edAlpha = Math.min(0.85, Math.max(0.18, 18 / (edLen + 10)));
      if (c1 !== c2) {
        const egrad = ctx.createLinearGradient(vx1, vy1, vx2, vy2);
        const hex2rgba = (h, a) => {
          const r = parseInt(h.slice(1,3),16), g = parseInt(h.slice(3,5),16), b = parseInt(h.slice(5,7),16);
          return `rgba(${r},${g},${b},${a})`;
        };
        egrad.addColorStop(0, hex2rgba(c1, edAlpha));
        egrad.addColorStop(1, hex2rgba(c2, edAlpha));
        ctx.strokeStyle = egrad;
      } else {
        ctx.strokeStyle = c1 + Math.round(edAlpha * 255).toString(16).padStart(2,'0');
      }
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(vx1, vy1); ctx.lineTo(vx2, vy2); ctx.stroke();
    }

    // Neighbor highlight edges — glowing
    ctx.save();
    for (const [i, j] of nbEdges) {
      const vx1 = gcx + pos[i].x * gr * 0.9, vy1 = gcy + pos[i].y * gr * 0.9;
      const vx2 = gcx + pos[j].x * gr * 0.9, vy2 = gcy + pos[j].y * gr * 0.9;
      ctx.shadowColor = 'rgba(30,30,80,0.5)'; ctx.shadowBlur = 6;
      ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = 2.2; ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.moveTo(vx1, vy1); ctx.lineTo(vx2, vy2); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;

    // Pass 3: edge particles
    if (pos && this._particles.length) {
      ctx.save();
      for (const p of this._particles) {
        if (p.i >= pos.length || p.j >= pos.length) continue;
        const vx1 = gcx + pos[p.i].x * gr * 0.9, vy1 = gcy + pos[p.i].y * gr * 0.9;
        const vx2 = gcx + pos[p.j].x * gr * 0.9, vy2 = gcy + pos[p.j].y * gr * 0.9;
        const px3 = vx1 + (vx2 - vx1) * p.t, py3 = vy1 + (vy2 - vy1) * p.t;
        const alpha = Math.sin(p.t * Math.PI) * 0.85;
        ctx.save();
        ctx.shadowColor = p.color; ctx.shadowBlur = 6;
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = alpha;
        ctx.beginPath(); ctx.arc(px3, py3, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(px3, py3, 1.1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // ── Eigenvector centrality estimate (power iteration on adj) ─────────────
    if (!this._eigCentrality || this._eigCentrality.length !== n) {
      const ec = new Float64Array(n).fill(1 / n);
      const deg2 = this._degArr ?? new Array(n).fill(1);
      for (let it = 0; it < 12; it++) {
        const next = new Float64Array(n);
        for (const [i, j] of edges) { next[i] += ec[j]; next[j] += ec[i]; }
        let norm = 0; for (let i = 0; i < n; i++) norm = Math.max(norm, next[i]);
        if (norm < 1e-12) break;
        for (let i = 0; i < n; i++) ec[i] = next[i] / norm;
      }
      this._eigCentrality = ec;
    }
    const ec = this._eigCentrality;

    // Vertices — sized by degree + eigenvec centrality, with glow for high-degree
    const maxDeg2 = this._maxDeg || 1;
    const baseVr = gr < 55 ? 1.5 : 2.1;
    const nowSec = performance.now() / 1000;
    // Pre-sort for painter's order: dim first, then normal, then active
    const vertOrder = Array.from({ length: pos.length }, (_, i) => i).sort((a, b) => {
      const aA = a === activeV ? 2 : this._neighborSet.has(a) && activeV >= 0 ? 1 : 0;
      const bA = b === activeV ? 2 : this._neighborSet.has(b) && activeV >= 0 ? 1 : 0;
      return aA - bA;
    });
    for (const i of vertOrder) {
      const vx = gcx + pos[i].x * gr * 0.9;
      const vy = gcy + pos[i].y * gr * 0.9;
      const c = dispColor?.[i] ?? 0;
      const col = CHR_COLORS[c % CHR_COLORS.length];
      const isActive = i === activeV;
      const isNb = this._neighborSet.has(i) && activeV >= 0;
      const dim = activeV >= 0 && !isActive && !isNb;
      const deg = this._degArr?.[i] ?? 0;
      const centrality = ec?.[i] ?? 0;
      // Blend degree scale and eigenvector centrality for richer sizing
      const degScale = 1 + 0.5 * deg / maxDeg2 + 0.5 * centrality;
      const isMoser = this.graphData?.vertices[i]?.moser;
      // Breathing: rate modulated by centrality
      const breathe = (isMoser || centrality > 0.5)
        ? 1 + 0.18 * Math.sin(nowSec * (1.8 + centrality * 1.5) + i * 0.7)
        : 1;
      const vr = baseVr * (isActive ? 3.2 : isNb ? 2.4 : degScale) * breathe;

      ctx.globalAlpha = dim ? 0.1 : 1;

      if (!dim && (centrality > 0.35 || isMoser || isActive || isNb)) {
        // Multi-layer radial glow — inner + outer pass
        ctx.save();
        const glowR = isActive ? vr * 3 : isNb ? vr * 2.2 : vr * (1.5 + centrality * 1.5);
        const gr2 = ctx.createRadialGradient(vx, vy, 0, vx, vy, glowR);
        const baseA = isActive ? 0.55 : isMoser ? 0.38 : 0.15 + centrality * 0.25;
        const hexA = Math.round(baseA * 255).toString(16).padStart(2,'0');
        gr2.addColorStop(0, col + hexA);
        gr2.addColorStop(0.45, col + Math.round(baseA * 0.4 * 255).toString(16).padStart(2,'0'));
        gr2.addColorStop(1, col + '00');
        ctx.fillStyle = gr2;
        ctx.beginPath(); ctx.arc(vx, vy, glowR, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Core vertex
      ctx.save();
      if (!dim && (isMoser || isActive)) {
        ctx.shadowColor = col; ctx.shadowBlur = isActive ? 12 : 6;
      }
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(vx, vy, vr, 0, Math.PI * 2); ctx.fill();
      // White inner highlight
      if (!dim && vr > 2) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(vx - vr * 0.25, vy - vr * 0.25, vr * 0.38, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      if (isActive) {
        // Outer pulsing rings
        for (let ring = 0; ring < 2; ring++) {
          const phase = (nowSec * 3.5 + ring * Math.PI) % (Math.PI * 2);
          const rr = vr + 4 + ring * 5 + 3 * Math.sin(phase);
          const alpha = 0.4 - ring * 0.15;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.2 - ring * 0.4;
          ctx.globalAlpha = alpha;
          ctx.beginPath(); ctx.arc(vx, vy, rr, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(vx, vy, vr, 0, Math.PI * 2); ctx.stroke();
      } else if (isNb) {
        ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.arc(vx, vy, vr, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = 1;
    }

    // χ overlay label
    const labelY = graphY + graphH - 16;
    ctx.font = 'bold 13px Space Mono, monospace';
    ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`χ = ${dispChr}`, gcx, labelY);

    // Stats bar
    const statsY = graphY + graphH + 2;
    ctx.font = '7px Space Mono, monospace';
    ctx.fillStyle = '#aaa'; ctx.textAlign = 'center';
    const pcaVar = (mode.key === 'pca' && _pcaLayout._lastVar)
        ? `  PC1:${_pcaLayout._lastVar.pc1}%  PC2:${_pcaLayout._lastVar.pc2}%`
        : '';
    ctx.fillText(`V=${n}  E=${edges.length}  ${mode.desc}${pcaVar}`, gcx, statsY + 6);
    const statusStr = [this.fourColorStatus, this.fiveColorStatus].filter(s => s && s !== '…' && s !== 'checking…').join('  ');
    if (statusStr) {
      const ok4 = this.fourColorStatus?.includes('✓');
      const ok5 = this.fiveColorStatus?.includes('✓');
      ctx.fillStyle = ok4 ? '#2ca02c' : ok5 ? '#1f77b4' : '#d62728';
      ctx.fillText(statusStr, gcx, statsY + 17);
    }

    // ── Coloring mode button ─────────────────────────────────────────────────
    const colorModeNames = ['Greedy χ', '4-col', '5-col'];
    const cmY = statsY + 20;
    const cmW = 52, cmH = 12;
    const cmX = gcx - cmW - 2;
    this._colorModeRect = { x: cmX, y: cmY, w: cmW, h: cmH };
    roundRect(ctx, cmX, cmY, cmW, cmH, 3);
    ctx.fillStyle = '#333'; ctx.fill();
    ctx.font = '6.5px Space Mono, monospace';
    ctx.fillStyle = '#fff'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(`[C] ${colorModeNames[this.coloringMode]}`, cmX + cmW/2, cmY + cmH/2);

    // ── Auto-cycle toggle button ─────────────────────────────────────────────
    const btnY = statsY + 20;
    const btnW = 50, btnH = 12;
    const btnX = gcx + 2;
    this._autoCycleRect = { x: btnX, y: btnY, w: btnW, h: btnH };
    roundRect(ctx, btnX, btnY, btnW, btnH, 3);
    ctx.fillStyle = this.autoCycle ? '#111' : '#eee';
    ctx.fill();
    ctx.font = '6.5px Space Mono, monospace';
    ctx.fillStyle = this.autoCycle ? '#fff' : '#888';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this.autoCycle ? '⏸ PAUSE' : '▶ CYCLE', gcx + 2 + btnW/2, btnY + btnH / 2);

    // ── Hover/select tooltip ──────────────────────────────────────────────────
    this._graphPosCache = { gcx, gcy, gr, pos, n };
    if (activeV >= 0 && activeV < n && this.graphData) {
      const vert = this.graphData.vertices[activeV];
      const vx = gcx + pos[activeV].x * gr * 0.9;
      const vy = gcy + pos[activeV].y * gr * 0.9;
      const deg = this._degArr?.[activeV] ?? 0;
      const nbs = this._adjList?.[activeV] ?? [];
      const lines = [
        `v${activeV}  ${sv >= 0 ? '[pinned]' : '[hover]'}`,
        truncate(vert.label || '?', 18),
        `deg=${deg}  color=${(dispColor?.[activeV] ?? 0) + 1}`,
        `(${vert.x.toFixed(3)}, ${vert.y.toFixed(3)})`,
        `comp=${this._comp?.[activeV] ?? '?'}`,
        `nbrs: ${nbs.slice(0, 4).join(',')}${nbs.length > 4 ? '…' : ''}`,
      ];
      const tw = 134, th = lines.length * 12 + 8;
      let ttx = vx + 8, tty = vy - th / 2;
      if (ttx + tw > x + w - 4) ttx = vx - tw - 8;
      if (tty < y + tabsH + 4) tty = y + tabsH + 4;
      if (tty + th > graphY + graphH - 4) tty = graphY + graphH - th - 4;
      ctx.fillStyle = 'rgba(15,15,15,0.93)';
      roundRect(ctx, ttx, tty, tw, th, 3);
      ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '7px Space Mono, monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      for (let li = 0; li < lines.length; li++) {
        ctx.fillStyle = li === 0 ? '#aaa' : '#fff';
        ctx.fillText(lines[li], ttx + 5, tty + 4 + li * 12);
      }
      ctx.textBaseline = 'alphabetic';
    }

    ctx.textBaseline = 'alphabetic';
  }

  // ── Angle-density ring: radial histogram of all direction angles ─────────
  drawAngleDensityRing(cx, cy, R) {
    const { ctx, sorted } = this;
    if (!sorted.length) return;
    const BINS = 72; // 5° bins
    const freq = new Float32Array(BINS);
    let moserFreq = new Float32Array(BINS);
    for (const d of sorted) {
      const a = ((d.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const bin = Math.floor(a / (Math.PI * 2) * BINS) % BINS;
      freq[bin]++;
      if (d.moser) moserFreq[bin]++;
    }
    const maxF = Math.max(1, ...freq);
    const outer = R + 28, inner = R + 4;
    for (let b = 0; b < BINS; b++) {
      if (!freq[b]) continue;
      const a0 = (b / BINS) * Math.PI * 2 - Math.PI / BINS;
      const a1 = ((b + 1) / BINS) * Math.PI * 2 - Math.PI / BINS;
      const barH = ((freq[b] / maxF) * (outer - inner));
      const isMoser = moserFreq[b] > 0;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, inner, a0, a1);
      ctx.arc(cx, cy, inner + barH, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = isMoser ? 'rgba(30,30,80,0.55)' : 'rgba(150,150,190,0.32)';
      ctx.fill();
      ctx.restore();
    }
    // Ring outline
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, inner, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(180,180,210,0.3)'; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, outer, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(180,180,210,0.15)'; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.restore();
    // Label
    ctx.save();
    ctx.font = '6.5px Space Mono, monospace';
    ctx.fillStyle = 'rgba(150,150,180,0.65)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('dir density', cx, cy - outer - 6);
    ctx.restore();
  }

  // ── Circle ──────────────────────────────────────────────────────────────────
  drawCircle(cx, cy, R) {
    const { ctx } = this;
    const now = performance.now() / 1000;

    // ── Animated Lissajous field background ─────────────────────────────────
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    // Animated rose curve overlay (n=3 petals rotating slowly)
    ctx.globalAlpha = 0.025;
    ctx.strokeStyle = 'rgba(80,80,140,1)';
    ctx.lineWidth = 0.8;
    const roseN = 3;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 2 + 0.02; a += 0.015) {
      const rr = R * 0.9 * Math.cos(roseN * (a + now * 0.04));
      const rx = cx + rr * Math.cos(a), ry = cy + rr * Math.sin(a);
      a < 0.016 ? ctx.moveTo(rx, ry) : ctx.lineTo(rx, ry);
    }
    ctx.stroke();
    ctx.restore();

    // Dynamic chromatic sectors (very faint)
    ctx.save();
    ctx.globalAlpha = 0.032;
    const segCount = 6;
    for (let s = 0; s < segCount; s++) {
      const a0 = (s / segCount) * Math.PI * 2 + now * 0.07;
      const a1 = ((s + 1) / segCount) * Math.PI * 2 + now * 0.07;
      const col = CHR_COLORS[s % CHR_COLORS.length];
      const rv = parseInt(col.slice(1,3),16), gv = parseInt(col.slice(3,5),16), bv = parseInt(col.slice(5,7),16);
      const sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      sg.addColorStop(0, `rgba(${rv},${gv},${bv},0)`);
      sg.addColorStop(0.6, `rgba(${rv},${gv},${bv},0.65)`);
      sg.addColorStop(1, `rgba(${rv},${gv},${bv},0)`);
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, a0, a1); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Soft inner glow
    const innerGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    innerGrad.addColorStop(0, 'rgba(242,242,252,0.6)');
    innerGrad.addColorStop(0.6, 'rgba(236,236,248,0.18)');
    innerGrad.addColorStop(1, 'rgba(220,220,240,0)');
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = innerGrad; ctx.fill();

    // Radial grid: concentric rings with harmonic labels
    for (let r = 0.25; r < 1.01; r += 0.25) {
      ctx.strokeStyle = r === 1 ? 'rgba(170,170,195,0.45)' : 'rgba(210,210,228,0.28)';
      ctx.lineWidth = r === 1 ? 0.9 : 0.4;
      ctx.beginPath(); ctx.arc(cx, cy, R * r, 0, Math.PI * 2); ctx.stroke();
      if (r < 1) {
        ctx.font = '7px Space Mono,monospace';
        ctx.fillStyle = 'rgba(170,170,195,0.5)';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(r.toFixed(2), cx + R * r + 2, cy - 4);
      }
    }

    // Axes with dashed segments
    ctx.strokeStyle = 'rgba(175,175,200,0.45)'; ctx.lineWidth = 0.8;
    ctx.setLineDash([2, 5]);
    ctx.beginPath(); ctx.moveTo(cx - R * 1.12, cy); ctx.lineTo(cx + R * 1.12, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - R * 1.12); ctx.lineTo(cx, cy + R * 1.12); ctx.stroke();
    ctx.setLineDash([]);

    // Tick marks at 8 cardinal points
    for (let a = 0; a < 8; a++) {
      const angle = a * Math.PI / 4;
      ctx.strokeStyle = 'rgba(150,150,172,0.55)'; ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * R * 0.96, cy + Math.sin(angle) * R * 0.96);
      ctx.lineTo(cx + Math.cos(angle) * R * 1.05, cy + Math.sin(angle) * R * 1.05);
      ctx.stroke();
    }

    // Main unit circle — triple layer glow
    ctx.save();
    ctx.shadowColor = 'rgba(90,90,150,0.25)'; ctx.shadowBlur = 18;
    ctx.strokeStyle = 'rgba(150,150,190,0.5)'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(130,130,175,0.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

    // Two counter-rotating sweep arcs
    for (let s = 0; s < 2; s++) {
      const dir = s === 0 ? 1 : -0.41;
      const sweepA = (now * 0.52 * dir) % (Math.PI * 2);
      const arcLen = Math.PI * (s === 0 ? 0.36 : 0.20);
      ctx.save();
      ctx.shadowColor = s === 0 ? 'rgba(70,70,120,0.4)' : 'rgba(70,70,120,0.2)';
      ctx.shadowBlur = s === 0 ? 10 : 5;
      ctx.strokeStyle = s === 0 ? 'rgba(55,55,105,0.3)' : 'rgba(90,90,155,0.16)';
      ctx.lineWidth = s === 0 ? 4.5 : 2.5;
      ctx.beginPath(); ctx.arc(cx, cy, R, sweepA, sweepA + arcLen);
      ctx.stroke();
      ctx.restore();
    }

    // Origin pulse
    const pulse = 1 + 0.25 * Math.sin(now * 2.6);
    ctx.save();
    ctx.shadowColor = 'rgba(80,80,130,0.5)'; ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(110,110,165,0.7)';
    ctx.beginPath(); ctx.arc(cx, cy, 2.8 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    this.drawAngleDensityRing(cx, cy, R);

    // Unit circle label
    ctx.font = '9px Space Mono, monospace';
    ctx.fillStyle = 'rgba(140,140,175,0.85)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('S¹', cx + R + 7, cy - 2);
    ctx.textBaseline = 'alphabetic';
  }

  drawAllDirs(cx, cy, R) {
    const { ctx, sorted } = this;
    const now = performance.now() / 1000;
    for (const d of sorted) {
      const ex = cx + d.xVal * R, ey = cy - d.yVal * R;
      if (d.moser) {
        const grad = ctx.createLinearGradient(cx, cy, ex, ey);
        grad.addColorStop(0, 'rgba(80,80,120,0)');
        grad.addColorStop(0.5, 'rgba(90,90,140,0.3)');
        grad.addColorStop(1, 'rgba(80,80,130,0.7)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
      } else {
        const grad = ctx.createLinearGradient(cx, cy, ex, ey);
        grad.addColorStop(0, 'rgba(190,190,210,0)');
        grad.addColorStop(1, 'rgba(190,190,210,0.5)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 0.55;
      }
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();

      if (d.moser) {
        // Animated pulse dot
        const pulse = 1 + 0.35 * Math.sin(now * 2.8 + d.angle * 3);
        ctx.save();
        ctx.shadowColor = 'rgba(80,80,160,0.45)'; ctx.shadowBlur = 5;
        ctx.fillStyle = 'rgba(90,90,150,0.8)';
        ctx.beginPath(); ctx.arc(ex, ey, 2.8 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(180,180,210,0.6)';
        ctx.beginPath(); ctx.arc(ex, ey, 1.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawPair(cx, cy, R) {
    const { ctx, pairs, pairIdx } = this;
    if (!pairs.length) return;
    const pair = pairs[pairIdx];
    const { a, b } = pair;
    const isMoser = pair.moser;
    const now = performance.now() / 1000;

    // Endpoint positions on unit circle
    const ax = cx + a.xVal * R, ay = cy - a.yVal * R;
    const bx = cx + b.xVal * R, by = cy - b.yVal * R;

    // ── Unit circles centered at each direction endpoint ──────────────────────
    // The key geometry: two unit circles at these endpoints intersect iff |AB|≤2
    const dist = Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);
    // Scale: R pixels = 1 unit, so pixel radius of unit circle = R
    if (dist / R <= 2.0 + 1e-5) {
      // Draw unit circle centered at a
      ctx.save();
      ctx.beginPath(); ctx.arc(ax, ay, R, 0, Math.PI * 2);
      ctx.strokeStyle = isMoser ? 'rgba(40,40,80,0.13)' : 'rgba(120,120,160,0.09)';
      ctx.lineWidth = isMoser ? 1.2 : 0.7;
      ctx.setLineDash([3, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      // Unit circle centered at b
      ctx.beginPath(); ctx.arc(bx, by, R, 0, Math.PI * 2);
      ctx.strokeStyle = isMoser ? 'rgba(60,40,80,0.13)' : 'rgba(140,120,160,0.09)';
      ctx.stroke();
      ctx.restore();

      // Find intersection points of the two unit circles
      const d = dist / R; // distance in "unit" coords
      if (d > 1e-4 && d < 2 - 1e-4) {
        const a2 = d / 2;
        const h = Math.sqrt(Math.max(0, 1 - a2 * a2));
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        const dx = (bx - ax) / (dist), dy = (by - ay) / (dist);
        // Perpendicular
        const px2 = -dy * h * R, py2 = dx * h * R;
        const ix1 = mx + px2, iy1 = my + py2;
        const ix2 = mx - px2, iy2 = my - py2;

        // Draw chord between intersection points
        ctx.save();
        ctx.strokeStyle = isMoser ? 'rgba(20,20,60,0.35)' : 'rgba(100,100,150,0.22)';
        ctx.lineWidth = isMoser ? 1.5 : 0.9;
        ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(ix1, iy1); ctx.lineTo(ix2, iy2); ctx.stroke();
        ctx.setLineDash([]);
        // Intersection dots — pulsing
        for (const [ix, iy] of [[ix1, iy1], [ix2, iy2]]) {
          const pulse = 1 + 0.3 * Math.sin(now * 3.5 + (ix + iy) * 0.01);
          ctx.save();
          ctx.shadowColor = isMoser ? 'rgba(30,30,80,0.6)' : 'rgba(80,80,140,0.4)';
          ctx.shadowBlur = 8;
          ctx.fillStyle = isMoser ? 'rgba(30,30,80,0.8)' : 'rgba(100,100,180,0.65)';
          ctx.beginPath(); ctx.arc(ix, iy, 3.5 * pulse, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.globalAlpha = 0.8;
          ctx.beginPath(); ctx.arc(ix, iy, 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // ── Sector fill between directions ────────────────────────────────────────
    const a1 = -a.angle, a2 = -b.angle;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, a1, a2, a2 < a1); ctx.closePath();
    const pulseFill = 0.025 + 0.012 * Math.sin(now * 2.1);
    ctx.fillStyle = isMoser ? `rgba(20,20,20,${pulseFill})` : 'rgba(100,100,120,0.016)';
    ctx.fill();
    ctx.restore();

    // Animated dashed arc
    ctx.save();
    ctx.shadowColor = isMoser ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.1)';
    ctx.shadowBlur = isMoser ? 6 : 2;
    ctx.strokeStyle = isMoser ? '#222' : '#888';
    ctx.lineWidth = isMoser ? 2 : 1.1;
    const dashPhase = (now * 20) % 8;
    ctx.setLineDash([4, 4]); ctx.lineDashOffset = -dashPhase;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.30, a1, a2, a2 < a1); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();

    // Arrows
    this._arrow(cx, cy, R, a, '#111', isMoser ? 3 : 2.5);
    this._arrow(cx, cy, R, b, isMoser ? '#444' : '#777', isMoser ? 2.5 : 2);

    // Angle label at bisector
    const midA = (a.angle + b.angle) / 2;
    const diff = pair.angleDiff;
    const deg = (diff * 180 / Math.PI).toFixed(3);
    const rad = diff.toFixed(4);
    const cosAngle = a.xVal * b.xVal + a.yVal * b.yVal;
    const cosStr = cosAngle.toFixed(5);

    ctx.save();
    if (isMoser) { ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 5; }
    ctx.fillStyle = isMoser ? '#111' : '#444';
    ctx.font = (isMoser ? 'bold ' : '') + '10px Space Mono, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lx = cx + Math.cos(-midA) * R * 0.42;
    const ly = cy + Math.sin(-midA) * R * 0.42;
    ctx.fillText(`${deg}°`, lx, ly);
    ctx.font = '7px Space Mono, monospace'; ctx.fillStyle = '#aaa';
    ctx.fillText(`${rad} rad`, lx, ly + 12);
    ctx.fillStyle = 'rgba(120,120,160,0.8)';
    ctx.fillText(`cos = ${cosStr}`, lx, ly + 22);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  _arrow(cx, cy, R, dir, color, lw) {
    const { ctx } = this;
    const ex = cx + dir.xVal * R, ey = cy - dir.yVal * R;
    const now = performance.now() / 1000;

    // Parse color safely — support #rrggbb and named
    const safeAlpha = (col, a) => {
      const hex = col.startsWith('#') ? col : col;
      if (hex.startsWith('#') && hex.length === 7) {
        const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
        return `rgba(${r},${g},${b},${a})`;
      }
      return `rgba(50,50,50,${a})`;
    };

    // Multi-pass gradient spoke with glow
    const grad = ctx.createLinearGradient(cx, cy, ex, ey);
    grad.addColorStop(0, safeAlpha(color, 0));
    grad.addColorStop(0.3, safeAlpha(color, 0.35));
    grad.addColorStop(0.75, safeAlpha(color, 0.85));
    grad.addColorStop(1, color);

    // Outer glow pass
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = grad;
    ctx.lineWidth = lw + 2;
    ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.restore();

    // Main stroke
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 5;
    ctx.strokeStyle = grad;
    ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.restore();

    // Animated particle along arrow
    const pt = (now * 0.55) % 1;
    const px2 = cx + (ex - cx) * pt, py2 = cy + (ey - cy) * pt;
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 8;
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = 0.7 * Math.sin(pt * Math.PI);
    ctx.beginPath(); ctx.arc(px2, py2, 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Arrowhead
    const ang = Math.atan2(ey - cy, ex - cx);
    const hs = 9;
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 8;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - hs * Math.cos(ang - 0.4), ey - hs * Math.sin(ang - 0.4));
    ctx.lineTo(ex - hs * 0.5 * Math.cos(ang), ey - hs * 0.5 * Math.sin(ang));
    ctx.lineTo(ex - hs * Math.cos(ang + 0.4), ey - hs * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Endpoint dot
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 10;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(ex, ey, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ex, ey, 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Direction name label
    ctx.save();
    ctx.font = '7px Space Mono, monospace';
    ctx.fillStyle = color;
    ctx.shadowColor = '#fff'; ctx.shadowBlur = 4;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const labelR = R + 14;
    const lx2 = cx + dir.xVal * labelR, ly2 = cy - dir.yVal * labelR;
    ctx.fillText(dir.name.length > 12 ? dir.name.slice(0, 11) + '…' : dir.name, lx2, ly2);
    ctx.restore();
  }

  // ── Bottom panel: pair details + progress ────────────────────────────────────
  drawBottomPanel(x, y, w, h) {
    const { ctx, pairs, pairIdx, progress } = this;
    if (!pairs.length) return;
    panel(ctx, x, y, w, h, { r: 5 });

    const pair = pairs[pairIdx];
    const { a, b } = pair;
    const isMoser = pair.moser;

    const PAD = 10;
    const mid = x + w / 2;
    const colW = (w - PAD * 2) / 2 - 4;

    // ── Header row ───────────────────────────────────────────────────────────
    ctx.font = 'bold 9px Space Mono, monospace';
    ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`DIR PAIR ${pairIdx + 1} / ${pairs.length}`, x + PAD, y + 12);

    // Moser badge
    if (isMoser) {
      const mw = 48;
      roundRect(ctx, x + PAD + 112, y + 5, mw, 14, 3);
      ctx.fillStyle = '#111'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 8px Space Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('MOSER', x + PAD + 112 + mw / 2, y + 12);
    }

    // Nav arrows — always visible
    const arrY = y + 5;
    const arrH = 14;
    // Prev
    const prevX = mid - 36;
    roundRect(ctx, prevX, arrY, 30, arrH, 3);
    ctx.fillStyle = '#f0f0f0'; ctx.fill();
    ctx.strokeStyle = '#ccc'; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.fillStyle = '#555'; ctx.font = '9px Space Mono, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('◀', prevX + 15, arrY + arrH / 2);
    // Next
    const nextX = mid + 6;
    roundRect(ctx, nextX, arrY, 30, arrH, 3);
    ctx.fillStyle = '#f0f0f0'; ctx.fill();
    ctx.strokeStyle = '#ccc'; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.fillStyle = '#555';
    ctx.fillText('▶', nextX + 15, arrY + arrH / 2);
    // Store nav rects for click
    this._prevRect = { x: prevX, y: arrY, w: 30, h: arrH };
    this._nextRect = { x: nextX, y: arrY, w: 30, h: arrH };

    // Δθ
    const diff = (pair.angleDiff * 180 / Math.PI).toFixed(4);
    ctx.font = '8px Space Mono, monospace'; ctx.fillStyle = '#555';
    ctx.textAlign = 'right';
    ctx.fillText(`Δθ = ${diff}°`, x + w - PAD, y + 12);

    // ── Dir blocks ────────────────────────────────────────────────────────────
    const bx = x + PAD, by = y + 22, bh = h - 30;
    this._dirBlock(bx, by, colW, bh, a, '#111', true);
    this._dirBlock(mid + 4, by, colW, bh, b, '#555', false);

    // ── Progress bar ──────────────────────────────────────────────────────────
    const pbY = y + h - 4;
    ctx.fillStyle = '#eee';
    roundRect(ctx, x + PAD, pbY - 3, w - PAD * 2, 3, 1.5);
    ctx.fill();
    const pbc = isMoser ? '#111' : this.autoCycle ? '#888' : '#ddd';
    ctx.fillStyle = pbc;
    roundRect(ctx, x + PAD, pbY - 3, (w - PAD * 2) * (this.autoCycle ? progress : 0), 3, 1.5);
    ctx.fill();

    // Paused indicator
    if (!this.autoCycle) {
      ctx.font = '7px Space Mono, monospace'; ctx.fillStyle = '#ccc';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED — press space or click ▶/◀', x + w / 2, pbY - 8);
    }

    ctx.textBaseline = 'alphabetic';
  }

  _dirBlock(x, y, w, h, dir, color, dark) {
    const { ctx } = this;
    ctx.fillStyle = dark ? '#f4f4f4' : '#fafafa';
    ctx.strokeStyle = dark ? '#ccc' : '#eee';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.stroke();

    const lx = x + 7;
    let ly = y + 12;
    const lh = 13;

    ctx.fillStyle = color;
    ctx.font = 'bold 9px Space Mono, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('t = ' + truncate(dir.tLabel, Math.floor(w / 6)), lx, ly); ly += lh;

    ctx.fillStyle = '#555';
    ctx.font = '8px Space Mono, monospace';
    ctx.fillText('x = ' + truncate(dir.xLabel, Math.floor(w / 5.5)), lx, ly); ly += lh;
    ctx.fillText('y = ' + truncate(dir.yLabel, Math.floor(w / 5.5)), lx, ly); ly += lh;

    ctx.fillStyle = '#999';
    ctx.fillText('θ = ' + (dir.angle * 180 / Math.PI).toFixed(3) + '°', lx, ly);
    ctx.textBaseline = 'alphabetic';
  }
}

// ── Girth: shortest cycle length via BFS ──────────────────────────────────────
function computeGirth({ vertices, edges }, limit = 80) {
  const n = Math.min(vertices.length, limit);
  const adj = Array.from({ length: n }, () => []);
  for (const [i, j] of edges) {
    if (i < n && j < n) { adj[i].push(j); adj[j].push(i); }
  }
  let girth = Infinity;
  for (let s = 0; s < n && girth > 3; s++) {
    const dist = new Int32Array(n).fill(-1);
    const parent = new Int32Array(n).fill(-1);
    dist[s] = 0;
    const q = [s];
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      for (const v of adj[u]) {
        if (dist[v] === -1) { dist[v] = dist[u]+1; parent[v] = u; q.push(v); }
        else if (parent[u] !== v) {
          const cycle = dist[u] + dist[v] + 1;
          if (cycle < girth) girth = cycle;
        }
      }
    }
  }
  return girth === Infinity ? Infinity : girth;
}

// ── Independence number estimate (greedy) ────────────────────────────────────
function estimateIndependence({ vertices, edges }) {
  const n = vertices.length;
  const adj = Array.from({ length: n }, () => new Set());
  for (const [i, j] of edges) { adj[i].add(j); adj[j].add(i); }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => adj[a].size - adj[b].size);
  const inSet = new Uint8Array(n);
  const excluded = new Uint8Array(n);
  let count = 0;
  for (const v of order) {
    if (!excluded[v]) { inSet[v] = 1; count++; for (const u of adj[v]) excluded[u] = 1; }
  }
  return count;
}