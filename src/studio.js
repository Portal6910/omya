import {
  WebGLRenderer, PMREMGenerator, Scene, Mesh, SphereGeometry, ShaderMaterial, BackSide, Vector3, NeutralToneMapping, SRGBColorSpace,
} from 'three';

/** Yazılımla kurulmuş fotoğraf stüdyosu: her ışık yumuşak kenarlı bir panel. */
const LIGHTS = {
  // Beyaz sahne: üstte dev softbox, arkada sırt ışığı, yanlarda şeritler
  day: {
    ambient: [.34, .2, .5],
    boxes: [
      { at: [.05, 1, .12], size: [.95, .55], soft: .5, power: 5.2 },
      { at: [0, .42, -1], size: [1.5, .2], soft: .22, power: 5 },
      { at: [-1, .34, .12], size: [.62, .16], soft: .2, power: 5.4 },
      { at: [1, .5, .3], size: [.7, .34], soft: .4, power: 2 },
      { at: [-.35, .12, 1], size: [.35, .5], soft: .5, power: .55 },
    ],
  },
  // Siyah sahne: yalnızca kenarları çizen ışıklar
  night: {
    ambient: [.012, .008, .006],
    boxes: [
      { at: [0, .5, -1], size: [1.35, .16], soft: .18, power: 15 },
      { at: [-1, .32, -.36], size: [.55, .13], soft: .18, power: 11 },
      { at: [1, .32, -.44], size: [.55, .12], soft: .18, power: 7 },
      { at: [.1, 1, -.16], size: [1, .16], soft: .34, power: 2 },
    ],
  },
};

export function createRenderer(canvas) {
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.outputColorSpace = SRGBColorSpace;
  r.toneMapping = NeutralToneMapping;
  r.setClearColor(0, 0);
  return r;
}

export function bakeLight(renderer, name) {
  const { ambient, boxes } = LIGHTS[name], n = boxes.length;
  const up = new Vector3(0, 1, 0), side = new Vector3(1, 0, 0);
  const C = [], U = [], V = [], S = [];
  for (const b of boxes) {
    const c = new Vector3(...b.at).normalize();
    const u = new Vector3().crossVectors(Math.abs(c.y) > .9 ? side : up, c).normalize();
    if (Math.abs(c.y) > .9) u.set(1, 0, 0).addScaledVector(c, -c.x).normalize();
    C.push(c); U.push(u); V.push(new Vector3().crossVectors(c, u));
    S.push(b.size[0], b.size[1], b.soft, b.power);
  }
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false, toneMapped: false,
    uniforms: { C: { value: C }, U: { value: U }, V: { value: V }, S: { value: S }, A: { value: ambient } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 C[${n}],U[${n}],V[${n}];uniform float S[${n * 4}];uniform vec3 A;
      void main(){vec3 r=normalize(d);float l=r.y>0.?mix(A.y,A.x,sqrt(r.y)):mix(A.y,A.z,sqrt(-r.y));
      for(int i=0;i<${n};i++){float k=dot(r,C[i]);if(k<=.02)continue;vec2 p=vec2(dot(r,U[i]),dot(r,V[i]))/k;
        float s=S[i*4+2];vec2 q=1.-smoothstep(vec2(-s),vec2(s),abs(p)-vec2(S[i*4],S[i*4+1]));
        l+=q.x*q.y*S[i*4+3];}
      gl_FragColor=vec4(vec3(l),1.);}`,
  });
  const scene = new Scene(); scene.add(new Mesh(new SphereGeometry(10, 48, 32), mat));
  const pm = new PMREMGenerator(renderer), rt = pm.fromScene(scene, 0, .1, 100);
  pm.dispose(); mat.dispose();
  return rt.texture;
}
