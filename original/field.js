// Exact arithmetic in Q(sqrt(2), sqrt(3), sqrt(5), sqrt(11))
// Basis: 16 elements indexed by subsets of {2,3,5,11}
// Index encodes which primes appear: bit0=sqrt(2), bit1=sqrt(3), bit2=sqrt(5), bit3=sqrt(11)

const PRIMES = [2, 3, 5, 11];

export const BASIS_LABELS = (() => {
  const labels = [];
  for (let i = 0; i < 16; i++) {
    const parts = PRIMES.filter((_, k) => i & (1 << k));
    if (parts.length === 0) labels.push('1');
    else labels.push('√(' + parts.reduce((a, b) => a * b, 1) + ')');
  }
  return labels;
})();

// Multiply two basis elements (by index), returns {index, coeff}
function basisMul(i, j) {
  const intersection = i & j;
  const coeff = PRIMES.reduce((acc, p, k) => (intersection & (1 << k)) ? acc * p : acc, 1);
  const resultIdx = i ^ j;
  return { idx: resultIdx, coeff };
}

// The radical multiplication table is exact; coefficients use IEEE-754 numbers.
// Cache the basis products and embeddings rather than rebuilding them in hot loops.
const PRODUCTS = Array.from({ length: 256 }, (_, n) => basisMul(n >> 4, n & 15));
const EMBEDDING = Array.from({ length: 16 }, (_, i) =>
  Math.sqrt(PRIMES.reduce((v, p, bit) => (i & (1 << bit)) ? v * p : v, 1)));

export function zero() { return new Array(16).fill(0); }
export function one() { const v = zero(); v[0] = 1; return v; }

export function fromRational(n) {
  const v = zero();
  v[0] = n;
  return v;
}

export function fromBasis(idx, coeff = 1) {
  const v = zero();
  v[idx] = coeff;
  return v;
}

export function add(a, b) {
  return a.map((x, i) => x + b[i]);
}

export function sub(a, b) {
  return a.map((x, i) => x - b[i]);
}

export function scale(a, s) {
  return a.map(x => x * s);
}

export function mul(a, b) {
  const result = zero();
  for (let i = 0; i < 16; i++) {
    if (a[i] === 0) continue;
    for (let j = 0; j < 16; j++) {
      if (b[j] === 0) continue;
      const { idx, coeff } = PRODUCTS[(i << 4) | j];
      result[idx] += a[i] * b[j] * coeff;
    }
  }
  return result;
}

export function neg(a) { return a.map(x => -x); }

// Numerical evaluation
export function evaluate(a) {
  // Compensated summation reduces cancellation in mixed-sign radical sums.
  let sum = 0, correction = 0;
  for (let i = 0; i < 16; i++) {
    const term = a[i] * EMBEDDING[i] - correction;
    const next = sum + term;
    correction = (next - sum) - term;
    sum = next;
  }
  return sum;
}

// Division: a / b — uses numerical inverse (b must be nonzero)
// For exact division by a rational, use scale(a, 1/r)
// For general exact division in this field we'd need the norm trick;
// here we compute numerically to get a rational approximation that works for display
export function div(a, b) {
  // Use conjugate-based exact inversion for elements in subfields
  // General: b * conj(b) lands in a smaller field; recurse.
  // For display purposes we keep coefficients as floats so numeric division works:
  const bVal = evaluate(b);
  if (Math.abs(bVal) < 1e-12) throw new Error('Division by zero');
  // scale each component of a by 1/bVal only works if b is rational
  // For general division, do it symbolically via the norm
  return divExact(a, b);
}

// Exact division using the tower of quadratic extensions
// Q(√2,√3,√5,√11) has degree 16 over Q
// We conjugate over each generator to get the norm down to Q
function conjugate(a, bit) {
  return a.map((c, i) => (i & bit) ? -c : c);
}

function divExact(a, b) {
  // Multiply numerator and denominator by conjugates over each sqrt generator
  // to reduce denominator to a rational
  let num = a.slice();
  let den = b.slice();

  for (let bit = 1; bit < 16; bit <<= 1) {
    const conjDen = conjugate(den, bit);
    num = mul(num, conjDen);
    den = mul(den, conjDen);
  }
  // den should now be purely rational (index 0)
  const d = den[0];
  if (Math.abs(d) < 1e-14) throw new Error('Singular denominator');
  return scale(num, 1 / d);
}

// Format a field element as a human-readable string
export function format(a, precision = 4) {
  const terms = [];
  for (let i = 0; i < 16; i++) {
    const c = a[i];
    if (Math.abs(c) < 1e-10) continue;
    const label = BASIS_LABELS[i];
    const cStr = parseFloat(c.toFixed(precision));
    if (label === '1') terms.push(`${cStr}`);
    else if (Math.abs(c - 1) < 1e-10) terms.push(label);
    else if (Math.abs(c + 1) < 1e-10) terms.push(`-${label}`);
    else terms.push(`${cStr}·${label}`);
  }
  return terms.length === 0 ? '0' : terms.join(' + ').replace(/\+ -/g, '− ');
}