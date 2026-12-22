import { readModel } from './model.js';
import { createStage } from './stage.js';
import { shots } from './shots.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ramp = (v, a, b) => clamp((v - a) / (b - a)), ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const root = document.documentElement, // sınıfı <head> koyar: js = sahneler, flat = düz akış (eski tarayıcı ya da JavaScript kapalı)
  canvas = $('#stage'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const fmt = n => '₺' + String(n).replace(/\B(?=(\d{3})+$)/g, '.');

// ── Metni satır ve kelimelere böl ───────────────────────────────
const wrapWords = (el, inner) => {
  let i = 0;
  const walk = n => { for (const c of [...n.childNodes]) { if (c.nodeType === 1) { walk(c); continue; } const f = document.createDocumentFragment(); for (const t of c.textContent.split(/([ \n]+)/)) { if (!t.trim()) { if (t) f.append(' '); continue; } const w = document.createElement('span'); w.className = 'w'; w.style.setProperty('--i', i++); if (inner) { const s = document.createElement('span'); s.textContent = t; w.append(s); } else w.textContent = t; f.append(w); } c.replaceWith(f); } };
  walk(el); return $$('.w', el);
};
wrapWords($('.behind'), true);
const say = wrapWords($('.say'), false);
for (const h of $$('.panel h2, .specs h2, .end h2')) h.classList.add('rise');
const heads = $$('.beat h2, .rise').map(h => ({ h, html: h.innerHTML, text: h.textContent }));
function splitLines() { // başlıkları gerçek satırlarına ayırır, her satır maskesinden yükselir
  for (const o of heads) {
    o.h.innerHTML = o.html; const words = wrapWords(o.h, false), lines = [];
    let y = null; for (const w of words) { const t = w.offsetTop; if (y === null || Math.abs(t - y) > 4) { lines.push([]); y = t; } lines.at(-1).push(w.textContent); }
    o.h.setAttribute('aria-label', o.text.replace(/\u00a0/g, ' '));
    o.h.replaceChildren(...lines.map((l, i) => { const a = document.createElement('span'), b = document.createElement('span'); a.className = 'l'; a.ariaHidden = 'true'; a.style.setProperty('--i', i); b.textContent = l.join(' '); a.append(b); return a; }));
  }
}

// ── Ölçüm ───────────────────────────────────────────────────────
let S = null, W = 1, H = 1, vh = 1, P = false, sec = {}, frames = [], y = scrollY, ratio = 1;
const pick = $('#sec'), view = $('#view'), end = $('#son'), foot = $('.foot');
const beats = $$('.beat[data-beat]').map(el => { const [a, b] = el.dataset.beat.split(',').map(Number); return { el, a, b, id: el.closest('section').id, st: '' }; });
const top = el => el.getBoundingClientRect().top + scrollY;
const marks = () => Object.values(sec).flatMap(s => s.el.classList.contains('scene') ? [s.top, Math.max(s.top, s.top + s.h - vh)] : [s.top]); // sahnelerin başı ve sonu
const remap = (v, a, b) => { let i = a.length - 1; while (i > 0 && a[i] > v) i--; return i < a.length - 1 ? mix(b[i], b[i + 1], (v - a[i]) / (a[i + 1] - a[i] || 1)) : b[i] + v - a[i]; };
const fit = s => s?.size(W, H, ratio, P ? vh : 0);
let shape = '', navH = 64;
function layout() {
  const now = [root.clientWidth, canvas.clientHeight, $('#giris .pin').offsetHeight, document.body.offsetHeight].join(); if (now === shape) return; const old = shape && marks(), was = lastY; shape = now; // telefonda adres çubuğu oynayınca boşuna hesaplama
  W = root.clientWidth; H = canvas.clientHeight; vh = $('#giris .pin').offsetHeight; P = W / vh < .9 || W <= 860 && vh > 520;
  sec = {}; for (const el of $$('main > section')) sec[el.id] = { el, top: top(el), h: el.offsetHeight };
  sec.foot = { el: foot, top: top(foot), h: foot.offsetHeight };
  const tight = P ? clamp((740 - vh) / 180) : 0; // kısa telefonda metne yer aç: model küçülür, yukarı çıkar
  let last = {}; frames = shots(P, .5 - (ticks.offsetTop + ticks.offsetHeight / 2) / H).map(([id, p, raw]) => { const pose = { ...raw }; if (tight && id !== 'hiz') { if (pose.h) pose.h *= 1 + .28 * tight; if (pose.oy != null) pose.oy += .035 * tight; } return { y: sec[id].top + p * (sec[id].h - vh), pose: last = { mx: 0, mz: 0, yaw: 0, ...last, ...pose } }; });
  splitLines(); fit(S); sizeTicks(); navH = nav.offsetHeight; for (const t of tags) { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; } dirty = 3;
  if (old) { const v = Math.round(remap(was, old, marks())); if (Math.abs(v - scrollY) > 1) scrollTo({ top: v, behavior: 'instant' }); y = lastY = scrollY; } // pencere büyüyüp küçülünce aynı sahnede kal
}
const prog = (id, at) => (at - sec[id].top) / (sec[id].h - vh);   // sabit bölüm içinde 0..1
const screens = (id, at) => (at - sec[id].top) / vh;               // bölüm başından kaç ekran geçti
function poseAt(at) {
  let i = frames.length - 1; while (i > 0 && frames[i].y > at) i--;
  const a = frames[i], b = frames[Math.min(i + 1, frames.length - 1)]; if (a === b) return { ...a.pose };
  let t = clamp((at - a.y) / (b.y - a.y)); t = calm.matches ? Math.round(t) : ease(t);
  const o = {}; for (const k in b.pose) o[k] = mix(a.pose[k] ?? b.pose[k], b.pose[k], t); return o;
}

// ── Küçük canlandırma aracı (seçim bölümü için) ─────────────────
const tweens = new Map(), curve = { io: ease, out: t => 1 - (1 - t) ** 4, in: t => t * t * t };
const to = (o, k, v, ms, e = 'io', wait = 0) => tweens.set(k, { o, k, v, ms: calm.matches ? 1 : ms, e: curve[e], at: now + (calm.matches ? 0 : wait), from: null });
function runTweens() { for (const [k, t] of tweens) { if (now < t.at) continue; t.from ??= t.o[t.k]; const p = clamp((now - t.at) / t.ms); t.o[t.k] = mix(t.from, t.v, t.e(p)); if (p === 1) tweens.delete(k); } }

// ── Seçim bölümü durumu ─────────────────────────────────────────
const PRICE = { yok: 4000, flex: 5490, dock: 5290 }, COLOR = { karbon: 'Karbon Siyah', titanyum: 'Titanyum Gümüş' }, PADS = { yok: 'yalnızca mouse', flex: 'FlexPad ile', dock: 'BaseDock ile' };
const cfg = { fin: 0, zoom: 1, unroll: 1, padX: 0, lift: 0, dockX: -760, matX: 760, matY: 34, ry: 0, rx: 0, vy: 0 };
let choice = { renk: 'karbon', pad: 'flex' };

// ── Girdi: gerçek mouse, ekrandaki OM-01'i oynatır ──────────────
const ptr = { x: 0, y: 0, sx: 0, sy: 0, l: 0, r: 0, pl: 0, pr: 0 }; let spin = 0, spinV = 0;
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { ptr.x = e.clientX / W * 2 - 1; ptr.y = e.clientY / vh * 2 - 1; dirty = 2; } }, { passive: true });
addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { if (e.button === 2) ptr.r = 1; else if (!e.button) ptr.l = 1; dirty = 2; } }, { passive: true });
for (const t of ['pointerup', 'pointercancel', 'blur', 'contextmenu']) addEventListener(t, () => { ptr.l = 0; if (t !== 'contextmenu') ptr.r = 0; else setTimeout(() => { ptr.r = 0; dirty = 2; }, 160); dirty = 2; }, { passive: true });

// ── 8000 Hz çizgileri ───────────────────────────────────────────
const ticks = $('#ticks'), tx = ticks.getContext('2d'), zones = $$('.zones li'), rateEl = $('#rate'), rollEl = $('#roll'), WEIGHT = [280, 420, 570, 740]; let tw = 0, th = 0, zone = -1, rollW = [];
const widths = (host, chars, weight) => { const s = document.createElement('span'); s.style.cssText = 'position:absolute;visibility:hidden;transition:none;' + (weight ? 'font-weight:' + weight : ''); host.append(s); const em = parseFloat(getComputedStyle(host).fontSize), r = [...chars].map(c => { s.textContent = c; return s.getBoundingClientRect().width / em; }); s.remove(); return r; };
function sizeTicks() { const d = Math.min(devicePixelRatio || 1, 2); tw = ticks.clientWidth; th = ticks.clientHeight; ticks.width = Math.round(tw * d); ticks.height = Math.round(th * d); tx.setTransform(d, 0, 0, d, 0, 0); rollW = WEIGHT.map((w, i) => widths(rateEl, '1248'[i], w)[0]); zone = -1; }
function drawTicks(x) {
  tx.clearRect(0, 0, tw, th); tx.fillStyle = '#fff';
  const z = tw / 4;
  for (let i = 0; i < 4; i++) { const n = 8 << i, w = Math.max(1, Math.min(2, z / n * .3)); for (let k = 0; k < n; k++) { const lx = i * z + (k + .5) * z / n, age = x * tw - lx; if (age < 0) break; const pop = Math.exp(-age / 70), h = th * (.56 + .44 * pop); tx.globalAlpha = .62 + .38 * pop; tx.fillRect(lx - w / 2, (th - h) / 2, w, h); } }
  tx.globalAlpha = 1;
}

// ── İç yapı etiketleri ──────────────────────────────────────────
const NS = 'http://www.w3.org/2000/svg', leads = $('.leads');
const tags = $$('.tags li').map((el, i) => {
  const path = document.createElementNS(NS, 'path'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', 2.6); leads.append(path, dot);
  return { el, path, dot, key: el.dataset.at, side: el.dataset.side, from: .3 + i * .07 };
});
const RING = { shell: [0, 20, 0, 29, 57], board: [0, 7, -23, 20.5, 22.5], cell: [0, 9, 28, 12, 18.5], coil: [0, -1.6, 27, 17.6, 17.6] }; // merkez x,y,z ve yarı eksenler
function placeTags(p, ry) {
  const ca = Math.cos(ry * Math.PI / 180), sa = Math.sin(ry * Math.PI / 180);
  const show = p > .02 && p < .9; leads.style.opacity = show ? 1 : 0;
  const low = { l: -99, r: -99 };
  for (const t of tags) {
    const on = p > t.from && p < .85; if (t.on !== on) t.el.classList.toggle('on', t.on = on);
    if (P || !show) continue;
    const [cx, cy, cz, ax, az] = RING[t.key], m = (t.side === 'r' ? 1 : -1) / Math.hypot(ax * ca, az * sa), [x, y0] = S.project(cx + ax * ax * ca * m, cy + S.mouse.G[t.key].position.y, cz + az * az * sa * m), len = ease(ramp(p, t.from, t.from + .07)) * (p < .85 ? 1 : 0);
    const ex = t.side === 'r' ? Math.max(x + 60, W * .5 + W * .19) : Math.min(x - 60, W * .5 - W * .19), px = mix(x, ex, len);
    const ly = Math.max(y0, low[t.side]); if (on) low[t.side] = ly + t.h + 12; // aynı taraftaki etiketler çakışmasın
    t.path.setAttribute('d', `M${x.toFixed(1)} ${y0.toFixed(1)}L${px.toFixed(1)} ${mix(y0, ly, len).toFixed(1)}`); t.path.style.opacity = t.dot.style.opacity = len > .01 ? 1 : 0; t.dot.setAttribute('cx', x.toFixed(1)); t.dot.setAttribute('cy', y0.toFixed(1));
    const tx0 = t.side === 'r' ? ex + 14 : ex - 14 - t.w; t.el.style.transform = `translate(${tx0.toFixed(1)}px,${(ly - 12).toFixed(1)}px)`;
  }
}

// ── Her kare ────────────────────────────────────────────────────
let now = performance.now(), prev = now, dirty = 3, intro = -1, slow = 0, lastY = scrollY, lastBand = '';
const nav = $('#nav'), PCT = $('#pct'), hero = $('.behind'), heroFoot = $('.hero-foot');
let win = '';
function frame(t) {
  requestAnimationFrame(frame);
  const size = innerWidth + 'x' + innerHeight; if (size !== win) { win = size; layout(); } // eski kaydırma konumu kaybolmadan önce
  const dt = Math.min(.05, (t - prev) / 1000 || .016); prev = t; now = t;
  const real = scrollY, gap = real - y; if (Math.abs(gap) > vh * 1.6) y = real - Math.sign(gap) * vh * 1.6;
  y = calm.matches ? real : Math.abs(real - y) < .15 ? real : y + (real - y) * (1 - Math.exp(-dt * 10));
  spinV += (real - lastY) * .0045; lastY = real; spinV *= Math.exp(-dt * 7); spin += spinV * dt * 9;
  const k = 1 - Math.exp(-dt * 8); ptr.sx += (ptr.x - ptr.sx) * k; ptr.sy += (ptr.y - ptr.sy) * k; ptr.pl += (ptr.l - ptr.pl) * Math.min(1, dt * 28); ptr.pr += (ptr.r - ptr.pr) * Math.min(1, dt * 28);
  runTweens(); texts(real);
  if (!S) return;

  const inXray = real > sec.guc.top - vh && real < sec.ic.top, inPick = real > pickTop() - vh && real < sec.sec.top + sec.sec.h, inEnd = real > sec.son.top - vh, inHero = real < vh * 1.2;
  const busy = y !== real || Math.abs(spinV) > .002 || tweens.size || intro >= 0 || inXray || inPick || Math.abs(ptr.x - ptr.sx) + Math.abs(ptr.y - ptr.sy) > .002 && (inHero || inEnd) || Math.abs(ptr.l - ptr.pl) + Math.abs(ptr.r - ptr.pr) > .01;
  const tq = prog('tasarim', y), tap = !calm.matches && tq > .52 && tq < .74; if (tap !== !!tapping) { tapping = tap ? t : 0; dirty = 2; }
  if (busy || tapping) dirty = 2; if (dirty <= 0) return; dirty--;
  draw(real, t); tune(dt);
}
const pickTop = () => sec.sec.top; let tapping = 0;

function draw(real, t) {
  const { uni, mouse, pad } = S; uni.uTime.value = calm.matches ? 2 : t / 1000 % 1000;
  // siyah bant: gerçek kaydırma konumundan
  let a = 0, b = 0; for (const [i, j] of [['guc', 'guc'], ['hiz', 'hiz'], ['son', 'foot']]) { const u = sec[i].top - real, v = sec[j].top + sec[j].h - real; if (v > 0 && u < H) { a = Math.max(0, u); b = Math.min(H, v); if (j === 'foot') b = H; } }
  S.band(a, b); const banded = b > a;
  const xr = real < sec.sec.top && banded; uni.uXray.value = xr ? 1 : 0; mouse.showXray(xr); pad.film.visible = xr;

  let p, padOn = false; const hp = prog('hiz', y), hx = mix(-.12, 1.13, ramp(hp, .05, .95)); if (hp > -.4 && real < sec.sec.top) rate(hx, hp);
  const cut = sec.sec.top - vh;
  if (real <= cut) { // ── kaydırma sahneleri
    p = poseAt(y);
    const hs = clamp(1 - y / vh); // açılışta gerçek mouse'u izler
    p.mx += ptr.sx * 9 * hs; p.mz += ptr.sy * 5 * hs; p.yaw += -ptr.sx * 5 * hs; p.rx += ptr.sy * 1.2 * hs;
    if (intro >= 0) { const e = clamp((t - intro) / 2100); p.ry += (1 - curve.out(e)) * -26; uni.uReveal.value = mix(-76, 190, ease(clamp((t - intro - 260) / 2300))); if (e === 1 && t - intro > 2600) { intro = -1; uni.uReveal.value = 1e4; } }
    const g = prog('guc', y), scr = screens('guc', y), on = ramp(scr, -.25, .3), by = ease(ramp(g, .55, .63)), up = ease(ramp(g, .82, .9));
    const level = .62 + .38 * ease(ramp(g, .2, .5)), X = mouse.path; const lv = Math.round(level * 100); if (PCT.textContent !== '' + lv) PCT.textContent = lv;
    const glow = on * (1 - up); mouse.X.coil.uniforms.uOn.value = pad.film.material.uniforms.uOn.value = glow;
    X.coil.uOn.value = on; X.coil.uEnd.value = 1 - up; X.chip.uOn.value = on * (1 + .35 * by); X.cell.uOn.value = on; X.cell.uDir.value = up > 0 ? -1 : 1; X.cell.uEnd.value = up > 0 ? up : 1 - by;
    mouse.X.cell.uniforms.uLevel.value = level; mouse.X.cell.uniforms.uOn.value = Math.max(1 - by, up);
    const i = prog('ic', y), shut = ease(ramp(i, .87, 1)), layer = (d, v) => v * ease(ramp(i, .05 + d, .3 + d)) * (1 - shut);
    mouse.explode([0, layer(.05, 24), layer(.035, 50), layer(.02, 72), layer(.01, 92), layer(0, 122)], ease(ramp(i, .16, .38)) * (1 - shut));
    if (y > sec.ic.top) { mouse.X.cell.uniforms.uOn.value = 0; mouse.X.coil.uniforms.uOn.value = X.coil.uOn.value = X.chip.uOn.value = 0; X.cell.uOn.value = 0; }
    if (hp > -.02) { p.ox = hx - .5; p.roll = 0; }
    padOn = y > sec.pad.top - vh * .1 && y < sec.ic.top; pad.unroll(p.unroll); pad.root.position.x = -35.5 + (1 - ease(ramp(prog('pad', y), .02, .2))) * -560;
    if (y > sec.pad.top) p.shade *= 1; mouse.finish(0); S.dock.visible = false;
  } else if (real < sec.son.top - vh) { // ── seçim
    mouse.explode([0, 0, 0, 0, 0, 0]); mouse.finish(cfg.fin);
    const r = view.getBoundingClientRect(), z = cfg.zoom, s = t / 1000;
    const w = mix(178, 624, z), hh = mix(P ? 118 : 150, P ? 330 : 440, z), fit = r.width / W, fh = r.height / H;
    p = { w: w / fit, h: hh / fh, rx: clamp(mix(24, 33, z) + cfg.rx, 4, 80), ry: mix(146, 150, z) + cfg.ry + (calm.matches ? 0 : Math.sin(s * .4) * 2.4), cy: mix(15, 6, z), ox: (r.left + r.width / 2) / W - .5, oy: .5 - (r.top + r.height / 2) / H, lift: cfg.lift, roll: 0, pitch: 0, shade: 1, mx: 0, mz: 0 };
    padOn = cfg.padX > -900; pad.unroll(cfg.unroll); pad.root.position.x = -35.5 + cfg.padX; S.dock.visible = cfg.dockX > -755; S.placeDock(cfg.dockX, cfg.matX, cfg.matY);
  } else { // ── kapanış
    mouse.explode([0, 0, 0, 0, 0, 0]); mouse.finish(0); S.dock.visible = false; const q = screens('son', y);
    p = { w: P ? 162 : 236, h: P ? 200 : 128, rx: 13 + ptr.sy * 2, ry: 226 - q * 42 - ptr.sx * 6, cy: 18, ox: 0, oy: .5 - (sec.son.top - real + sec.son.h * (P ? sec.son.h < 560 ? .8 : .72 : .735)) / H, shade: 0, lift: 0 };
  }
  let [pl, pr] = [ptr.pl, ptr.pr]; if (tapping) { const c = (t - tapping) / 1000 % 3.4, k = a => ease(clamp(1 - Math.abs(c - a) / .1)); pl = Math.max(pl, k(.7), k(1.05)); pr = Math.max(pr, k(1.9)); spin += .02 * k(2.6); }
  pad.root.visible = padOn; mouse.press(pl, pr); mouse.spin.rotation.x = spin;
  S.pose(p); S.render(a, b);
  if (real < sec.hiz.top && real > sec.ic.top - vh) placeTags(prog('ic', y), p.ry);
}

function rate(x, h) {
  const z = Math.floor(clamp(x, 0, .999) * 4); if (z !== zone) { zone = z; rateEl.style.fontWeight = WEIGHT[z]; rollEl.parentNode.style.setProperty('--w', rollW[z].toFixed(4) + 'em'); rollEl.style.transform = `translateY(${-1.1 * z}em)`; }
  zones.forEach((el, i) => { const on = x > i / 4 + .01; if (el.on !== on) el.classList.toggle('on', el.on = on); }); drawTicks(h < .05 ? -1 : x);
}

function texts(real) {
  mark(real);
  const s = clamp(y / vh, 0, 1.2); hero.style.transform = `translateY(${(-s * vh * .2).toFixed(1)}px)`; hero.style.opacity = clamp(1 - s * 1.7).toFixed(3);
  if (y > 4) { heroFoot.style.opacity = clamp(1 - s * 3.4).toFixed(3); heroFoot.style.transition = 'none'; } else if (heroFoot.style.opacity) heroFoot.style.opacity = '';
  heroFoot.style.visibility = s > .35 ? 'hidden' : '';
  nav.classList.toggle('solid', real > sec.sec.top + 2 && real < sec.son.top - navH); // düz metinlerin üstünde beyaz zemin
  const q = prog('soz', y); $('.say').style.opacity = (1 - ramp(q, 1.02, 1.2)).toFixed(2); if (q > -.6 && q < 1.4) say.forEach((w, i) => { const v = ramp(q, .02 + i / say.length * .6, .02 + i / say.length * .6 + .1).toFixed(2); if (w.k !== v) w.style.setProperty('--k', w.k = v); });
  for (const o of beats) { const v = prog(o.id, y), st = v < o.a ? '' : v < o.b ? 'on' : 'past'; if (st !== o.st) { o.el.classList.remove('on', 'past'); if (st) o.el.classList.add(st); o.st = st; } }
}

// kare hızı düşerse çözünürlüğü biraz indir
function tune(dt) { if (document.hidden) return; slow = slow * .96 + (dt > .026 ? 1 : 0) * .04; const least = devicePixelRatio >= 2 ? 1.5 : 1; if (slow > .6 && ratio > least) { ratio = Math.max(least, ratio - .25); slow = 0; fit(S); } }

// ── Seçim arayüzü ───────────────────────────────────────────────
const odo = $('#odo'); let digitW = null;
function setPrice(n) {
  const s = fmt(n); $('#priceText').textContent = s;
  if (odo.children.length !== s.length) odo.replaceChildren(...[...s].map(c => { const i = document.createElement('i'), b = document.createElement('b'); if (/\d/.test(c)) for (let d = 0; d < 10; d++) { const u = document.createElement('u'); u.textContent = d; b.append(u); } else b.textContent = c; i.append(b); return i; }));
  digitW ||= widths(odo, '0123456789');
  [...s].forEach((c, i) => { if (/\d/.test(c)) { odo.children[i].style.width = digitW[c].toFixed(4) + 'em'; odo.children[i].firstChild.style.transform = `translateY(${-c}em)`; } });
}
function choosePad(k) {
  const was = choice.pad; choice.pad = k; setPrice(PRICE[k]); if (was === k) return; dirty = 3;
  to(cfg, 'lift', 74, 420, 'out');
  let wait = 120;
  if (was === 'flex') { to(cfg, 'unroll', 0, 760, 'io', wait); to(cfg, 'padX', -1000, 620, 'in', wait + 620); wait += 780; }
  if (was === 'dock') { to(cfg, 'matX', 760, 620, 'in', wait); to(cfg, 'matY', 34, 260, 'out', wait - 60); to(cfg, 'dockX', -760, 620, 'in', wait + 90); wait += 420; }
  to(cfg, 'zoom', k === 'yok' ? 0 : 1, 1100, 'io', wait - 200);
  if (k === 'flex') { if (cfg.padX < -690) { cfg.padX = -700; cfg.unroll = 0; } to(cfg, 'padX', 0, 700, 'out', wait); to(cfg, 'unroll', 1, 1150, 'io', wait + 300); wait += 1200; }
  if (k === 'dock') { if (cfg.dockX < -750) { cfg.dockX = -754; cfg.matX = 760; cfg.matY = 34; } to(cfg, 'dockX', 0, 900, 'out', wait); to(cfg, 'matX', 0, 900, 'out', wait + 260); to(cfg, 'matY', 0, 460, 'io', wait + 980); wait += 1250; }
  to(cfg, 'lift', 0, 620, 'io', wait + 60);
  tweens.set('lift0', { o: cfg, k: 'lift', v: 74, ms: 420, e: curve.out, at: now, from: null });
}
$('#panel').addEventListener('change', e => {
  if (e.target.name === 'renk') { choice.renk = e.target.value; $('#colorName').textContent = COLOR[choice.renk]; to(cfg, 'fin', choice.renk === 'titanyum' ? 1 : 0, 1100); }
  if (e.target.name === 'pad') choosePad(e.target.value);
  dirty = 3;
});
let drag = null;
view.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; view.setPointerCapture(e.pointerId); view.classList.add('used'); });
view.addEventListener('pointermove', e => { if (!drag) return; cfg.ry += (e.clientX - drag.x) * .42; if (e.pointerType === 'mouse') cfg.rx = clamp(cfg.rx + (e.clientY - drag.y) * .25, -30, 50); drag.x = e.clientX; drag.y = e.clientY; dirty = 2; });
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, () => { drag = null; });

// ── Ön sipariş penceresi ────────────────────────────────────────
const dlg = $('#order'), form = $('#orderForm'), msg = $('#orderMsg'), mail = $('#mail');
for (const b of $$('[data-order]')) b.addEventListener('click', () => {
  const t = `OM-01 ${COLOR[choice.renk]}, ${PADS[choice.pad]}. ${fmt(PRICE[choice.pad])}`; $('#chosen').textContent = `OM-01 ${COLOR[choice.renk]}, ${PADS[choice.pad]}`; $('#chosenPrice').textContent = fmt(PRICE[choice.pad]); $('#orderPick').value = t; msg.textContent = ''; msg.className = 'msg'; dlg.showModal(); mail.focus();
});
$('[data-close]').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
form.addEventListener('submit', async e => {
  e.preventDefault(); const btn = $('[type=submit]', form), say2 = (t, c) => { msg.textContent = t; msg.className = 'msg ' + c; };
  if (!mail.checkValidity()) { say2('Geçerli bir e-posta yaz, örneğin ad@ornek.com.', 'bad'); mail.focus(); return; }
  btn.disabled = true;
  try { const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(form)).toString() }); if (!r.ok) throw 0; say2(`Listedesin. Ön sipariş açılınca ${mail.value} adresine yazacağız.`, 'ok'); }
  catch { say2('Kaydedilemedi. Bağlantını kontrol edip yeniden dene.', 'bad'); }
  btn.disabled = false;
});

// ── Menü: sahnelerin üstünden uçmak yerine siyah film geçer ─────
const wipe = $('#wipe'), ENTER = { tasarim: .1, guc: .07, ic: .57, hiz: .1 }, nextFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); let moving = false;
async function travel(id) {
  const s = sec[id]; if (!s || moving) return; const goal = id === 'giris' ? 0 : Math.round(s.top + (ENTER[id] || 0) * (s.h - vh));
  const jump = () => { scrollTo({ top: goal, behavior: 'instant' }); y = goal; dirty = 5; }, o = { easing: 'cubic-bezier(.72,0,.18,1)', fill: 'forwards' };
  try { history[location.hash === '#' + id ? 'replaceState' : 'pushState'](null, '', '#' + id); } catch {} s.el.tabIndex = -1; moving = true;
  if (calm.matches || Math.abs(goal - scrollY) < 8) jump();
  else { await wipe.animate([{ transform: 'translateY(101%)' }, { transform: 'none' }], { ...o, duration: 460 }).finished; jump(); await nextFrame(); wipe.animate([{ transform: 'none' }, { transform: 'translateY(-101%)' }], { ...o, duration: 720 }); }
  s.el.focus({ preventScroll: true }); moving = false;
}
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); travel(a.hash.slice(1)); });
addEventListener('popstate', async () => { await nextFrame(); y = lastY = scrollY; dirty = 5; });
const links = $$('.nav nav a').map(a => ({ a, id: a.hash.slice(1) })); let here = '';
function mark(at) { let id = ''; for (const k in sec) if (sec[k].top <= at + vh * .5) id = k; if (id !== here) { here = id; for (const l of links) l.id === id ? l.a.setAttribute('aria-current', 'true') : l.a.removeAttribute('aria-current'); } }
const seen = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }, { rootMargin: '0px 0px -8% 0px' });

// ── Başlat ──────────────────────────────────────────────────────
const fonts = Promise.race([Promise.all([document.fonts.load('650 40px "Mona Sans"', 'Şş'), document.fonts.load('650 40px "Mona Sans"', 'Aa')]), new Promise(r => setTimeout(r, 2500))]);
await fonts; setPrice(PRICE.flex); layout();
const to0 = location.hash.slice(1); if (sec[to0] && performance.getEntriesByType('navigation')[0]?.type === 'navigate') scrollTo({ top: to0 === 'giris' ? 0 : sec[to0].top + (ENTER[to0] || 0) * (sec[to0].h - vh), behavior: 'instant' });
y = scrollY; requestAnimationFrame(frame);
root.classList.add('ready'); for (const el of $$('.rise, .specs dl > div')) seen.observe(el);
await new Promise(r => setTimeout(r, 60)); // başlık hemen girsin, model arkadan hazırlansın
try {
  if (root.classList.contains('flat')) throw new Error('eski tarayıcı');
  const b64 = $('#model').textContent.trim(), bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const st = createStage(canvas, await readModel(bytes.buffer)); $('#model').remove();
  ratio = Math.min(devicePixelRatio || 1, 2); fit(st); await st.warm(); S = st; S.uni.uReveal.value = -76; fit(S);
  if (scrollY < vh * .4 && !calm.matches) intro = performance.now() + 60; else S.uni.uReveal.value = 1e4;
  canvas.addEventListener('webglcontextrestored', () => { dirty = 3; });
} catch (e) { console.warn('3B kapalı:', e.message); root.classList.add('flat'); for (const im of [...$('#yedek').content.children]) $(`#${im.dataset.for} .pin`).append(im); PCT.textContent = 100; rate(1.13, 1); }
dirty = 3; if (S) requestAnimationFrame(() => root.classList.add('lit'));
let rw = 0; new ResizeObserver(() => { cancelAnimationFrame(rw); rw = requestAnimationFrame(layout); }).observe(document.body); addEventListener('resize', layout);
if (DEV) window.__st = { replay() { intro = performance.now(); }, ready: performance.now(), get S() { return S; }, cfg, go: v => { scrollTo({ top: v, behavior: 'instant' }); y = v; dirty = 5; }, get sec() { return sec; }, get vh() { return vh; } };
