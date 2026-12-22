// omya OM-01 gövde parçaları.
// Eksenler: x sağ, y yukarı, z arka (avuç). Ön uç z = -62. Birim: mm.
import { len2, rmax, rmin, smax, rbox2, curve } from './sdf.mjs';

const GAP = .56;           // paneller arası boşluk
const EDGE = .5;           // panel kenar yuvarlaması
const FLOOR = .9;          // taban yüksekliği (kayaklar altında kalır)

// ── Ana form eğrileri ───────────────────────────────────────────
const TOP = curve([[-78, 12], [-62, 19.6], [-50, 24.6], [-36, 29.9], [-20, 34.7], [-4, 37.9], [10, 39.1], [24, 37.8], [38, 33.4], [50, 26.8], [60, 19], [74, 5]]);
const HALF = curve([[-74, 29.2], [-62, 29.6], [-46, 29.4], [-26, 28.3], [-6, 27.9], [12, 29.5], [28, 31.3], [42, 31.7], [58, 30.8], [74, 28.6]]);
const TUCK = curve([[-4, 5.2], [1, 3.9], [7, 2.2], [15, .5], [23, 0], [31, .7], [42, 2.6]]);
const FRONT = curve([[-2, 56.2], [3, 57.3], [9, 59.6], [15, 61.8], [21, 62.7], [30, 62.6], [42, 61.4]]);
const REAR = curve([[-2, 57.4], [4, 59.9], [11, 61.8], [19, 62], [30, 60.2], [42, 56]]);
const CROWN = curve([[-70, .0052], [-46, .0066], [-20, .0092], [4, .0122], [28, .0145], [66, .0165]]);
const BLEND = curve([[-70, 2.1], [-56, 2.8], [-32, 4.4], [0, 6.6], [30, 8.4], [70, 8.8]]);
const SHOULDER = curve([[-74, 7.6], [-62, 10.6], [-42, 16.6], [-22, 23], [-4, 28.2], [14, 33]]);
const SLOTW = curve([[-74, 2.7], [-62, 3], [-52, 4], [-45, 4.65], [-36, 4.7], [-26, 4.7], [-10, 4.7]]);

export const WHEEL = { y: 23.4, z: -33.4, r: 11.8 };
export const COIL = { z: 27, r: 19.7 };
export const SENSOR = { z: -5 };

function planDist(x, y, z) {
  const scoop = 1.35 * Math.exp(-(((z + 3) / 24) ** 2) - ((y - 12) / 9) ** 2);
  const w = HALF(z) - TUCK(y) - scoop;
  const front = z < 0, L = front ? FRONT(y) : REAR(y), n = front ? 7.5 : 4.3;
  const u = Math.abs(z) / L, p = u ** n, q = x / w;
  const gx = 2 * q / w, gz = u > 1e-6 ? n * p / (u * L) : 0;
  return (q * q + p - 1) / Math.sqrt(gx * gx + gz * gz + 1e-5);
}

function crownDist(x, y, z) {
  const ax = Math.abs(x), c = CROWN(z);
  const g = 1.05 * Math.exp(-(((z + 66) / 25) ** 2)), e = Math.exp(-(((ax - 15.5) / 8) ** 2));
  const t = TOP(z) - c * x * x - g * e;
  const tx = -2 * c * ax + g * e * 2 * (ax - 15.5) / 64, tz = TOP.d(z);
  return (y - t) / Math.sqrt(1 + tx * tx + tz * tz);
}

function bodyRaw(x, y, z) {
  return rmax(smax(planDist(x, y, z), crownDist(x, y, z), BLEND(z)), FLOOR - y, 2.3);
}

// Aynı noktada birçok parça gövdeyi sorar; son sonucu saklamak yeter.
let cx = NaN, cy = NaN, cz = NaN, cv = 0;
export function body(x, y, z) {
  if (x === cx && y === cy && z === cz) return cv;
  let d = bodyRaw(x, y, z);
  if (Math.abs(d) < 5) {
    const e = .01;
    const gx = (bodyRaw(x + e, y, z) - d) / e, gy = (bodyRaw(x, y + e, z) - d) / e, gz = (bodyRaw(x, y, z + e) - d) / e;
    d /= Math.max(.35, Math.sqrt(gx * gx + gy * gy + gz * gz));
  }
  cx = x; cy = y; cz = z; cv = d;
  return d;
}

// ── Bölgeler ────────────────────────────────────────────────────
function buttonRegion(x, y, z) {
  const dz = -.0112 * Math.abs(x);
  const a = (z + 1.6 + .0056 * x * x) / Math.sqrt(1 + dz * dz);
  const s = SHOULDER.d(z), b = (SHOULDER(z) - y) / Math.sqrt(1 + s * s);
  return rmax(a, b, 8);
}
const SLOT_END = -26.2;
function slot(x, z) {
  return z > SLOT_END ? len2(x, z - SLOT_END) - 4.7 : Math.abs(x) - SLOTW(z);
}
const SIDE = [{ z: -8.8, y: 20.8, h: 10.5 }, { z: 11.7, y: 23, h: 8.9 }];
const SA = Math.sin(.108), CA = Math.cos(.108);
function sideRegion(y, z, i) {
  const s = SIDE[i], dz = z - s.z, dy = y - s.y;
  const t = dz * CA + dy * SA, n = dy * CA - dz * SA;
  return rbox2(t - n * .42, n, s.h, 3.15, 2.3) * .93;
}
function footRegion(x, z) {
  const o = planDist(x, 2.5, z);
  const front = rmax(rmax(o + 4.4, -(o + 10.4), 2.4), z + 43.5, 2.2);
  const rear = rmax(rmax(o + 4.4, -(o + 10.4), 2.4), 41 - z, 2.2);
  const r = len2(x, z - SENSOR.z), ring = Math.abs(r - 8.4) - 1.7;
  return Math.min(front, rear, ring);
}

// ── Parçalar ────────────────────────────────────────────────────
function button(x, y, z) {               // sağ tuş; sol tuş aynadır
  const b = body(x, y, z);
  let r = rmax(buttonRegion(x, y, z) + GAP / 2, GAP / 2 - x, .4);
  r = rmax(r, .3 - slot(x, z), 1.3);
  return rmax(rmax(b, r, EDGE), -(b + 1.75), .2);
}

function shell(x, y, z) {
  const b = body(x, y, z);
  let d = rmax(b, GAP / 2 - buttonRegion(x, y, z), EDGE);
  if (x < -4) d = rmax(d, Math.min(.42 - Math.min(sideRegion(y, z, 0), sideRegion(y, z, 1)), -4 - x), .42);
  d = rmax(d, 3.55 - y, .3);
  d = rmax(d, -(b + 1.9), .2);
  if (z < -40) {
    const usb = rbox2(x, y - 8.7, 4.95, 1.95, 1.9);
    d = rmax(d, -Math.max(usb, z + 44), .55);
    const t = Math.min(1, Math.max(0, (z + 62.5) / 12)), deep = 1 + 2.4 * t * t * (3 - 2 * t);  // oluk uca doğru sığlaşır
    let nose = rmax(b + deep, Math.abs(x) - SLOTW(z) - 2.4, .5);
    nose = rmax(rmax(nose, z + 46.9, 1), 10.9 - y, .3);
    d = Math.min(d, nose);
  }
  return d;
}

function side(i) {
  return (x, y, z) => {
    const b = body(x, y, z);
    return Math.max(rmax(rmax(b - 1.05, sideRegion(y, z, i), .95), -(b + 2.6), .2), x + 8);
  };
}

function tire(x, y, z) {
  const dy = y - WHEEL.y, dz = z - WHEEL.z, r = len2(dy, dz), th = Math.atan2(dy, dz);
  const f = .5 + .5 * Math.cos(th * 46 + x * 1.35);
  const groove = .5 * f ** 4 * Math.min(1, Math.max(0, (3.05 - Math.abs(x)) / .8));
  const d = rmax(r - WHEEL.r + groove, Math.abs(x) - 3.05, 1.1);
  return rmax(d * .8, 8.6 - r, .2);
}
function rim(x, y, z) {
  const r = len2(y - WHEEL.y, z - WHEEL.z), ax = Math.abs(x);
  let d = rmax(r - 10.9, Math.max(ax - 3.85, 2.9 - ax), .28);
  d = rmax(d, -rmax(r - 8.9, 3.3 - ax, .3), .28);       // yüzde sığ çukur
  return Math.min(rmax(d, 2.1 - r, .3), Math.max(r - 8.8, ax - 3));
}

const BOSS = [[17, -38], [-17, -38], [21.5, 4], [-21.5, 4]];
function base(x, y, z) {
  const b = body(x, y, z);
  let d = rmax(b, y - 3.2, .3);
  d = rmax(d, -Math.max(b + 1.8, 2.5 - y), .25);        // içi boş kap
  const rc = len2(x, z - COIL.z), rs = len2(x, z - SENSOR.z);
  d = Math.min(d, rmax(Math.abs(rc - 21.4) - .7, Math.max(y - 4.4, 1.5 - y), .25));
  for (const [bx, bz] of BOSS) {
    const r = len2(x - bx, z - bz);
    d = rmin(d, rmax(Math.max(r - 2.7, 1.05 - r), Math.max(y - 5.6, 1.5 - y), .25), .4);
  }
  if (Math.abs(x) < 24) {                               // takviye çıtaları
    const rib = Math.min(Math.abs(Math.abs(x) - 11.5), Math.max(Math.abs(z + 24), 0)) - .45;
    d = Math.min(d, Math.max(rib, y - 3.9, 1.5 - y, z - 2, -z - 50, Math.abs(x) - 22));
  }
  d = rmax(d, 5.4 - rs, .45);
  d = rmax(d, COIL.r - rc, .35);
  return rmax(d, -Math.max(footRegion(x, z) - .22, y - 1.3), .15);
}

function feet(x, y, z) {
  return rmax(footRegion(x, z), Math.max(y - 1.24, -y), .38);
}

/** Panel aralarından ışık geçmesin diye içteki siyah astar. */
function liner(x, y, z) {
  const b = body(x, y, z);
  let d = Math.max(b + 2.15, 7 - y, .9 - slot(x, z));
  if (z < -44) d = Math.max(d, 6.2 - Math.abs(x));
  return d;
}

const mirror = f => (x, y, z) => f(-x, y, z);
const buttonBox = [0, 9, -64, 32, 40, 1];

/** h: örnekleme aralığı, err: sadeleştirme payı (mm) */
export const PARTS = {
  shell: { f: shell, box: [-34, 2.5, -64, 34, 41, 64], h: .25, err: .02 },
  btnR: { f: button, box: buttonBox, h: .2, err: .014 },
  btnL: { f: mirror(button), box: [-32, 9, -64, 0, 40, 1], h: .2, err: .014 },
  side0: { f: side(0), box: [-34, 14, -23, -20, 28, 6], h: .14, err: .008 },
  side1: { f: side(1), box: [-35, 16, -1, -20, 30, 25], h: .14, err: .008 },
  tire: { f: tire, box: [-3.6, 11, -46, 3.6, 36, -21], h: .16, err: .05 },
  rim: { f: rim, box: [-4.4, 11.5, -45.5, 4.4, 35.5, -21.5], h: .15, err: .03 },
  base: { f: base, box: [-33, .4, -63, 33, 6.4, 63], h: .22, err: .04 },
  feet: { f: feet, box: [-30, -.4, -60, 30, 1.8, 60], h: .16, err: .03 },
  liner: { f: liner, box: [-31, 6, -61, 31, 39, 61], h: .7, err: .25, inner: true },
};

/** Tüm dış parçaların birleşimi (gölge ve ortam kapanması için). */
export function assembled(x, y, z) {
  let d = 1e9;
  for (const k in PARTS) {
    const p = PARTS[k], b = p.box;
    if (p.inner) continue;
    const ox = Math.max(b[0] - x, x - b[3], 0), oy = Math.max(b[1] - y, y - b[4], 0), oz = Math.max(b[2] - z, z - b[5], 0);
    const o = Math.sqrt(ox * ox + oy * oy + oz * oz);
    if (o >= d) continue;
    const v = o > .5 ? Math.max(o, p.f(x, y, z)) : p.f(x, y, z);
    if (v < d) d = v;
  }
  return d;
}
