import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const FONT = '"Mona Sans", "Segoe UI", sans-serif';

// ── Renk + metal/pürüz bilgisini köşelere yazan yardımcılar ──────
function paint(g, color, metal, rough) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, c = new T.Color(color);
  const col = new Float32Array(n * 3), mr = new Float32Array(n * 2), ao = new Uint8Array(n * 2).fill(255);
  for (let i = 0; i < n; i++) { c.toArray(col, i * 3); mr[i * 2] = metal; mr[i * 2 + 1] = rough; }
  g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('mr', new T.BufferAttribute(mr, 2)); g.setAttribute('ao', new T.BufferAttribute(ao, 2, true));
  g.deleteAttribute('uv');
  return g;
}
export const withAo = g => { const n = g.attributes.position.count; g.setAttribute('ao', new T.BufferAttribute(new Uint8Array(n * 2).fill(255), 2, true)); return g; };
const box = (w, h, d, x, y, z, color, metal = 0, rough = .5, r = .18) => paint(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z), color, metal, rough);
const rod = (r, h, x, y, z, color, metal = 0, rough = .4, axis = 'y', seg = 24) => {
  const g = new T.CylinderGeometry(r, r, h, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2);
  return paint(g.translate(x, y, z), color, metal, rough);
};
export const wire = (pts, r, seg = 40, sides = 8) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'catmullrom', .35), seg, r, sides);

const BLACK = 0x0b0b0c, GOLD = 0xd2a45a, SILVER = 0xc9cbce, COPPER = 0xc07a4c;

// ── Ana kart ─────────────────────────────────────────────────────
export const BOARD = { y: 6, h: 1, x0: -21.4, x1: 21.4, z0: -53, z1: 6.5 };
const CHIPS = [ // x, z, genişlik, derinlik, yükseklik, yazı
  { x: 13.6, z: -14, w: 7, d: 7, h: .85, t: 'OM-8K' },
  { x: -13.8, z: -5, w: 5, d: 5, h: .8, t: 'BYPASS' },
  { x: 14.8, z: -4.2, w: 3.4, d: 3.4, h: .7, t: '' },
];

function boardTextures() {
  const S = 22, W = (BOARD.x1 - BOARD.x0) * S, H = (BOARD.z1 - BOARD.z0) * S;
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(W); c.height = Math.round(H); const g = c.getContext('2d'); g.scale(S, S); g.translate(-BOARD.x0, -BOARD.z0); g.lineCap = g.lineJoin = 'round'; return [c, g]; };
  const [c1, a] = mk(), [c2, m] = mk();
  a.fillStyle = '#0d0f0f'; a.fillRect(-40, -80, 80, 120); m.fillStyle = 'rgb(0,120,0)'; m.fillRect(-40, -80, 80, 120);
  // bakır yollar: 45° kırılan paralel demetler
  const bus = (n, pitch, pts, w = .2) => {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * pitch; a.beginPath();
      pts.forEach(([x, z, ox = 1, oz = 0], k) => a[k ? 'lineTo' : 'moveTo'](x + o * ox, z + o * oz));
      a.strokeStyle = '#1e2524'; a.lineWidth = w; a.stroke();
    }
  };
  bus(7, .5, [[12, -18], [12, -26, 1, 0], [8, -30, 1, 0], [8, -36, 1, 0], [3, -41, 1, 0], [3, -50]]);
  bus(5, .5, [[9.6, -14, 0, 1], [7.4, -14, 0, 1], [5.8, -12.4, -.7, .7], [5.8, -9, -1, 0]]);
  bus(4, .55, [[-11, -5, 0, 1], [-8, -5, 0, 1], [-6, -7, .7, .7], [-6, -9]]);
  bus(3, .6, [[-14, -8], [-14, -22], [-10, -26], [-10, -34], [-13, -37]]);
  bus(3, .6, [[16, -18], [16, -30], [14, -32], [14, -37]]);
  bus(6, .5, [[13, -10.2], [13, -8], [15, -6]]);
  bus(4, .8, [[-14, -2], [-14, 1], [-11, 4], [-10, 6]], .42);
  bus(4, .8, [[-11, -4, 0, 1], [-8, 3.4, 1, .4], [2, 3.4, 0, .6], [9, 4.4, 0, .6]], .42);
  // delikler
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const gold = (f) => { a.fillStyle = a.strokeStyle = '#c99b52'; m.fillStyle = m.strokeStyle = 'rgb(0,80,255)'; f(a); f(m); };
  gold(g => { let s = seed; seed = 11; for (let i = 0; i < 90; i++) { const x = -19.6 + rnd() * 39.2, z = -48 + rnd() * 52; g.beginPath(); g.arc(x, z, .24, 0, 7); g.fill(); } seed = s; });
  gold(g => { g.lineWidth = .5; g.strokeRect(BOARD.x0 + .7, BOARD.z0 + .7, BOARD.x1 - BOARD.x0 - 1.4, BOARD.z1 - BOARD.z0 - 1.4); });
  // pil ve bobin uçları, test noktaları
  gold(g => { for (const [x, z] of [[-6.5, -47], [-4.4, -47], [-2.3, -47], [18, -24], [18, -21.8], [18, -19.6], [-18.6, -14], [-18.6, -16.4]]) { g.beginPath(); g.arc(x, z, .8, 0, 7); g.fill(); } });
  // anten
  gold(g => { g.lineWidth = .55; g.beginPath(); g.moveTo(19.2, 5.2); let x = 19.2; for (let i = 0; i < 5; i++) { g.lineTo(x, i % 2 ? 5.2 : .6); x -= 1.35; g.lineTo(x, i % 2 ? 5.2 : .6); } g.stroke(); });
  // bileşen altı gölge ve çerçeveler
  a.save(); a.shadowColor = '#000'; a.shadowBlur = 40; a.fillStyle = '#050606';
  for (const c of CHIPS) a.fillRect(c.x - c.w / 2 - .3, c.z - c.d / 2 - .3, c.w + .6, c.d + .6);
  a.fillRect(-5.9, -13.6, 11.8, 17.2); a.fillRect(-17, -47.6, 6.4, 13.2); a.fillRect(10.6, -47.6, 6.4, 13.2); a.restore();
  a.strokeStyle = '#b9bcbb'; a.lineWidth = .16;
  for (const c of CHIPS) a.strokeRect(c.x - c.w / 2 - .8, c.z - c.d / 2 - .8, c.w + 1.6, c.d + 1.6);
  a.strokeRect(-6.7, -14.4, 13.4, 18.6);
  // yazı: arkadan (kullanıcı tarafından) okunur
  a.fillStyle = '#d5d8d6'; a.textAlign = 'center'; a.font = `750 4.7px ${FONT}`; a.fillText('omya', 0, -26.6);
  a.font = `500 1.7px ${FONT}`; a.fillText('OM-01', 0, -23.4);
  a.font = `500 1.15px ${FONT}`; for (const [t, x, z] of [['8K RADYO', 13.6, -19.2], ['BYPASS', -13.8, -9.4], ['PAW3950', 0, -16.6], ['PİL', 9.4, 1.4], ['BOBİN', -10, 1.4]]) a.fillText(t, x, z);
  const tex = (c, srgb) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  return [tex(c1, true), tex(c2, false)];
}

export function boardGeometry() {
  const s = new T.Shape(), { x0, x1, z0, z1 } = BOARD, r = 2.4;
  const P = [[x0 + 5.4, z0], [x1 - 5.4, z0], [x1, z0 + 7], [x1, z1], [x0, z1], [x0, z0 + 7]];
  P.forEach((p, i) => { // yuvarlatılmış köşeler
    const a = P[(i + 5) % 6], b = P[(i + 1) % 6], u = new T.Vector2(a[0] - p[0], a[1] - p[1]).setLength(r), v = new T.Vector2(b[0] - p[0], b[1] - p[1]).setLength(r);
    s[i ? 'lineTo' : 'moveTo'](p[0] + u.x, p[1] + u.y); s.quadraticCurveTo(p[0], p[1], p[0] + v.x, p[1] + v.y);
  });
  s.closePath();
  for (const [x, z] of [[17, -38], [-17, -38]]) { const h = new T.Path(); h.absarc(x, z, 1.7, 0, Math.PI * 2, true); s.holes.push(h); }
  const g = new T.ExtrudeGeometry(s, { depth: BOARD.h, bevelEnabled: false, curveSegments: 16 });
  g.rotateX(Math.PI / 2).translate(0, BOARD.y + BOARD.h, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / (x1 - x0), 1 - (p.getZ(i) - z0) / (z1 - z0));
  return withAo(g);
}

function chipLabel(text, w, d, size) {
  const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * d / w); const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${size}px ${FONT}`; g.fillText(text, 128, c.height / 2); g.beginPath(); g.arc(30, 30, 9, 0, 7); g.fill();
  const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
}
export const labels = () => [
  ...CHIPS.filter(c => c.t).map(c => ({ map: chipLabel(c.t, c.w, c.d, c.t.length > 5 ? 50 : 60), w: c.w, d: c.d, x: c.x, y: 7 + c.h + .02, z: c.z })),
  { map: chipLabel('PAW3950', 10.9, 16.2, 40), w: 10.9, d: 16.2, x: 0, y: 9.52, z: -5 },
];

/** Kart üstündeki tüm küçük bileşenler tek geometride. */
export function components() {
  const g = [], Y = 7;
  for (const s of [-1, 1]) { // optik anahtarlar
    const x = 13.8 * s, z = -41;
    g.push(box(5.9, 3.3, 12.7, x, Y + 1.75, z, 0x0a0a0b, 0, .3, .3), box(5.7, 3, 12.5, x, Y + 4.9, z, 0x26272a, 0, .22, .4), box(1.7, 1.5, 3, x, Y + 6.9, z - 2.4, 0xf2f2f0, 0, .35, .35));
    g.push(rod(.75, 6.02, x, Y + 2.1, z - 3.6, 0x000000, 0, .8, 'x', 16), rod(.75, 6.02, x, Y + 2.1, z + 3.6, 0x000000, 0, .8, 'x', 16));
    for (const k of [-4.6, 0, 4.6]) g.push(box(.5, .3, .8, x + 3.05, Y + .16, z + k, GOLD, 1, .35, .05), box(.5, .3, .8, x - 3.05, Y + .16, z + k, GOLD, 1, .35, .05));
  }
  for (const z of [-24.5, 1.8]) g.push(box(3.4, 4.6, 6, -18.6, Y + 2.3, z, BLACK, 0, .35, .25), rod(1.2, .8, -20.6, Y + 2.6, z, 0xdedfe0, 0, .4, 'x')); // yan tuşlar
  // tekerlek kodlayıcı ve yatakları
  g.push(box(3, 12, 8.4, 7.6, Y + 6, -33.4, BLACK, 0, .34, .4), box(3.1, 1, 9, 7.6, Y + 9, -33.4, SILVER, 1, .3, .1), box(2.4, 13.6, 5.4, -7, Y + 6.8, -33.4, 0x111113, 0, .5, .5));
  // çipler
  for (const c of CHIPS) {
    g.push(box(c.w, c.h, c.d, c.x, Y + c.h / 2, c.z, 0x101112, 0, .42, .1));
    const n = Math.floor(c.w / .8); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const o = (i - (n - 1) / 2) * .8; g.push(box(.36, .1, .5, c.x + o, Y + .06, c.z + s * (c.d / 2 + .18), GOLD, 1, .3, .03), box(.5, .1, .36, c.x + s * (c.w / 2 + .18), Y + .06, c.z + o, GOLD, 1, .3, .03)); }
  }
  // sensör: gövde, bacaklar, alttaki mercek
  g.push(box(10.9, 2.5, 16.2, 0, Y + 1.25, -5, 0x09090a, 0, .3, .3), rod(4.6, 3.4, 0, 4.2, -5, 0x1a1b1e, 0, .08), rod(2.1, .5, 0, 2.4, -5, 0x3a3c42, .3, .05));
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) g.push(box(1.5, .28, .6, s * 6, Y + .3, -5 + (i - 3.5) * 1.78, GOLD, 1, .3, .08));
  // bobinler, kristal, fişler
  g.push(box(4, 2.1, 4, -13.8, Y + 1.05, -12.6, 0x2a2b2d, .2, .55, .5), box(3, 1.6, 3, -18, Y + .8, -8, 0x2a2b2d, .2, .55, .4), box(3.2, .8, 2.5, 13.6, Y + .4, -21.6, SILVER, 1, .25, .3));
  g.push(box(5.4, 3.6, 4.4, 9.4, Y + 1.8, 4, 0xe9e9e6, 0, .5, .3), box(5.4, 3.6, 4.4, -10, Y + 1.8, 4, 0xe9e9e6, 0, .5, .3));
  // USB-C: içi boş metal ağız
  const o = new T.Shape(), hole = new T.Path(); const pill = (p, w, h) => { const r = h / 2, k = w / 2 - r; p.moveTo(-k, -r); p.lineTo(k, -r); p.absarc(k, 0, r, -Math.PI / 2, Math.PI / 2, false); p.lineTo(-k, r); p.absarc(-k, 0, r, Math.PI / 2, Math.PI * 1.5, false); };
  pill(o, 8.9, 3.2); pill(hole, 8.2, 2.5); o.holes.push(hole);
  g.push(paint(new T.ExtrudeGeometry(o, { depth: 7.4, bevelEnabled: false, curveSegments: 14 }).translate(0, Y + 1.7, -55), 0x5d5f63, 1, .34), box(6.7, .7, 5.4, 0, Y + 1.7, -52.4, 0x0c0c0d, 0, .5, .1), box(8.4, 2.9, .4, 0, Y + 1.7, -49.2, 0x0c0c0d, 0, .6, .1));
  // küçük pasifler
  let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, spots = [];
  const cluster = (x, z, nx, nz, px, pz) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) spots.push([x + i * px, z + j * pz, nx > nz]); };
  cluster(9, -23.5, 4, 1, 1.5, 0); cluster(18.4, -17, 1, 4, 0, 1.7); cluster(-18.8, -3, 1, 4, 0, 1.5); cluster(-10.2, -14.5, 1, 4, 0, 1.6); cluster(8.2, -9.6, 1, 3, 0, 1.6); cluster(-3, -20.6, 5, 1, 1.5, 0); cluster(-8.6, -46, 1, 3, 0, 1.6); cluster(7.4, -46, 1, 3, 0, 1.6); cluster(10.4, -5.4, 1, 3, 0, 1.5); cluster(-7.8, 1.4, 1, 3, 0, 1.5);
  for (const [x, z, h] of spots) {
    const w = h ? .55 : 1.1, d = h ? 1.1 : .55, c = rnd() > .45 ? 0x6b5138 : 0x141415;
    g.push(box(w, .55, d, x, Y + .28, z, c, 0, .5, .06));
    for (const s of [-1, 1]) g.push(box(h ? .57 : .24, .57, h ? .24 : .57, x + (h ? 0 : s * .46), Y + .285, z + (h ? s * .46 : 0), SILVER, 1, .35, .04));
  }
  return mergeGeometries(g);
}

// ── Pil ──────────────────────────────────────────────────────────
export const CELL = { x: 25.5, y: 5.3, z: 39, at: [0, 8.85, 28] };
export function cellGeometry() {
  const g = new RoundedBoxGeometry(CELL.x, CELL.y, CELL.z, 6, 1.5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // yumuşak yastık formu
    const u = p.getX(i) / CELL.x * 2, v = p.getZ(i) / CELL.z * 2; p.setY(i, p.getY(i) * (1 + .07 * (1 - u * u) * (1 - v * v)));
  }
  g.computeVertexNormals(); g.translate(...CELL.at);
  return withAo(g);
}
export function cellLabel() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1400; const g = c.getContext('2d');
  g.fillStyle = '#0c0c0d'; g.beginPath(); g.roundRect(0, 0, 1024, 1400, 26); g.fill();
  g.fillStyle = '#f4f4f2'; g.textAlign = 'left'; g.font = `650 150px ${FONT}`; g.fillText('500 mAh', 84, 250);
  g.font = `450 58px ${FONT}`; g.fillStyle = '#a9a9a6'; g.fillText('Li-Po  3,7 V  1,85 Wh', 88, 340);
  g.fillStyle = '#f4f4f2'; g.font = `760 132px ${FONT}`; g.fillText('omya', 82, 1314);
  g.font = `450 44px ${FONT}`; g.fillStyle = '#8b8b88'; g.fillText('%100’de devreden çıkar', 88, 1176);
  g.strokeStyle = '#3a3a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(88, 1110); g.lineTo(936, 1110); g.stroke();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const cellExtras = () => mergeGeometries([
  box(24, .5, 3.4, 0, 10.6, 9.6, 0xc88a2a, .1, .35, .1), box(22, 1.4, 2.6, 0, 9.2, 7.4, 0x14201a, 0, .5, .2),
  paint(wire([[8, 9.3, 6.6], [8.4, 9.8, 5.4], [8.4, 9.2, 4.4]], .55, 10), 0xb01e1e, 0, .45), paint(wire([[10.4, 9.3, 6.6], [10.4, 9.8, 5.4], [10.4, 9.2, 4.4]], .55, 10), 0x0c0c0c, 0, .45),
]);

// ── Alıcı bobin ──────────────────────────────────────────────────
export const RING = { y: 3.35, z: 27, r0: 7.6, r1: 18.2, turns: 11 };
export function coilGeometry() {
  const pts = [], N = RING.turns * 48;
  for (let i = 0; i <= N; i++) { const t = i / N, a = t * RING.turns * Math.PI * 2 - Math.PI / 2, r = RING.r0 + (RING.r1 - RING.r0) * t; pts.push(new T.Vector3(r * Math.cos(a), RING.y, RING.z + r * Math.sin(a))); }
  class P extends T.Curve { getPoint(t, o = new T.Vector3()) { const u = t * N, i = Math.min(N - 1, u | 0); return o.copy(pts[i]).lerp(pts[i + 1], u - i); } }
  return withAo(new T.TubeGeometry(new P(), RING.turns * 44, .42, 7));
}
export const coilExtras = () => mergeGeometries([
  paint(new T.CylinderGeometry(19, 19, .7, 72).translate(0, 4.25, RING.z), 0x232426, .1, .62), rod(5.2, .3, 0, 3.8, RING.z, 0x101011, 0, .5),
  paint(wire([[-1, 3.5, 8.9], [-6, 4.6, 7], [-9.2, 7.4, 6.6], [-9.6, 9, 4.4]], .42, 24), COPPER, 1, .3), paint(wire([[1, 3.5, 19.2], [-4, 3.6, 12], [-10.6, 7.2, 7.2], [-11, 9, 4.4]], .42, 24), COPPER, 1, .3),
]);

export { boardTextures, box, rod, paint, COPPER };
