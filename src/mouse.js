import * as T from 'three';
import { solid, xray, uni } from './materials.js';
import * as I from './internals.js';

const HOT = 0xff6a2a;

function wordmark() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center';
  g.font = '760 264px "Mona Sans", "Segoe UI", sans-serif'; g.letterSpacing = '-9px'; const b = g.measureText('oma'); g.fillText('omya', 512, 512 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2); // gövdeye göre küçük harf yüksekliğinden ortala
  const t = new T.CanvasTexture(c); t.anisotropy = 16; return t;
}

export function buildMouse(parts) {
  const root = new T.Group(), G = {};
  for (const k of ['base', 'coil', 'cell', 'board', 'wheel', 'shell']) root.add(G[k] = new T.Group());

  const mat = {
    shell: solid({ color: 0x0f0f11, roughness: .47, weave: .12, mark: wordmark(), ground: .75, dual: [0x7c7e84, .88, .37, 0, 0x26272a] }),
    button: solid({ color: 0x0f0f11, roughness: .47, weave: .12, dual: [0x7c7e84, .88, .37, 0, 0] }),
    gloss: solid({ color: 0x09090a, roughness: .3, dual: [0x5e6066, .88, .28, 0, 0] }),
    base: solid({ color: 0x0a0a0b, roughness: .55, ground: .8, dual: [0x1d1e20, 0, .5, 0, 0] }),
    rubber: solid({ color: 0x101011, roughness: .7 }),
    metal: solid({ color: 0xc4c6ca, metalness: 1, roughness: .24 }),
    ptfe: solid({ color: 0xececea, roughness: .42 }),
    liner: new T.MeshBasicMaterial({ color: 0x000000 }),
    copper: solid({ color: 0xc4794a, metalness: 1, roughness: .3 }),
    bits: solid({ vertexColors: true, mr: true, roughness: .5 }),
    board: null, cell: solid({ color: 0xa3a5a9, metalness: .92, roughness: .36 }),
    smoke: solid({ color: 0x0b0b0c, roughness: .12, transparent: true, opacity: .62, depthWrite: false }),
  };
  const [bm, mm] = I.boardTextures();
  mat.board = solid({ map: bm, roughnessMap: mm, metalnessMap: mm, roughness: 1, metalness: 1 });

  const X = {
    shell: xray({ gain: .5, fill: .006, pow: 2.6 }), thin: xray({ gain: .34, fill: .008, pow: 2.2 }), dim: xray({ gain: .16, fill: .004, pow: 1.6 }),
    coil: xray({ tint: HOT, gain: .25, fill: .16, pow: 1.4, uniforms: { uOn: { value: 0 } }, extra: 'c=mix(vec3(dot(c,vec3(.45))),c,clamp(uOn*3.,0.,1.));c*=.3+uOn*(1.2+.45*sin(uTime*5.-length(vObj.xz-vec2(0.,27.))*.55));c+=vec3(.05)*(1.-uOn);' }),
    cell: xray({ gain: .5, fill: .012, pow: 1.5, uniforms: { uLevel: { value: .62 }, uOn: { value: 1 }, uHot: { value: new T.Vector3(1, .36, .1) } },
      extra: `float z=(vObj.z-8.5)/39.,lv=1.-smoothstep(uLevel-.004,uLevel+.004,z),ed=exp(-abs(z-uLevel)*46.);
        c+=uHot*uOn*(lv*(.17+.05*sin(vObj.z*.9+uTime*5.))+ed*.55*step(uLevel,.995))+vec3(.075)*lv*(1.-uOn);` }),
  };
  const add = (g, geo, m, x) => {
    const s = new T.Mesh(geo, m); g.add(s);
    if (x) { const r = new T.Mesh(geo, x); r.renderOrder = 5; s.add(r); s.userData.x = r; }
    return s;
  };

  const M = {
    shell: add(G.shell, parts.shell, mat.shell, X.shell),
    btnL: add(G.shell, parts.btnL, mat.button, X.shell), btnR: add(G.shell, parts.btnR, mat.button, X.shell),
    side0: add(G.shell, parts.side0, mat.gloss, X.thin), side1: add(G.shell, parts.side1, mat.gloss, X.thin),
    liner: add(G.shell, parts.liner, mat.liner),
    tire: add(G.wheel, parts.tire, mat.rubber, X.dim), rim: add(G.wheel, parts.rim, mat.metal, X.thin),
    base: add(G.base, parts.base, mat.base, X.dim), feet: add(G.base, parts.feet, mat.ptfe, X.dim),
  };
  mat.liner.onBeforeCompile = s => { Object.assign(s.uniforms, uni); s.fragmentShader = 'uniform vec2 uBand;uniform float uXray;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', 'if(uXray>.5&&gl_FragCoord.y>=uBand.x&&gl_FragCoord.y<uBand.y)discard;'); };

  // tekerlek kendi ekseninde dönsün
  const axis = new T.Vector3(0, 23.4, -33.4); G.wheel.position.copy(axis);
  for (const c of [M.tire, M.rim]) { c.geometry = c.geometry.clone().translate(0, -axis.y, -axis.z); c.userData.x.geometry = c.geometry; }
  const spin = new T.Group(); G.wheel.add(spin); spin.add(M.tire, M.rim);
  add(G.wheel, I.rod(1, 17, 0, 0, 0, 0xc9cbce, 1, .3, 'x'), mat.bits, X.dim);
  // tuşlar arkadaki menteşeden bassın
  for (const b of ['btnL', 'btnR']) { const m = M[b], p = new T.Vector3(0, 35, -3); m.geometry.translate(-p.x, -p.y, -p.z); m.position.copy(p); }

  add(G.board, I.boardGeometry(), mat.board, xray({ gain: .1, fill: 0, pow: 1.2, uv: true, uniforms: { uArt: { value: bm } }, extra: 'c+=pow(texture2D(uArt,vUv2).rgb,vec3(1.4))*.42;' }));
  add(G.board, I.components(), mat.bits, X.dim);
  for (const l of I.labels()) {
    const p = new T.Mesh(new T.PlaneGeometry(l.w, l.d).rotateX(-Math.PI / 2).translate(l.x, l.y, l.z), new T.MeshBasicMaterial({ color: 0x8e9290, alphaMap: l.map, transparent: true, depthWrite: false }));
    G.board.add(p);
  }
  M.cell = add(G.cell, I.cellGeometry(), mat.cell, X.cell);
  const lab = solid({ map: I.cellLabel(), roughness: .5 }), lg = I.withAo(new T.PlaneGeometry(23, 31.4, 12, 12).rotateX(-Math.PI / 2)), lp = lg.attributes.position;
  for (let i = 0; i < lp.count; i++) { const u = lp.getX(i) / 12.75, v = (lp.getZ(i) + 2) / 19.5; lp.setY(i, 2.65 * (1 + .07 * (1 - u * u) * (1 - v * v)) + .05); }
  lg.translate(0, 8.85, 30); add(G.cell, lg, lab);
  add(G.cell, I.cellExtras(), mat.bits);
  M.coil = add(G.coil, I.coilGeometry(), mat.copper, X.coil);
  add(G.coil, I.coilExtras(), mat.bits);
  const win = new T.Mesh(I.withAo(new T.CylinderGeometry(19.45, 19.45, 1.1, 96).translate(0, 1.5, 27)), mat.smoke); G.base.add(win);

  // ── Enerji yolları (yalnızca röntgende) ──
  const flow = (pts, len) => {
    const u = { uLen: { value: len }, uOn: { value: 0 }, uEnd: { value: 1 }, uDir: { value: 1 } };
    const code = k => `float s=vUv2.x*uLen,q=fract(uDir*s/11.-uTime*1.7);q=smoothstep(0.,.75,q)*(1.-smoothstep(.93,1.,q));c=uTint*(${k})*uOn*(1.-smoothstep(uEnd-.02,uEnd+.01,vUv2.x));`;
    const a = new T.Mesh(I.wire(pts, .5, 90), xray({ tint: HOT, uniforms: u, uv: true, extra: code('.22+q*1.25') + 'c+=vec3(.5,.35,.2)*q*uOn*step(vUv2.x,uEnd);' }));
    const b = new T.Mesh(I.wire(pts, 2.1, 90, 14), xray({ tint: HOT, uniforms: u, uv: true, extra: code('(1.-f)*(.03+q*.2)') }));
    a.renderOrder = b.renderOrder = 7; G.board.add(a, b); return u;
  };
  const path = {
    coil: flow([[-2, 3.6, 12], [-6.5, 4.6, 8], [-10, 8.6, 4], [-13.8, 8.8, 0], [-13.8, 8.6, -5]], 24),
    cell: flow([[-13.8, 8.6, -5], [-10, 8.6, 1.5], [-3, 8.6, 4.4], [6, 8.8, 4.6], [9.4, 9.2, 7], [6, 9.2, 13]], 36),
    chip: flow([[-13.8, 8.6, -5], [-12.6, 8.6, -13], [-7, 8.6, -19], [3, 8.6, -20.4], [11, 8.6, -19], [13.6, 8.6, -14]], 46),
  };

  const order = ['base', 'coil', 'cell', 'board', 'wheel', 'shell'], home = { wheel: axis.y };
  return {
    root, G, M, mat, X, path, spin,
    /** 0: karbon siyah, 1: titanyum gümüş. Arada renk önden arkaya akar. */
    finish(t) { uni.uWipe.value = -90 + 180 * t; },
    press(l, r) { M.btnL.rotation.x = -l * .026; M.btnR.rotation.x = -r * .026; },
    /** Katmanları ayırır: alttan üste her katmanın yüksekliği (mm); flip: bobin bakır yüzünü döner. */
    explode(ys, flip = 0) {
      order.forEach((k, i) => { G[k].position.y = (home[k] || 0) + ys[i]; });
      const a = flip * Math.PI; G.coil.rotation.z = a; G.coil.position.y += 3.8 * (1 - Math.cos(a)); G.coil.position.x = 3.8 * Math.sin(a); uni.uAsm.value = 1 - Math.min(1, Math.max(...ys) / 26);
    },
    showXray(on) { root.traverse(o => { if (o.userData.x) o.userData.x.visible = on; }); for (const c of G.board.children) if (c.renderOrder === 7) c.visible = on; },
  };
}
