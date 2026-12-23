import * as T from 'three';
import { solid, xray, uni } from './materials.js';

export const PAD = { w: 450, d: 400, h: 3.2, r: 16 };
export const CELL_AT = [35.5, 0];                       // mouse bobininin oturduğu bölge (pad merkezine göre)

/** 6×3 = 18 yarış pisti biçimli bakır bobin (mm cinsinden çizilir). */
const COILS = `float coils(vec2 p,out vec2 id,out float d){vec2 s=vec2(71.,125.3);id=clamp(floor(p/s+vec2(3.,1.5)),vec2(0.),vec2(5.,2.));
  vec2 q=p-(id-vec2(2.5,1.))*s;vec2 b=abs(q)-vec2(33.,60.)+26.;d=-(length(max(b,0.))+min(max(b.x,b.y),0.)-26.);
  float k=d/2.3,w=fwidth(k)*1.1+1e-4,l=abs(fract(k)-.5);return (1.-smoothstep(.27-w,.27+w,l))*step(1.2,d)*step(d,24.2);}`;

function knit() {
  const n = 128, d = new Uint8Array(n * n * 4); let s = 9; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = Math.sin((x + (y >> 3 & 1) * 4) / 8 * Math.PI * 2), b = Math.sin(y / 8 * Math.PI * 2), p = (y * n + x) * 4;
    d[p] = 128 + a * 52 + (rnd() - .5) * 60; d[p + 1] = 128 + b * 52 + (rnd() - .5) * 60; d[p + 2] = 220; d[p + 3] = 255;
  }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export function buildPad() {
  const root = new T.Group(), { w: L, d: D, h, r } = PAD, N = 168;
  const S = Array.from({ length: N + 1 }, (_, i) => { // uçlarda sık, ortada seyrek
    const e = 8; if (i <= e) return r * (1 - Math.cos(i / e * Math.PI / 2)); if (i >= N - e) return L - r * (1 - Math.cos((N - i) / e * Math.PI / 2)); return r + (L - 2 * r) * (i - e) / (N - 2 * e);
  });
  const half = s => { const e = Math.min(s, L - s); return D / 2 - (e < r ? r - Math.sqrt(Math.max(0, r * r - (r - e) ** 2)) : 0); };
  // yüzey: t yönünde iki kenar + kenar şeridi
  const sheet = (off, cols, flip) => {
    const n = (N + 1) * cols.length, g = new T.BufferGeometry(), idx = [];
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
    const uv = new Float32Array(n * 2), m = cols.length;
    for (let i = 0; i <= N; i++) for (let j = 0; j < m; j++) { uv[(i * m + j) * 2] = S[i]; uv[(i * m + j) * 2 + 1] = cols[j](half(S[i])); if (i < N && j < m - 1) { const a = i * m + j, b = a + m; flip ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1); } }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('ao', new T.BufferAttribute(new Uint8Array(n * 2).fill(255), 2, true)); g.setIndex(idx);
    return { g, off, cols, m };
  };
  const top = sheet(h / 2, [e => -e, e => e], false), under = sheet(-h / 2, [e => -e, e => e], true);
  const wall = side => { const w = sheet(0, [e => side * e, e => side * e], side > 0); w.wall = side; return w; };
  const walls = [wall(-1), wall(1)];

  const fabric = solid({ color: 0x1a1b1d, roughness: .94, normalMap: knit(), normalScale: new T.Vector2(.55, .55) }); fabric.normalMap.repeat.set(1 / 7, 1 / 7);
  const edge = solid({ color: 0x47484b, roughness: .5 });
  const print = solid({ color: 0x0c0c0d, roughness: .5, side: T.DoubleSide }), base = print.onBeforeCompile;
  print.customProgramCacheKey = () => 'print';
  print.onBeforeCompile = s => {
    base(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vMm;${COILS}\nfloat gCu;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{vec2 id;float d;gCu=coils(vMm-vec2(225.,0.),id,d);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.36,.15),gCu);}')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=gCu;roughnessFactor=mix(roughnessFactor,.3,gCu);');
  };
  const solidGroup = new T.Group(); root.add(solidGroup);
  for (const [s, m] of [[top, fabric], [under, print], [walls[0], edge], [walls[1], edge]]) { const x = new T.Mesh(s.g, m); x.frustumCulled = false; solidGroup.add(x); }

  // röntgende: tüm pad'in bobin haritası
  const film = new T.Mesh(new T.PlaneGeometry(L, D).rotateX(-Math.PI / 2), xray({ uv: true, uniforms: { uOn: { value: 0 }, uShow: { value: 1 } }, extra: `
    vec2 p=(vUv2-.5)*vec2(450.,-400.),id;float d;float l=coils(p,id,d);vec2 m=p-vec2(35.5,0.);float r=length(m);
    float near=exp(-r*r/9800.),act=step(length(id-vec2(3.,1.)),.1);
    vec3 hot=vec3(1.,.38,.11);float wave=.5+.5*sin(d*.62+uTime*6.);
    c=vec3(l*(.035+.13*near))*uShow; c+=hot*act*l*uOn*(.22+.95*wave*wave); c+=hot*uOn*exp(-r*r/2600.)*.16;
    c+=hot*uOn*.10*near*(1.-smoothstep(0.,.03,abs(fract(r/46.-uTime*.55)-.5)*.5))*exp(-r/90.);
    vec2 b=abs(p)-vec2(225.,200.)+16.;float o=length(max(b,0.))+min(max(b.x,b.y),0.)-16.;c+=vec3(.34)*(1.-smoothstep(.2,1.1,abs(o+1.2)))*uShow; c*=(1.-smoothstep(uTop.x,uTop.y,gl_FragCoord.y))*mix(uLow.z,1.,smoothstep(uLow.x,uLow.y,gl_FragCoord.y));` }));
  film.material.fragmentShader = film.material.fragmentShader.replace('void main()', COILS + '\nvoid main()');
  film.position.y = -h / 2; film.renderOrder = 3; root.add(film);

  // yumuşak gölge
  const shade = new T.Mesh(new T.PlaneGeometry(L + 260, D + 220).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...uni, uA: { value: 1 }, uS: { value: L }, uR: { value: 0 } },
    vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec2 uBand;uniform float uA,uS,uR;varying vec2 p;
      float rect(vec2 c,vec2 b,float s){vec2 q=abs(p-c)-b+18.;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-18.;return exp(-max(d,0.)/s)*(1.-smoothstep(0.,3.*s+20.,d));}
      void main(){if(gl_FragCoord.y>=uBand.x&&gl_FragCoord.y<uBand.y)discard;
        float a=rect(vec2(-225.+uS*.5,3.),vec2(uS*.5,196.),7.)*.34+rect(vec2(-225.+uS*.5,8.),vec2(uS*.5,196.),30.)*.10;
        a=max(a,rect(vec2(-225.+uS+uR*.2,3.),vec2(uR*.75,198.),13.)*.5*smoothstep(0.,10.,uR));gl_FragColor=vec4(0.,0.,0.,a*uA);}`,
  }));
  shade.position.y = -h - .1; shade.renderOrder = -2; root.add(shade);

  let last = -1;
  const e = h + .5, Rin = 11;
  /** u=0 rulo, u=1 serili */
  function unroll(u) {
    u = Math.min(1, Math.max(0, u)); if (u === last) return; last = u;
    const s0 = u * L, R = Math.sqrt((L - s0) * e / Math.PI + Rin * Rin), P = [0, 0, 0, 0];
    const place = s => {
      if (s <= s0) { P[0] = s; P[1] = -h / 2; P[2] = 0; P[3] = 1; return; }
      const a = s - s0, th = (R - Math.sqrt(Math.max(0, R * R - a * e / Math.PI))) * 2 * Math.PI / e, rho = R - e * th / (2 * Math.PI), sn = Math.sin(th), cs = Math.cos(th);
      P[0] = s0 + rho * sn; P[1] = -h / 2 + R - rho * cs; P[2] = -sn; P[3] = cs;
    };
    for (const sh of [top, under, ...walls]) {
      const p = sh.g.attributes.position.array, n = sh.g.attributes.normal.array, sg = Math.sign(sh.off) || 1;
      for (let i = 0; i <= N; i++) {
        place(S[i]); const hz = half(S[i]);
        for (let j = 0; j < sh.m; j++) {
          const k = (i * sh.m + j) * 3, off = sh.wall ? (j ? -h / 2 : h / 2) : sh.off;
          p[k] = P[0] + P[2] * off - L / 2; p[k + 1] = P[1] + P[3] * off; p[k + 2] = sh.cols[j](hz);
          if (sh.wall) { n[k] = 0; n[k + 1] = 0; n[k + 2] = sh.wall; } else { n[k] = P[2] * sg; n[k + 1] = P[3] * sg; n[k + 2] = 0; }
        }
      }
      sh.g.attributes.position.needsUpdate = sh.g.attributes.normal.needsUpdate = true;
    }
    shade.material.uniforms.uS.value = s0; shade.material.uniforms.uR.value = u > .995 ? 0 : R;
  }
  unroll(1);
  return { root, unroll, film, shade, solid: solidGroup, mat: { fabric, edge, print } };
}

/** Pad altı platform (BaseDock) ve üstündeki kullanıcının kendi pad'i. */
export function buildDock() {
  const root = new T.Group();
  const slab = (w, d, h, r, m, y) => {
    const s = new T.Shape(), a = w / 2 - r, b = d / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
    const g = new T.ExtrudeGeometry(s, { depth: h - .8, bevelThickness: .4, bevelSize: .4, bevelSegments: 3, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, y + .4, 0);
    g.setAttribute('ao', new T.BufferAttribute(new Uint8Array(g.attributes.position.count * 2).fill(255), 2, true));
    const k = new T.Mesh(g, m), o = new T.Group(); o.add(k);
    const sh = new T.Mesh(new T.PlaneGeometry(w + 160, d + 160).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { b: { value: new T.Vector2(w / 2 - 3, d / 2 - 3) }, s: { value: 8 }, a: { value: .4 } }, vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec2 b;uniform float s,a;varying vec2 p;void main(){vec2 q=abs(p-vec2(0.,3.))-b+14.;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-14.;gl_FragColor=vec4(0.,0.,0.,a*exp(-max(d,0.)/s)*(1.-smoothstep(0.,3.*s+14.,d)));}' }));
    sh.position.y = y - .05; sh.renderOrder = -2; o.add(sh); root.add(o); return { o, sh };
  };
  const dock = slab(380, 320, 2, 14, solid({ color: 0x0e0e10, roughness: .72 }), -5.2);
  const cloth = solid({ color: 0xa2a3a6, roughness: .95, normalMap: knit(), normalScale: new T.Vector2(.35, .35) }); cloth.normalMap.repeat.set(1 / 7, 1 / 7);
  const mat = slab(336, 276, 3, 10, cloth, -3.1);
  root.position.z = 14;
  return { root, cloth, place(dx, mx, my) { dock.o.position.x = dx; mat.o.position.set(mx, my, 0); mat.sh.position.y = -3.15 - my + .02; mat.sh.material.uniforms.s.value = 5 + my * .7; mat.sh.material.uniforms.a.value = .42 / (1 + my * .05); } };
}
