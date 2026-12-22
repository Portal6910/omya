import * as T from 'three';

/** Tüm malzemelerin paylaştığı değerler. */
export const uni = {
  uBand: { value: new T.Vector2(-2, -1) },   // siyah bölümün ekrandaki alt/üst sınırı (piksel)
  uXray: { value: 0 },                       // siyah bölümde röntgen açık mı
  uDay: { value: 1 }, uNight: { value: 1 },  // ışık şiddetleri
  uReveal: { value: 1e4 },                   // açılışta soldan sağa gelen ışık (mm)
  uAsm: { value: 1 },                        // 1: kapalı gövde gölgesi, 0: parça tek başına
  uGround: { value: 1 },                     // zemine yakınlık
  uTop: { value: new T.Vector2(1e5, 2e5) },  // menünün altında pad çizgileri söner (piksel)
  uLow: { value: new T.Vector3(-2, -1, 1) }, // dar ekranda alttaki metnin arkasında da söner
  uTime: { value: 0 },
  uFine: { value: 1 },                       // uzaktan bakınca ince doku söner (titreşim yapmasın)
  uWipe: { value: -90 },                     // renk geçiş çizgisi (mm, önden arkaya)
  envNight: { value: null },
};

const IN_BAND = 'gl_FragCoord.y>=uBand.x&&gl_FragCoord.y<uBand.y';

/** 2/2 karbon dokuma: r,g eğim; b parlaklık farkı. */
function twill() {
  const n = 128, c = n / 4, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = x / c | 0, j = y / c | 0, k = i + j & 3, fx = (x % c + .5) / c - .5, fy = (y % c + .5) / c - .5;
    const warp = k < 2, along = k & 1 ? .5 : -.5;
    const u = warp ? fx * 1.7 : (fx + along) * .55, v = warp ? (fy + along) * .55 : fy * 1.7;
    const p = (y * n + x) * 4;
    d[p] = 127.5 + 127.5 * u; d[p + 1] = 127.5 + 127.5 * v; d[p + 2] = warp ? 215 : 40; d[p + 3] = 255;
  }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
let weaveMap;

/**
 * Stüdyo malzemesi. Beyaz bölümde gündüz, siyah bölümde gece ışığıyla aydınlanır.
 * hide: röntgen açıkken siyah bölümde görünmez.
 */
export function solid({ hide = true, weave = 0, mark = null, ground = 0, mr = false, dual = null, ...opts }) {
  const m = new T.MeshPhysicalMaterial(opts);
  m.userData.u = { uWeave: { value: weave }, uMark: { value: mark }, uMarkInk: { value: new T.Color(0x8d8d8f) }, tWeave: { value: null } };
  if (dual) Object.assign(m.userData.u, { uB: { value: new T.Color(dual[0]) }, uBp: { value: new T.Vector3(dual[1], dual[2], dual[3]) }, uBink: { value: new T.Color(dual[4]) } });
  if (weave) m.userData.u.tWeave.value = weaveMap ||= twill();
  const def = (weave ? '#define WEAVE\n' : '') + (mark ? '#define MARK\n' : '') + (mr ? '#define MR\n' : '') + (dual ? '#define DUAL\n' : '');
  m.customProgramCacheKey = () => def + hide + ground;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni, m.userData.u);
    s.vertexShader = def + s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 ao; varying vec2 vAo; varying vec3 vObj, vObjN, vWorld;
        #ifdef WEAVE
        flat varying mat3 vNM;
        #endif
        #ifdef MR
        attribute vec2 mr; varying vec2 vMr;
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vAo=ao; vObj=position; vObjN=normal; vWorld=(modelMatrix*vec4(transformed,1.)).xyz;
        #ifdef WEAVE
        vNM=normalMatrix;
        #endif
        #ifdef MR
        vMr=mr;
        #endif`);
    s.fragmentShader = def + s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec2 uBand; uniform float uXray,uDay,uNight,uReveal,uAsm,uGround,uWeave,uFine; uniform samplerCube envNight;
        varying vec2 vAo; varying vec3 vObj, vObjN, vWorld; float gNight=0.;
        vec4 envMix(samplerCube day,vec3 d,float lod){return gNight>.5?textureLod(envNight,d,lod)*uNight:textureLod(day,d,lod)*uDay;}
        #ifdef WEAVE
        flat varying mat3 vNM; uniform sampler2D tWeave; vec3 gTilt; float gGloss;
        void readWeave(){vec3 w=pow(abs(normalize(vObjN)),vec3(6.));w/=w.x+w.y+w.z;vec3 p=vObj/4.8;
          vec3 a=texture2D(tWeave,p.xz).rgb-.5,b=texture2D(tWeave,p.zy).rgb-.5,c=texture2D(tWeave,p.xy).rgb-.5;
          gTilt=w.y*vec3(a.x,0.,a.y)+w.x*vec3(0.,b.y,b.x)+w.z*vec3(c.x,c.y,0.);gGloss=dot(w,vec3(b.z,a.z,c.z));}
        #endif
        #ifdef MARK
        uniform sampler2D uMark; uniform vec3 uMarkInk;
        #endif
        #ifdef DUAL
        uniform vec3 uB,uBp,uBink; uniform float uWipe; float gF=0.;
        #endif
        #ifdef MR
        varying vec2 vMr;
        #endif`)
      .replace('#include <envmap_physical_pars_fragment>', T.ShaderChunk.envmap_physical_pars_fragment.replaceAll('textureLod( envMap,', 'envMix( envMap,'))
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        gNight=(${IN_BAND})?1.:0.; ${hide ? 'if(gNight>.5&&uXray>.5)discard;' : ''}
        #ifdef WEAVE
        readWeave();
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef DUAL
        gF=1.-smoothstep(uWipe-7.,uWipe+7.,vObj.z-vObj.y*.35+6.); diffuseColor.rgb=mix(diffuseColor.rgb,uB,gF);
        #endif
        #ifdef MARK
        {vec2 q=vec2(vObj.x/27.,(vObj.z-37.)/-27.)+.5; if(vObjN.y>.2&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) diffuseColor.rgb=mix(diffuseColor.rgb,mix(uMarkInk,uBink,gF),texture2D(uMark,q).r);}
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef WEAVE
        roughnessFactor=clamp(roughnessFactor-gGloss*uWeave*uFine*.3,.05,1.);
        #endif
        #ifdef DUAL
        roughnessFactor=mix(roughnessFactor,uBp.y,gF);
        #endif
        #ifdef MR
        roughnessFactor=vMr.y;
        #endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        #ifdef MR
        metalnessFactor=vMr.x;
        #endif
        #ifdef DUAL
        metalnessFactor=mix(metalnessFactor,uBp.x,gF);
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef WEAVE
        normal=normalize(normal+vNM*gTilt*(uWeave*uFine*(1.-gF))*faceDirection);
        #endif`)
      .replace('#include <aomap_fragment>', `{
        float o=mix(vAo.y,vAo.x,uAsm); ${ground ? `o*=1.-uGround*${ground.toFixed(2)}*exp(-max(vObj.y,0.)/6.5)*(.55-.45*vObjN.y);` : ''}
        float nv=saturate(dot(geometryNormal,geometryViewDir));
        reflectedLight.indirectDiffuse*=o;
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(nv,o,material.roughness);
        reflectedLight.directDiffuse*=mix(.35,1.,o); reflectedLight.directSpecular*=o;
        #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect*=computeSpecularOcclusion(nv,o,material.clearcoatRoughness);
        #endif
        }`)
      .replace('#include <opaque_fragment>', `outgoingLight*=smoothstep(0.,1.,(uReveal-vWorld.x)/110.);
        #include <opaque_fragment>`);
  };
  return m;
}

/** Röntgen filmi: yalnızca siyah bölümde görünür, kenarlar ışıldar. */
export function xray({ tint = 0xffffff, gain = .55, fill = .012, pow = 2.4, extra = '', uniforms = {}, uv = false }) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false,
    uniforms: { ...uni, uTint: { value: new T.Color(tint).convertLinearToSRGB() }, uGain: { value: gain }, uFill: { value: fill }, ...uniforms },
    vertexShader: `varying vec3 vN,vV,vObj; varying vec2 vUv2;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-p.xyz;vObj=position;vUv2=${uv ? 'uv' : 'vec2(0.)'};gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform vec2 uBand,uTop;uniform vec3 uLow;uniform float uXray,uGain,uFill,uTime;uniform vec3 uTint;varying vec3 vN,vV,vObj;varying vec2 vUv2;
      ${Object.keys(uniforms).map(k => { const v = uniforms[k].value; return `uniform ${v?.isTexture ? 'sampler2D' : v?.isColor || v?.isVector3 ? 'vec3' : v?.isVector2 ? 'vec2' : 'float'} ${k};`; }).join('')}
      void main(){ if(uXray<.5||!(${IN_BAND}))discard;
        float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),${pow.toFixed(2)}); vec3 c=uTint*(f*uGain+uFill);
        ${extra}
        gl_FragColor=vec4(c,1.); }`,
  });
}
