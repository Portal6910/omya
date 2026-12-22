import * as T from 'three';
import { createRenderer, bakeLight } from './studio.js';
import { uni } from './materials.js';
import { buildMouse } from './mouse.js';
import { buildPad, buildDock, CELL_AT } from './pad.js';

const FOV = 22, RAD = Math.PI / 180;

export function createStage(canvas, model) {
  const renderer = createRenderer(canvas), scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, 20, 6000);
  scene.environment = bakeLight(renderer, 'day'); uni.envNight.value = bakeLight(renderer, 'night');
  const tilt = new T.Group(), turn = new T.Group(), hold = new T.Group(); // eğim → dönüş → (kaldırma + kendi hareketi)
  scene.add(tilt); tilt.add(turn); turn.add(hold);
  const mouse = buildMouse(model.parts); hold.add(mouse.root);
  const pad = buildPad(); turn.add(pad.root); pad.root.position.set(-CELL_AT[0], 0, 27 - CELL_AT[1]);

  const dock = buildDock(); turn.add(dock.root); dock.root.visible = false;

  // zemin gölgesi: yüksekliğe göre üç doku arasında geçer
  const sh = model.shadow, sm = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...uni, a: { value: sh.maps[0] }, b: { value: sh.maps[1] }, k: { value: 0 }, o: { value: 1 } },
    vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=vec2(uv.x,1.-uv.y);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec2 uBand;uniform sampler2D a,b;uniform float k,o,uReveal,uXray;varying vec2 u;varying vec3 w;
      void main(){if(gl_FragCoord.y>=uBand.x&&gl_FragCoord.y<uBand.y&&uXray>.5)discard;float s=mix(texture2D(a,u).r,texture2D(b,u).r,k);
      float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
      gl_FragColor=vec4(0.,0.,0.,max(0.,s*s*o*smoothstep(0.,1.,(uReveal-w.x)/110.+.35)+n/255.));}`,
  });
  const shadow = new T.Mesh(new T.PlaneGeometry(sh.size, sh.size).rotateX(-Math.PI / 2), sm); shadow.position.y = .06; shadow.renderOrder = -1; turn.add(shadow);

  renderer.autoClear = false;
  let W = 1, H = 1, dpr = 1;
  const v = new T.Vector3();
  const api = {
    renderer, scene, cam, mouse, pad, dock: dock.root, placeDock: dock.place, tilt, turn, hold, shadow, uni,
    /** low: dar ekranda görünen yükseklik (metin altta durur), geniş ekranda 0 */
    size(w, h, ratio, low = 0) { W = w; H = h; dpr = ratio; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); uni.uTop.value.set((h - 124) * ratio, (h - 60) * ratio); if (low) uni.uLow.value.set((h - low * .74) * ratio, (h - low * .58) * ratio, .2); else uni.uLow.value.set(-2, -1, 1); },
    /**
     * s: { w,h: ekranda görünmesi gereken en az genişlik/yükseklik (mm), rx,ry,rz: açılar (°), cy: bakılan yükseklik (mm),
     *      ox,oy: ekrandaki kayma (ekran oranı), lift, mx,mz: mouse'un pad üstündeki yeri, roll/pitch/yaw: mouse'un kendi eğimi, shade }
     */
    pose(s) {
      const asp = W / H, view = Math.max(s.h, s.w / asp), dist = view / 2 / Math.tan(FOV / 2 * RAD);
      cam.aspect = asp; cam.position.set(0, 0, dist); cam.near = Math.max(5, dist - 800); cam.far = dist + 1200; cam.updateProjectionMatrix();
      cam.projectionMatrix.elements[8] = -2 * (s.ox || 0); cam.projectionMatrix.elements[9] = -2 * (s.oy || 0); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      tilt.rotation.set(s.rx * RAD, 0, (s.rz || 0) * RAD); turn.rotation.y = s.ry * RAD; turn.position.y = -(s.cy ?? 16);
      const lift = s.lift || 0, px = H * dpr / view, soft = (a, b) => Math.min(1, Math.max(0, (px - a) / (b - a))); // px: 1 mm kaç piksel
      uni.uFine.value = soft(2.2, 5); pad.mat.fabric.normalScale.setScalar(.55 * soft(4.5, 11)); dock.cloth.normalScale.setScalar(.35 * soft(4.5, 11));
      hold.position.set(s.mx || 0, lift, s.mz || 0); hold.rotation.set((s.pitch || 0) * RAD, (s.yaw || 0) * RAD, (s.roll || 0) * RAD);
      uni.uGround.value = Math.exp(-lift / 9);
      const [, l1, l2] = sh.lifts, far = lift > l1;
      sm.uniforms.a.value = sh.maps[far ? 1 : 0]; sm.uniforms.b.value = sh.maps[far ? 2 : 1]; sm.uniforms.k.value = Math.min(1, far ? (lift - l1) / (l2 - l1) : lift / l1);
      sm.uniforms.o.value = (s.shade ?? 1) * .8 * Math.max(0, 1 - Math.max(0, lift - l2) / 90); shadow.visible = sm.uniforms.o.value > .002; shadow.position.x = s.mx || 0; shadow.position.z = s.mz || 0; shadow.rotation.y = (s.yaw || 0) * RAD;
    },
    /** Siyah bölümün ekrandaki üst/alt sınırı (CSS pikseli, yukarıdan aşağı) */
    band(top, bottom) { uni.uBand.value.set(bottom <= top ? -2 : (H - bottom) * dpr, bottom <= top ? -1 : (H - top) * dpr); },
    /** İlk kareden önce gölgelendirici ve dokuları hazırlar; kaydırırken takılma olmaz. */
    async warm() {
      const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
      mouse.showXray(true); mouse.explode([0, 24, 50, 72, 92, 122], 1); uni.uXray.value = 1;
      await renderer.compileAsync(scene, cam);
      api.pose({ w: 1500, h: 1500, rx: 30, ry: 40, cy: 0 }); api.band(0, H / 2);
      renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(scene, cam); renderer.setScissorTest(false);
      for (const o of hidden) o.visible = false;
      mouse.explode([0, 0, 0, 0, 0, 0]); uni.uXray.value = 0; api.band(0, 0); renderer.setClearColor(0, 0); renderer.clear();
    },
    /** Mouse uzayındaki bir noktanın ekran konumu */
    project(x, y, z, obj = mouse.root) { v.set(x, y, z); obj.localToWorld(v); v.project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z]; },
    /** a,b: siyah bandın üst/alt sınırı (CSS pikseli). Bant tuvalde boyanır ki kaydırmada 3B ile hep aynı karede kalsın. */
    render(a = 0, b = 0) {
      renderer.setClearColor(0, 0); renderer.clear();
      if (b > a) { renderer.setScissorTest(true); renderer.setScissor(0, H - b, W, b - a); renderer.setClearColor(0, 1); renderer.clear(true, false, false); renderer.setScissorTest(false); }
      renderer.render(scene, cam);
    },
  };
  return api;
}
