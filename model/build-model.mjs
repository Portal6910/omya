// Parçaları örnekler, ağa çevirir, sadeleştirir ve src/model.bin dosyasına paketler.
import { Worker } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
import { MeshoptEncoder as E } from 'meshoptimizer/encoder';
import { PARTS } from './parts.mjs';

const t0 = performance.now(), log = (...a) => console.log(((performance.now() - t0) / 1000).toFixed(1) + 's', ...a);
const B = 8, THREADS = 10;
await Promise.all([S.ready, E.ready]);

// ── Basit iş havuzu
const pool = Array.from({ length: THREADS }, () => new Worker(new URL('./worker.mjs', import.meta.url)));
const queue = [], free = [...pool], waiting = new Map(); let seq = 0;
const pump = () => { while (free.length && queue.length) { const w = free.pop(), j = queue.shift(); w.job = j; waiting.set(j.id, j); w.postMessage({ id: j.id, op: j.op, args: j.args }); } };
for (const w of pool) {
  w.on('message', ({ id, result }) => { waiting.get(id).ok(result); waiting.delete(id); free.push(w); pump(); });
  w.on('error', e => { console.error(e); process.exit(1); });
}
const run = (op, args) => new Promise(ok => { queue.push({ id: seq++, op, args, ok }); pump(); });
const split = (op, total, args, parts = THREADS * 3) => {
  const step = Math.ceil(total / parts), jobs = [];
  for (let i = 0; i < total; i += step) jobs.push(run(op, { ...args, from: i, to: Math.min(total, i + step) }));
  return Promise.all(jobs);
};
async function sampleGrid(name, box, h) {
  const n = [0, 1, 2].map(a => Math.ceil((box[a + 3] - box[a]) / h / B) * B + 1);
  const g = { name, o: box.slice(0, 3), h, n, sab: new SharedArrayBuffer(n[0] * n[1] * n[2] * 4) };
  await split('sample', (n[0] - 1) / B * (n[1] - 1) / B * (n[2] - 1) / B, g, THREADS * 5);
  return g;
}

// node model/build-model.mjs shell,btnR → yalnızca bu parçaları yeniler, gerisini eski dosyadan alır
const only = process.argv[2]?.split(',');
const OUT = new URL('../src/model.bin', import.meta.url);
const old = only && (() => { const f = readFileSync(OUT), n = f.readUInt32LE(0); return { head: JSON.parse(f.subarray(4, 4 + n)), at: ([o, l]) => new Uint8Array(f.subarray(4 + n + o, 4 + n + o + l)) }; })();
const whole = sampleGrid('*', [-36, -.6, -66, 36, 42, 66], .3).then(g => (log('birleşim hazır'), g));

async function build(name) {
  const part = PARTS[name], grid = await sampleGrid(name, part.box, part.h);
  const { P, I, count } = await run('nets', grid);
  const N = new SharedArrayBuffer(count * 12);
  await split('project', count, { name, P, N, h: part.h });
  const raw = new Uint32Array(I), pos = new Float32Array(P), nrm = new Float32Array(N);
  const w = Math.min(.42, part.err * 18);
  let [idx, err] = S.simplifyWithAttributes(new Uint32Array(raw), new Float32Array(pos), 3, new Float32Array(nrm), 3, [w, w, w], null, 0, part.err, ['ErrorAbsolute', 'Prune']);
  const [remap, unique] = E.reorderMesh(idx, true, true);
  const p2 = new SharedArrayBuffer(unique * 12), n2 = new SharedArrayBuffer(unique * 12), A = new SharedArrayBuffer(unique * 2);
  const pp = new Float32Array(p2), nn = new Float32Array(n2);
  for (let i = 0; i < remap.length; i++) { const r = remap[i]; if (r === 0xffffffff) continue; for (let a = 0; a < 3; a++) { pp[r * 3 + a] = pos[i * 3 + a]; nn[r * 3 + a] = nrm[i * 3 + a]; } }
  await Promise.all([
    split('ao', unique, { grid: await whole, P: p2, N: n2, A, slot: 0 }, 12),
    split('ao', unique, { grid, P: p2, N: n2, A, slot: 1 }, 12),
  ]);
  log(name.padEnd(6), 'ham', raw.length / 3, '→', idx.length / 3, 'üçgen,', unique, 'köşe, hata', err.toFixed(4));
  return { name, idx, pp, nn, ao: new Uint8Array(A), unique };
}

const names = Object.keys(PARTS).filter(n => !only || only.includes(n));
const meshes = await Promise.all(names.map(build));

/** Uzak bölgeyi yumuşatır, kenarda sıfırlar, düşük tonlara daha çok bit verir. */
function soften(src, n) {
  let a = Float32Array.from(src, v => v / 255);
  for (let pass = 0; pass < 3; pass++) {
    const b = new Float32Array(a.length);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = a[y * n + x] > .35 ? 0 : a[y * n + x] > .12 ? 1 : 3; let s = 0, w = 0;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = Math.min(n - 1, Math.max(0, x + i)), Y = Math.min(n - 1, Math.max(0, y + j)); s += a[Y * n + X]; w++; }
      b[y * n + x] = s / w;
    }
    a = b;
  }
  return Uint8Array.from(a, (v, i) => {
    const d = Math.hypot(i % n + .5 - n / 2, (i / n | 0) + .5 - n / 2) / (n / 2), t = Math.min(1, Math.max(0, (1 - d) / .55));
    return Math.round(255 * Math.sqrt(v * t * t * (3 - 2 * t)));
  });
}

// ── Zemin gölgeleri (üç yükseklik)
const RES = 160, SIZE = 320, lifts = [0, 14, 46], g = await whole;
const shadows = only ? old.head.shadow.at.map(old.at) : await Promise.all(lifts.map(async lift => { const sab = new SharedArrayBuffer(RES * RES); await split('ground', RES * RES, { grid: g, sab, res: RES, size: SIZE, lift }, 12); return soften(new Uint8Array(sab), RES); }));
log('gölgeler hazır');

// ── Paketleme
const chunks = [], head = { parts: {}, shadow: { res: RES, size: SIZE, lifts, at: [] } }; let at = 0;
const put = u8 => { const a = at; chunks.push(u8); at += u8.length; const pad = (4 - at % 4) % 4; if (pad) { chunks.push(new Uint8Array(pad)); at += pad; } return [a, u8.length]; };
const q12 = v => Math.round(Math.max(-1, Math.min(1, v)) * 2047) * 16;
for (const m of meshes) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < m.pp.length; i++) { const a = i % 3; lo[a] = Math.min(lo[a], m.pp[i]); hi[a] = Math.max(hi[a], m.pp[i]); }
  const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), step = ext / 16383;
  const buf = new ArrayBuffer(m.unique * 12), dv = new DataView(buf);
  for (let i = 0; i < m.unique; i++) {
    for (let a = 0; a < 3; a++) dv.setUint16(i * 12 + a * 2, Math.round((m.pp[i * 3 + a] - lo[a]) / step), true);
    dv.setUint8(i * 12 + 6, m.ao[i * 2]); dv.setUint8(i * 12 + 7, m.ao[i * 2 + 1]);
    let [x, y, z] = [m.nn[i * 3], m.nn[i * 3 + 1], m.nn[i * 3 + 2]]; const s = Math.abs(x) + Math.abs(y) + Math.abs(z); x /= s; y /= s;
    if (z < 0) { const X = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), Y = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = X; y = Y; }
    dv.setInt16(i * 12 + 8, q12(x), true); dv.setInt16(i * 12 + 10, q12(y), true);
  }
  head.parts[m.name] = {
    n: m.unique, i: m.idx.length, lo: lo.map(v => +v.toFixed(5)), step,
    v: put(E.encodeVertexBuffer(new Uint8Array(buf), m.unique, 12)),
    x: put(E.encodeIndexBuffer(new Uint8Array(m.idx.buffer, m.idx.byteOffset, m.idx.byteLength), m.idx.length, 4)),
  };
}
if (only) for (const [k, p] of Object.entries(old.head.parts)) if (!head.parts[k] && PARTS[k]) head.parts[k] = { ...p, v: put(old.at(p.v)), x: put(old.at(p.x)) };
for (const s of shadows) head.shadow.at.push(put(s));
const json = Buffer.from(JSON.stringify(head)), pad = (4 - json.length % 4) % 4, hb = Buffer.concat([json, Buffer.alloc(pad, 32)]);
const len = Buffer.alloc(4); len.writeUInt32LE(hb.length);
writeFileSync(OUT, Buffer.concat([len, hb, ...chunks]));
const tri = meshes.reduce((a, m) => a + m.idx.length / 3, 0);
log('model.bin', ((at + hb.length) / 1024).toFixed(0) + ' KB,', tri, 'üçgen');
await Promise.all(pool.map(w => w.terminate()));
