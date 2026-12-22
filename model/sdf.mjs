// Küçük mesafe-alanı (SDF) araç kutusu. Birim: mm.

export const len2 = (a, b) => Math.sqrt(a * a + b * b);

/** Kesişim, r yarıçaplı gerçek pahlı köşe ile. */
export function rmax(a, b, r) {
  const ua = a + r, ub = b + r;
  const m = a > b ? a : b;
  return Math.min(-r, m) + len2(ua > 0 ? ua : 0, ub > 0 ? ub : 0);
}

/** Birleşim, r yarıçaplı yumuşak geçiş ile. */
export function rmin(a, b, r) {
  const ua = r - a, ub = r - b;
  const m = a < b ? a : b;
  return Math.max(r, m) - len2(ua > 0 ? ua : 0, ub > 0 ? ub : 0);
}

/** Sonsuz türevlenebilir yumuşak maksimum: yansımalar kırılmadan akar. */
export function smax(a, b, k) {
  const d = Math.abs(a - b) / k;
  return (a > b ? a : b) + (d > 36 ? 0 : k * Math.log1p(Math.exp(-d)));
}

/** Yuvarlatılmış dikdörtgen, 2B. */
export function rbox2(x, y, hx, hy, r) {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r;
  return len2(qx > 0 ? qx : 0, qy > 0 ? qy : 0) + Math.min(Math.max(qx, qy), 0) - r;
}

/** C2 sürekli doğal kübik eğri, hızlı tablo ile. f(x) ve f.d(x) verir. */
export function curve(points) {
  const n = points.length, X = points.map(p => p[0]), Y = points.map(p => p[1]);
  const a = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n), m = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    const h0 = X[i] - X[i - 1], h1 = X[i + 1] - X[i];
    const diag = 2 * (h0 + h1) - h0 * (c[i - 1] || 0);
    c[i] = h1 / diag;
    d[i] = (6 * ((Y[i + 1] - Y[i]) / h1 - (Y[i] - Y[i - 1]) / h0) - h0 * (d[i - 1] || 0)) / diag;
  }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  const N = 800, lo = X[0], hi = X[n - 1], st = (hi - lo) / N;
  const F = new Float64Array(N + 1), D = new Float64Array(N + 1);
  for (let k = 0, i = 0; k <= N; k++) {
    const x = lo + k * st;
    while (i < n - 2 && x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], A = (X[i + 1] - x) / h, B = (x - X[i]) / h;
    F[k] = A * Y[i] + B * Y[i + 1] + ((A ** 3 - A) * m[i] + (B ** 3 - B) * m[i + 1]) * h * h / 6;
    D[k] = (Y[i + 1] - Y[i]) / h + ((1 - 3 * A * A) * m[i] + (3 * B * B - 1) * m[i + 1]) * h / 6;
  }
  const f = x => {
    if (x <= lo) return F[0] + (x - lo) * D[0];
    if (x >= hi) return F[N] + (x - hi) * D[N];
    const u = (x - lo) / st, k = Math.min(u | 0, N - 1), t = u - k, s = 1 - t;
    return F[k] * s * s * (1 + 2 * t) + D[k] * st * t * s * s + F[k + 1] * t * t * (3 - 2 * t) - D[k + 1] * st * t * t * s;
  };
  f.d = x => {
    if (x <= lo) return D[0];
    if (x >= hi) return D[N];
    const u = (x - lo) / st, k = Math.min(u | 0, N - 1), t = u - k;
    return D[k] * (1 - t) + D[k + 1] * t;
  };
  return f;
}
