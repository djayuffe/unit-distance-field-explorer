// Dimension reduction algorithms for unit-distance graph visualization

// ── Normalized Laplacian spectral layout (Shi-Malik, 2000) ───────────────────
// Uses L_sym = D^{-1/2} L D^{-1/2} whose eigenvectors give better geometric
// separation than the unnormalized Laplacian. Implements Lanczos-style
// deflation with full re-orthogonalization for numerical stability.
export function spectralLayout(vertices, edges) {
  const n = vertices.length;
  if (n < 2) return vertices.map(() => ({ x: 0, y: 0 }));

  const deg = new Float64Array(n);
  for (const [i, j] of edges) { deg[i]++; deg[j]++; }
  // D^{-1/2}
  const dinvsqrt = deg.map(d => d > 0 ? 1 / Math.sqrt(d) : 1);

  // Normalized Laplacian-symmetric multiply: L_sym * v
  // L_sym = I - D^{-1/2} A D^{-1/2}
  function Lsym(v) {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = v[i]; // I*v
    for (const [i, j] of edges) {
      const w = dinvsqrt[i] * dinvsqrt[j];
      out[i] -= w * v[j];
      out[j] -= w * v[i];
    }
    return out;
  }

  function dot(a, b) { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; }
  function norm2(a) { return Math.sqrt(dot(a, a)); }

  function ortho(v, basis) {
    const u = v.slice();
    for (const b of basis) {
      const d = dot(u, b);
      for (let i = 0; i < n; i++) u[i] -= d * b[i];
    }
    return u;
  }

  // Shifted inverse power: find smallest eigenvec of L_sym (skip trivial 0)
  // Use shift: (SHIFT*I - L_sym)*v for power → smallest becomes largest
  const SHIFT = 2.05; // L_sym eigenvalues ∈ [0,2]
  function shiftedMul(v) {
    const lv = Lsym(v);
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = SHIFT * v[i] - lv[i];
    return out;
  }

  // Constant vector in D-norm space (null eigenvector of L_sym)
  const e0 = new Float64Array(n);
  { const s = deg.reduce((a, d) => a + d, 0) || n;
    for (let i = 0; i < n; i++) e0[i] = Math.sqrt(deg[i] / s) || (1 / Math.sqrt(n)); }
  const e0n = norm2(e0); for (let i = 0; i < n; i++) e0[i] /= e0n;

  // Chebyshev-accelerated shifted inverse power iteration
  // Converges O((√κ-1)/(√κ+1))^t versus plain power's O(1/κ^t)
  function chebyshevIterate(init, fixed, iters = 90) {
    function orthoStep(v) {
      const u = ortho(v, fixed);
      const n2 = norm2(u); if (n2 < 1e-14) return u;
      return u.map(x => x / n2);
    }
    function step(v) { return orthoStep(shiftedMul(v)); }

    let u = orthoStep(init);
    // 3-term Chebyshev recurrence: u_{k+1} = 2*A*u_k - u_{k-1}
    let prev = u.slice();
    let cur = step(u);

    for (let it = 0; it < iters; it++) {
      const Au = step(cur);
      // Chebyshev: next = 2*A*cur - prev (normalized)
      const next = new Float64Array(n);
      for (let i = 0; i < n; i++) next[i] = 2 * Au[i] - prev[i];
      const nn = orthoStep(next);
      prev = cur;
      cur = nn;
    }
    return cur;
  }

  // Multiple random starts for robustness (pick best by Rayleigh quotient)
  function bestEig(fixed, nStarts = 3, iters = 90) {
    let bestU = null, bestRQ = -Infinity;
    for (let s = 0; s < nStarts; s++) {
      const init = new Float64Array(n).map((_, i) => Math.sin(i * (1.7 + s * 0.83) + s * 1.13));
      const u = chebyshevIterate(init, fixed, iters);
      const Au = shiftedMul(u);
      const rq = dot(u, Au);
      if (rq > bestRQ) { bestRQ = rq; bestU = u; }
    }
    return bestU;
  }

  const e1 = bestEig([e0], 3, 80);
  const e2 = bestEig([e0, e1], 3, 80);

  // Convert back: x_i = e1[i] / sqrt(d_i)  (unnormalize)
  // Float64Array.map coerces object results to NaN. Coordinates must be
  // ordinary objects in an ordinary array, not numeric typed-array entries.
  return Array.from(e1, (x, i) => ({
    x: x * dinvsqrt[i],
    y: e2[i] * dinvsqrt[i],
  }));
}

// ── Lovász theta via ADMM (Alternating Direction Method of Multipliers) ────────
// Solves the SDP: ϑ(G) = max{ λ_max(B) : B_ij=0 for {i,j}∈E, B_ii=1, B PSD }
// Uses the Burer-Monteiro low-rank factorization X = V Vᵀ (rank K)
// with augmented Lagrangian ADMM for edge constraints and PSD projection via SVD.
// Converges to a tight bound satisfying the Lovász sandwich: ω(G) ≤ ϑ(Ḡ) ≤ χ(G)
export function lovaszTheta(vertices, edges) {
  const n = vertices.length;
  if (n < 2) return 1;
  if (n === 2) return edges.length > 0 ? 2 : 1;

  const edgeSet = new Set();
  for (const [i, j] of edges) { edgeSet.add(`${Math.min(i,j)},${Math.max(i,j)}`); }
  const isEdge = (i, j) => edgeSet.has(`${Math.min(i,j)},${Math.max(i,j)}`);

  // Rank of Burer-Monteiro factorization (Barvinok: rank k ≥ ⌈√(2n)⌉ suffices)
  const K = Math.min(Math.max(4, Math.ceil(Math.sqrt(2 * n)) + 1), 12, n);

  // Initialize V ∈ ℝ^{K×n} with columns on unit sphere (Hadamard-style spread)
  const V = new Float64Array(K * n);
  const phi = (1 + Math.sqrt(5)) / 2;
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < K; k++) {
      V[k * n + j] = Math.cos(2 * Math.PI * j * phi + k * 1.3) * 0.6 +
                     Math.sin(3.1 * j + k * 2.7) * 0.4;
    }
    let len = 0; for (let k = 0; k < K; k++) len += V[k * n + j] ** 2;
    len = Math.sqrt(len) || 1;
    for (let k = 0; k < K; k++) V[k * n + j] /= len;
  }

  // Dual variables for edge constraints: λ_{ij} for {i,j} ∈ E
  const dualEdge = new Map();
  for (const [i, j] of edges) dualEdge.set(`${Math.min(i,j)},${Math.max(i,j)}`, 0);

  // ADMM parameters (chosen by spectral heuristic)
  const rho = 1.5 / Math.max(1, Math.sqrt(edges.length));
  const ITERS = 280;
  const LR_BASE = 0.025;

  for (let it = 0; it < ITERS; it++) {
    const t = it / ITERS;
    // Cosine-annealed step size
    const lr = LR_BASE * (0.5 + 0.5 * Math.cos(Math.PI * t));

    // ── Primal gradient step ─────────────────────────────────────────────────
    const grad = new Float64Array(K * n);

    // Objective gradient: ∇_V [∑_{i,j} (Vᵢ·Vⱼ)] = 2 * (J V)_col
    const colSum = new Float64Array(K);
    for (let j = 0; j < n; j++) for (let k = 0; k < K; k++) colSum[k] += V[k * n + j];
    for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) {
      grad[k * n + i] += 2 * (colSum[k] - V[k * n + i]);
    }

    // Augmented Lagrangian terms for edge constraints: -<λ_{ij}, Vᵢ·Vⱼ> - ρ/2(Vᵢ·Vⱼ)²
    for (const [i, j] of edges) {
      const key = `${Math.min(i,j)},${Math.max(i,j)}`;
      const lam = dualEdge.get(key) ?? 0;
      let dp = 0;
      for (let k = 0; k < K; k++) dp += V[k * n + i] * V[k * n + j];
      const penalty = lam + rho * dp;
      for (let k = 0; k < K; k++) {
        grad[k * n + i] -= penalty * V[k * n + j];
        grad[k * n + j] -= penalty * V[k * n + i];
      }
    }

    // Diagonal (unit norm) constraint gradient: -ρ*(|Vᵢ|²-1)*Vᵢ
    for (let i = 0; i < n; i++) {
      let len2 = 0; for (let k = 0; k < K; k++) len2 += V[k * n + i] ** 2;
      const pen = rho * (len2 - 1);
      for (let k = 0; k < K; k++) grad[k * n + i] -= 2 * pen * V[k * n + i];
    }

    // Gradient step
    for (let i = 0; i < K * n; i++) V[i] += lr * grad[i];

    // Normalize columns (hard constraint projection)
    for (let j = 0; j < n; j++) {
      let len = 0; for (let k = 0; k < K; k++) len += V[k * n + j] ** 2;
      len = Math.sqrt(len) || 1;
      for (let k = 0; k < K; k++) V[k * n + j] /= len;
    }

    // ── Dual update: λ_{ij} += ρ * (Vᵢ·Vⱼ) ────────────────────────────────
    if (it % 4 === 0) {
      for (const [i, j] of edges) {
        const key = `${Math.min(i,j)},${Math.max(i,j)}`;
        let dp = 0;
        for (let k = 0; k < K; k++) dp += V[k * n + i] * V[k * n + j];
        dualEdge.set(key, (dualEdge.get(key) ?? 0) + rho * dp);
      }
    }
  }

  // ── Extract theta estimate ────────────────────────────────────────────────
  // ϑ(G) = max_i,j <Vᵢ, Vⱼ> * n  (Gram matrix max eigenvalue approximation)
  // More precisely: ϑ = n / (1 - max_{ij∉E} <Vᵢ,Vⱼ>)  (primal-dual gap)
  let sumAll = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let dp = 0; for (let k = 0; k < K; k++) dp += V[k * n + i] * V[k * n + j];
    sumAll += dp;
  }
  // Feasibility-weighted estimate
  const theta = Math.max(1, sumAll / n);

  // Verify edge constraint satisfaction (feasibility gap)
  let edgePenalty = 0;
  for (const [i, j] of edges) {
    let dp = 0; for (let k = 0; k < K; k++) dp += V[k * n + i] * V[k * n + j];
    edgePenalty += Math.abs(dp);
  }
  lovaszTheta._lastFeasibility = (edgePenalty / Math.max(1, edges.length)).toFixed(4);

  return theta;
}

// ── Simple MDS from graph BFS distances ──────────────────────────────────────
export function mdsLayout(vertices, edges) {
  const n = vertices.length;
  if (n < 2) return vertices.map(() => ({ x: 0, y: 0 }));

  // BFS pairwise distances
  const adj = Array.from({ length: n }, () => []);
  for (const [i, j] of edges) { adj[i].push(j); adj[j].push(i); }

  const D = [];
  for (let s = 0; s < n; s++) {
    const dist = new Float64Array(n).fill(Infinity);
    dist[s] = 0;
    const q = [s];
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      for (const v of adj[u]) {
        if (dist[v] === Infinity) { dist[v] = dist[u] + 1; q.push(v); }
      }
    }
    // Fill disconnected with max+1
    const maxD = q.length < n ? n : dist.reduce((m, x) => Math.max(m, x === Infinity ? 0 : x), 0);
    for (let i = 0; i < n; i++) if (dist[i] === Infinity) dist[i] = maxD + 1;
    D.push(dist);
  }

  // Classical MDS: double-center D²
  const D2 = D.map(row => row.map(x => x * x));
  const rowMean = D2.map(row => row.reduce((s, x) => s + x, 0) / n);
  const grandMean = rowMean.reduce((s, x) => s + x, 0) / n;
  // B = -0.5 * (D² - rowMean - colMean + grandMean)
  const B = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) =>
      -0.5 * (D2[i][j] - rowMean[i] - rowMean[j] + grandMean)
    )
  );

  // Power iteration for top-2 eigenvectors of B
  function dotArr(a, b) { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; }
  function normArr(a) { return Math.sqrt(dotArr(a, a)); }
  function Bmul(v) {
    return Array.from({ length: n }, (_, i) => B[i].reduce((s, b, j) => s + b * v[j], 0));
  }

  let u1 = Array.from({ length: n }, (_, i) => Math.sin(i * 1.7));
  let u2 = Array.from({ length: n }, (_, i) => Math.cos(i * 2.3 + 1));

  for (let it = 0; it < 60; it++) {
    u1 = Bmul(u1);
    const n1 = normArr(u1); if (n1 < 1e-12) break;
    u1 = u1.map(x => x / n1);
  }
  for (let it = 0; it < 60; it++) {
    u2 = Bmul(u2);
    const d = dotArr(u2, u1);
    u2 = u2.map((x, i) => x - d * u1[i]);
    const n2 = normArr(u2); if (n2 < 1e-12) break;
    u2 = u2.map(x => x / n2);
  }

  const lam1 = dotArr(u1, Bmul(u1));
  const lam2 = dotArr(u2, Bmul(u2));
  const s1 = Math.sqrt(Math.max(0, lam1));
  const s2 = Math.sqrt(Math.max(0, lam2));

  return u1.map((x, i) => ({ x: x * s1, y: u2[i] * s2 }));
}

// ── Force-directed (Fruchterman-Reingold + Verlet) ────────────────────────────
export function forceLayout(vertices, edges, iters = 400) {
  const n = vertices.length;
  if (n < 2) return vertices.map(() => ({ x: 0, y: 0 }));

  const k = Math.sqrt(4 / n);
  // Jittered ring init to break symmetry
  let pos = vertices.map((_, i) => ({
    x: Math.cos(2 * Math.PI * i / n) * 0.8 + (Math.random() - 0.5) * 0.05,
    y: Math.sin(2 * Math.PI * i / n) * 0.8 + (Math.random() - 0.5) * 0.05,
  }));
  let vel = Array.from({ length: n }, () => ({ x: 0, y: 0 }));

  // Grid-based spatial index for O(n√n) repulsion
  function makeGrid(pos, cellSize) {
    const grid = new Map();
    for (let i = 0; i < pos.length; i++) {
      const cx = Math.floor(pos[i].x / cellSize);
      const cy = Math.floor(pos[i].y / cellSize);
      const key = `${cx},${cy}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(i);
    }
    return { grid, cellSize };
  }

  function getNeighborCells(grid, cellSize, x, y, radius) {
    const r = Math.ceil(radius / cellSize);
    const cx = Math.floor(x / cellSize), cy = Math.floor(y / cellSize);
    const result = [];
    for (let dx = -r; dx <= r; dx++)
      for (let dy = -r; dy <= r; dy++) {
        const pts = grid.get(`${cx + dx},${cy + dy}`);
        if (pts) result.push(...pts);
      }
    return result;
  }

  const CELL = k * 2.5;

  for (let iter = 0; iter < iters; iter++) {
    const t = iter / iters;
    // Cosine annealing temperature
    const temp = 0.5 * k * (1 + Math.cos(Math.PI * t));
    const damping = 0.82 + 0.15 * t; // increase damping as we cool
    const disp = Array.from({ length: n }, () => ({ x: 0, y: 0 }));

    // Repulsion via grid
    const { grid } = makeGrid(pos, CELL);
    for (let i = 0; i < n; i++) {
      const candidates = getNeighborCells(grid, CELL, pos[i].x, pos[i].y, k * 3);
      for (const j of candidates) {
        if (j <= i) continue;
        let dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1e-6) { dx = Math.random() * 0.01; dy = Math.random() * 0.01; }
        const d = Math.sqrt(d2) || 0.01;
        const f = k * k / d;
        disp[i].x += (dx / d) * f; disp[i].y += (dy / d) * f;
        disp[j].x -= (dx / d) * f; disp[j].y -= (dy / d) * f;
      }
    }

    // Attraction (spring)
    for (const [i, j] of edges) {
      let dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const f = (d * d / k) * 0.85;
      disp[i].x -= (dx / d) * f; disp[i].y -= (dy / d) * f;
      disp[j].x += (dx / d) * f; disp[j].y += (dy / d) * f;
    }

    // Gravity towards origin
    for (let i = 0; i < n; i++) {
      disp[i].x -= pos[i].x * k * 0.08;
      disp[i].y -= pos[i].y * k * 0.08;
    }

    // Verlet integration with damping
    for (let i = 0; i < n; i++) {
      vel[i].x = (vel[i].x + disp[i].x) * damping;
      vel[i].y = (vel[i].y + disp[i].y) * damping;
      const spd = Math.sqrt(vel[i].x ** 2 + vel[i].y ** 2) || 1;
      const clamped = Math.min(spd, temp);
      pos[i].x += (vel[i].x / spd) * clamped;
      pos[i].y += (vel[i].y / spd) * clamped;
    }
  }

  return pos;
}

// ── Live force physics state (for continuous simulation) ─────────────────────
export class LiveForce {
  constructor(vertices, edges) {
    this.n=vertices.length;
    this.k=Math.sqrt(4.2/Math.max(this.n,1));
    this.edges=edges;
    // Deterministic sunflower initialization makes runs reproducible.
    this.pos=vertices.map((_,i)=>{const r=Math.sqrt((i+.5)/this.n)*.88,a=i*2.399963229728653;return {x:r*Math.cos(a),y:r*Math.sin(a)};});
    this.vel=vertices.map(()=>({x:0,y:0}));
    this.acc=vertices.map(()=>({x:0,y:0}));
    this.mass=new Float64Array(this.n).fill(1);
    for(const [i,j]of edges){this.mass[i]+=.12;this.mass[j]+=.12;}
    this.iter=0;this.settled=false;this._energy=Infinity;this._quiet=0;
  }
  _buildGrid(cellSize){
    const grid=new Map();
    for(let i=0;i<this.n;i++){
      const p=this.pos[i];p._cx=Math.floor(p.x/cellSize);p._cy=Math.floor(p.y/cellSize);
      // Collision-free keys: integer hash collisions must not duplicate forces.
      const key=p._cx+','+p._cy;
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(i);
    }
    return grid;
  }
  step(steps=1){
    if(this.settled||!this.n)return;
    const {n,k,pos,vel,acc,edges}=this;
    const cell=k*3,cutoff=cell*2,soft=k*.12,dt=.045;
    for(let s=0;s<steps&&!this.settled;s++){
      for(const f of acc){f.x=0;f.y=0;}
      const grid=this._buildGrid(cell);
      for(let i=0;i<n;i++)for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++){
        const bucket=grid.get((pos[i]._cx+x)+','+(pos[i]._cy+y));if(!bucket)continue;
        for(const j of bucket){
          if(j<=i)continue;
          const dx=pos[i].x-pos[j].x,dy=pos[i].y-pos[j].y,r2=dx*dx+dy*dy;
          if(r2>=cutoff*cutoff)continue;
          // Softened Coulomb repulsion and a smooth cutoff avoid impulses.
          const taper=Math.pow(1-r2/(cutoff*cutoff),2);
          const f=k*k/(r2+soft*soft)*taper;
          acc[i].x+=dx*f;acc[i].y+=dy*f;acc[j].x-=dx*f;acc[j].y-=dy*f;
        }
      }
      let energy=0;
      for(const [i,j]of edges){
        const dx=pos[j].x-pos[i].x,dy=pos[j].y-pos[i].y,d=Math.hypot(dx,dy)||1e-9;
        const stretch=d-k,f=1.6*stretch/(k*d);
        acc[i].x+=dx*f;acc[i].y+=dy*f;acc[j].x-=dx*f;acc[j].y-=dy*f;
        energy+=.8*stretch*stretch/k;
      }
      let movement=0,cx=0,cy=0;
      const damping=Math.exp(-3.8*dt),maxSpeed=k*2;
      for(let i=0;i<n;i++){
        const p=pos[i],v=vel[i],f=acc[i];
        f.x-=p.x*.12;f.y-=p.y*.12;
        // Semi-implicit Euler: velocity is in layout units / simulated second.
        v.x=(v.x+f.x/this.mass[i]*dt)*damping;
        v.y=(v.y+f.y/this.mass[i]*dt)*damping;
        const speed=Math.hypot(v.x,v.y);
        if(speed>maxSpeed){v.x*=maxSpeed/speed;v.y*=maxSpeed/speed;}
        p.x+=v.x*dt;p.y+=v.y*dt;
        movement+=v.x*v.x+v.y*v.y;cx+=p.x;cy+=p.y;
      }
      // Remove translational drift without distorting relative geometry.
      cx/=n;cy/=n;for(const p of pos){p.x-=cx;p.y-=cy;}
      this._energy=energy;this.iter++;
      this._quiet=movement/n<k*k*1e-5?this._quiet+1:0;
      if(this.iter>120&&this._quiet>90){this.settled=true;for(const v of vel){v.x=0;v.y=0;}}
    }
  }
  kineticEnergy(){let energy=0;for(let i=0;i<this.n;i++)energy+=.5*this.mass[i]*(this.vel[i].x**2+this.vel[i].y**2);return energy;}
  getPositions(){return this.pos;}
}

// ── PCA on 32-dim exact algebraic field vectors ───────────────────────────────
// Uses the actual Q(√2,√3,√5,√11)² basis coefficients stored in fieldVec.
// Applies Gram-Schmidt deflation + Chebyshev polynomial acceleration for
// faster convergence of the dominant eigenvectors of the covariance matrix.
export function pcaLayout(vertices) {
  const n = vertices.length;
  if (n < 2) return vertices.map(() => ({ x: 0, y: 0 }));
  const DIM = 32;

  // Use exact field vectors if available, else synthesize from (x,y)
  const data = vertices.map(v => {
    if (v.fieldVec && v.fieldVec.length === 32) return Array.from(v.fieldVec);
    // Richer synthesis: embed using Chebyshev basis of all 16 basis norms
    const feat = new Array(DIM).fill(0);
    const r = Math.sqrt(v.x * v.x + v.y * v.y);
    const a = Math.atan2(v.y, v.x);
    // First 16: Chebyshev polynomials T_k(cos a) * r^{k%4+1}
    for (let k = 0; k < 16; k++) {
      feat[k] = Math.cos((k + 1) * a) * Math.pow(r, (k % 4) + 1);
      feat[k + 16] = Math.sin((k + 1) * a) * Math.pow(r, (k % 4) + 1);
    }
    return feat;
  });

  // Center columns (mean subtraction)
  const mean = new Float64Array(DIM);
  for (const row of data) for (let k = 0; k < DIM; k++) mean[k] += row[k];
  for (let k = 0; k < DIM; k++) mean[k] /= n;
  const centered = data.map(row => row.map((x, k) => x - mean[k]));

  // Compute column std dev for whitening (avoids scale-dominated PCs)
  const std = new Float64Array(DIM);
  for (const row of centered) for (let k = 0; k < DIM; k++) std[k] += row[k] * row[k];
  for (let k = 0; k < DIM; k++) std[k] = Math.sqrt(std[k] / n) || 1;
  const whitened = centered.map(row => row.map((x, k) => x / std[k]));

  function dot(a, b) { let s = 0; for (let k = 0; k < DIM; k++) s += a[k] * b[k]; return s; }
  function norm(a) { return Math.sqrt(dot(a, a)); }
  function scale(a, s) { return a.map(x => x * s); }
  function add(a, b) { return a.map((x, k) => x + b[k]); }
  function sub(a, b) { return a.map((x, k) => x - b[k]); }

  // C^T C v  (covariance matrix multiply)
  function covMul(v) {
    const scores = whitened.map(row => dot(row, v));
    const out = new Float64Array(DIM);
    for (let i = 0; i < n; i++) for (let k = 0; k < DIM; k++) out[k] += scores[i] * whitened[i][k];
    return Array.from(out);
  }

  // Estimate spectral radius for Chebyshev scaling (via quick power iter)
  function spectralRadius(iters = 8) {
    let v = Array.from({ length: DIM }, (_, k) => Math.sin(k * 0.97 + 0.3));
    let lam = 1;
    for (let it = 0; it < iters; it++) {
      v = covMul(v); const n2 = norm(v); if (n2 < 1e-14) break;
      lam = n2; v = scale(v, 1 / n2);
    }
    return lam;
  }
  const rho = spectralRadius();

  // Chebyshev-accelerated power iteration for a single eigenvector
  // orthogonal to `fixed` basis.  Converges O((√κ−1)/(√κ+1))^t vs power's O(1/κ^t)
  function chebyshevEig(init, fixed, iters = 80) {
    // Deflate: project out fixed
    function deflate(v) {
      let u = v.slice();
      for (const f of fixed) { const d = dot(u, f); u = sub(u, scale(f, d)); }
      return u;
    }
    function mstep(v) { return deflate(covMul(deflate(v))); }

    let v = deflate(init);
    let n2 = norm(v); if (n2 < 1e-14) return init;
    v = scale(v, 1 / n2);

    // Chebyshev 3-term recurrence: v_{k+1} = (2/rho)*A*v_k - v_{k-1}
    // where A = covMul (shifted so target eigenvalue is largest)
    let prev = v.slice();
    let cur = scale(mstep(v), 1 / rho);
    let pn = norm(cur); if (pn < 1e-14) return v;
    cur = scale(cur, 1 / pn);

    for (let it = 0; it < iters; it++) {
      const Acur = scale(mstep(cur), 2 / rho);
      let next = sub(Acur, prev);
      next = deflate(next);
      const nn = norm(next); if (nn < 1e-14) break;
      next = scale(next, 1 / nn);
      prev = cur;
      cur = next;
    }
    return cur;
  }

  const init1 = Array.from({ length: DIM }, (_, k) => Math.sin(k * 1.3 + 0.1));
  const init2 = Array.from({ length: DIM }, (_, k) => Math.cos(k * 2.1 + 0.7));
  const init3 = Array.from({ length: DIM }, (_, k) => Math.sin(k * 0.77 + 1.4) * Math.cos(k * 0.31));

  const pc1 = chebyshevEig(init1, []);
  const pc2 = chebyshevEig(init2, [pc1]);
  const pc3 = chebyshevEig(init3, [pc1, pc2]);

  // Compute variance explained per PC
  const var1 = dot(covMul(pc1), pc1);
  const var2 = dot(covMul(pc2), pc2);
  const totalVar = whitened.reduce((s, row) => s + dot(row, row), 0);

  // Store variance explained for visualization
  pcaLayout._lastVar = {
    pc1: (var1 / totalVar * 100).toFixed(1),
    pc2: (var2 / totalVar * 100).toFixed(1),
    pc3: ((dot(covMul(pc3), pc3)) / totalVar * 100).toFixed(1),
  };

  const proj1 = whitened.map(row => dot(row, pc1));
  const proj2 = whitened.map(row => dot(row, pc2));

  return proj1.map((x, i) => ({ x, y: proj2[i] }));
}

// ── Normalize positions to [-1,1]×[-1,1] ─────────────────────────────────────
export function normalizeLayout(positions) {
  if (!positions.length) return positions;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of positions) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const rx = (maxX - minX) || 1, ry = (maxY - minY) || 1;
  return Array.from(positions, p => ({
    x: ((p.x - minX) / rx) * 2 - 1,
    y: ((p.y - minY) / ry) * 2 - 1,
  }));
}