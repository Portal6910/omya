import { parentPort } from 'node:worker_threads';
import { PARTS, assembled } from './parts.mjs';

const B = 8;                                   // blok başına hücre
const fn = name => name === '*' ? assembled : PARTS[name].f;

function sample({ name, sab, o, h, n, from, to }) {
  const f = fn(name), out = new Float32Array(sab), [nx, ny, nz] = n;
  const bx = (nx - 1) / B, by = (ny - 1) / B;
  const half = h * B * Math.sqrt(3) / 2;
  for (let id = from; id < to; id++) {
    const i = id % bx, j = ((id / bx) | 0) % by, k = (id / (bx * by)) | 0;
    const c = f(o[0] + (i + .5) * B * h, o[1] + (j + .5) * B * h, o[2] + (k + .5) * B * h);
    const active = Math.abs(c) < half * 1.7;
    const far = Math.sign(c) * Math.max(Math.abs(c) - half, h);
    const x1 = i === bx - 1 ? B : B - 1, y1 = j === by - 1 ? B : B - 1, z1 = k === (nz - 1) / B - 1 ? B : B - 1;
    for (let c2 = 0; c2 <= z1; c2++) for (let b = 0; b <= y1; b++) {
      let p = ((k * B + c2) * ny + j * B + b) * nx + i * B;
      const y = o[1] + (j * B + b) * h, z = o[2] + (k * B + c2) * h;
      for (let a = 0; a <= x1; a++, p++) out[p] = active ? f(o[0] + (i * B + a) * h, y, z) : far;
    }
  }
}

/** Surface nets: her sınır hücresine bir köşe, her geçişe bir dörtgen. */
function nets({ sab, o, h, n }) {
  const g = new Float32Array(sab), [nx, ny, nz] = n, sy = nx, sz = nx * ny;
  const cur = new Int32Array(sz).fill(-1), prev = new Int32Array(sz).fill(-1);
  let pos = new Float32Array(1 << 20), pc = 0, idx = new Uint32Array(1 << 21), ic = 0;
  const v = new Float64Array(8);
  const quad = (a, b, c, d, flip) => {
    if (ic + 6 > idx.length) { const t = new Uint32Array(idx.length * 2); t.set(idx); idx = t; }
    if (flip) { const t = b; b = d; d = t; }
    idx[ic++] = a; idx[ic++] = b; idx[ic++] = c; idx[ic++] = a; idx[ic++] = c; idx[ic++] = d;
  };
  for (let k = 0; k < nz - 1; k++) {
    prev.set(cur); cur.fill(-1);
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const p = k * sz + j * sy + i;
      const s0 = g[p] < 0;
      if ((g[p + 1] < 0) === s0 && (g[p + sy] < 0) === s0 && (g[p + sy + 1] < 0) === s0 &&
        (g[p + sz] < 0) === s0 && (g[p + sz + 1] < 0) === s0 && (g[p + sz + sy] < 0) === s0 && (g[p + sz + sy + 1] < 0) === s0) continue;
      for (let c = 0; c < 8; c++) v[c] = g[p + (c & 1) + (c >> 1 & 1) * sy + (c >> 2) * sz];
      let X = 0, Y = 0, Z = 0, m = 0;
      for (let ax = 0; ax < 3; ax++) for (let c = 0; c < 8; c++) {
        if (c >> ax & 1) continue;
        const a = v[c], b = v[c | 1 << ax];
        if (a < 0 === b < 0) continue;
        const t = a / (a - b);
        X += (c & 1) + (ax === 0 ? t : 0); Y += (c >> 1 & 1) + (ax === 1 ? t : 0); Z += (c >> 2) + (ax === 2 ? t : 0); m++;
      }
      if (pc * 3 + 3 > pos.length) { const t = new Float32Array(pos.length * 2); t.set(pos); pos = t; }
      pos[pc * 3] = o[0] + (i + X / m) * h; pos[pc * 3 + 1] = o[1] + (j + Y / m) * h; pos[pc * 3 + 2] = o[2] + (k + Z / m) * h;
      const q = j * sy + i; cur[q] = pc++;
      if (j && k && s0 !== g[p + 1] < 0) quad(prev[q - sy], prev[q], cur[q], cur[q - sy], !s0);
      if (i && k && s0 !== g[p + sy] < 0) quad(prev[q - 1], cur[q - 1], cur[q], prev[q], !s0);
      if (i && j && s0 !== g[p + sz] < 0) quad(cur[q - sy - 1], cur[q - sy], cur[q], cur[q - 1], !s0);
    }
  }
  const P = new SharedArrayBuffer(pc * 12), I = new SharedArrayBuffer(ic * 4);
  new Float32Array(P).set(pos.subarray(0, pc * 3)); new Uint32Array(I).set(idx.subarray(0, ic));
  return { P, I, count: pc };
}

/** Köşeleri gerçek yüzeye oturtur, normali yüzey denkleminden alır. */
function project({ name, P, N, h, from, to }) {
  const f = fn(name), p = new Float32Array(P), nr = new Float32Array(N), e = .006;
  for (let i = from; i < to; i++) {
    let x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    const x0 = x, y0 = y, z0 = z;
    let gx = 0, gy = 1, gz = 0;
    for (let it = 0; it < 3; it++) {
      const d = f(x, y, z);
      gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l;
      if (it === 2) break;
      const s = Math.max(-h, Math.min(h, d / Math.max(.4, l / (2 * e))));
      x -= gx * s; y -= gy * s; z -= gz * s;
    }
    if (Math.hypot(x - x0, y - y0, z - z0) < h * 1.6) { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; }
    nr[i * 3] = gx; nr[i * 3 + 1] = gy; nr[i * 3 + 2] = gz;
  }
}

function gridReader({ sab, o, h, n }) {
  const g = new Float32Array(sab), [nx, ny, nz] = n, sy = nx, sz = nx * ny, q = 1 / h;
  return (x, y, z) => {
    x = (x - o[0]) * q; y = (y - o[1]) * q; z = (z - o[2]) * q;
    if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return 1e3;
    const i = x | 0, j = y | 0, k = z | 0, a = x - i, b = y - j, c = z - k, p = k * sz + j * sy + i;
    const e = (u) => (g[u] * (1 - a) + g[u + 1] * a) * (1 - b) + (g[u + sy] * (1 - a) + g[u + sy + 1] * a) * b;
    return e(p) * (1 - c) + e(p + sz) * c;
  };
}
// Kosinüs ağırlıklı, eşit dağılmış yarım küre yönleri
const DIRS = n => Array.from({ length: n }, (_, i) => {
  const r = Math.sqrt((i + .5) / n), a = i * 2.399963;
  return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)];
});
function visibility(g, x, y, z, nx, ny, nz, dirs, start, reach) {
  const s = nz >= 0 ? 1 : -1, a = -1 / (s + nz), b = nx * ny * a;
  const tx = 1 + s * nx * nx * a, ty = s * b, tz = -s * nx, bx = b, by = s + ny * ny * a, bz = -ny;
  let open = 0;
  for (const [u, v, w] of dirs) {
    const dx = tx * u + bx * v + nx * w, dy = ty * u + by * v + ny * w, dz = tz * u + bz * v + nz * w;
    let t = start, hit = 0;
    for (let i = 0; i < 40 && t < reach; i++) {
      const d = g(x + dx * t, y + dy * t, z + dz * t);
      if (d > 900) break;
      if (d < .03) { hit = 1 - (t / reach) ** 2; break; }
      t += Math.max(d * .9, .14);
    }
    open += 1 - hit;
  }
  return open / dirs.length;
}
function ao({ grid, P, N, A, slot, from, to }) {
  const g = gridReader(grid), p = new Float32Array(P), n = new Float32Array(N), out = new Uint8Array(A), dirs = DIRS(56);
  for (let i = from; i < to; i++) {
    const k = i * 3, nx = n[k], ny = n[k + 1], nz = n[k + 2];
    out[i * 2 + slot] = Math.round(255 * visibility(g, p[k] + nx * .22, p[k + 1] + ny * .22, p[k + 2] + nz * .22, nx, ny, nz, dirs, .12, 30));
  }
}
function ground({ grid, sab, res, size, lift, from, to }) {
  const g = gridReader(grid), out = new Uint8Array(sab), dirs = DIRS(340);
  const box = grid, X1 = box.o[0] + (box.n[0] - 1) * box.h, Y1 = box.o[1] + (box.n[1] - 1) * box.h, Z1 = box.o[2] + (box.n[2] - 1) * box.h;
  for (let i = from; i < to; i++) {
    const x = ((i % res + .5) / res - .5) * size, z = (((i / res | 0) + .5) / res - .5) * size, y = -lift;
    let hit = 0;
    for (const [u, v, w] of dirs) {
      // önce kutuya gir, sonra yüzeye doğru ilerle
      let t0 = 0, t1 = 1e3;
      const slab = (p, d, lo, hi) => { if (Math.abs(d) < 1e-7) { if (p < lo || p > hi) t1 = -1; return; } let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); };
      slab(x, u, box.o[0] + .01, X1 - .02); slab(y, w, box.o[1] + .01, Y1 - .02); slab(z, v, box.o[2] + .01, Z1 - .02);
      if (t1 <= t0) continue;
      let t = t0;
      for (let s = 0; s < 60 && t < t1; s++) {
        const d = g(x + u * t, y + w * t, z + v * t);
        if (d < .06) { hit++; break; }
        t += Math.max(d * .9, .2);
      }
    }
    out[i] = Math.round(255 * hit / dirs.length);
  }
}

const ops = { sample, nets, project, ao, ground };
parentPort.on('message', ({ id, op, args }) => parentPort.postMessage({ id, result: ops[op](args) }));
