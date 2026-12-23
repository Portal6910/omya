import { readModel } from './model.js';
import { createStage } from './stage.js';
await Promise.all(['Şş', 'Aa'].map(t => document.fonts.load('650 40px "Mona Sans"', t))); // yazılar dokulara çizilmeden önce
const S = createStage(document.getElementById('c'), await readModel(await (await fetch('/model.bin')).arrayBuffer()));
S.pad.root.visible = false;
const D = { w: 170, h: 130, rx: 24, ry: 150, cy: 16 };
window.lab = { S, shot(o = {}, f) {
  S.size(innerWidth, innerHeight, 1); S.mouse.explode([0, 0, 0, 0, 0, 0]); S.mouse.showXray(!!o.xray); S.uni.uXray.value = o.xray ? 1 : 0;
  document.body.style.background = o.dark ? '#000' : '#fff'; S.band(0, o.dark ? innerHeight : 0); f?.(S); S.pose({ ...D, ...o }); S.render(); return S.renderer.info.render; } };
/** 3B açılmayan tarayıcılar için hazır görseller: src/yedek-*.webp */
lab.posters = async () => {
  const cv = S.renderer.domElement, out = [];
  const save = async (name, w, h, pose, f) => {
    S.size(w, h, 1); S.uni.uTop.value.set(1e5, 2e5); S.mouse.explode([0, 0, 0, 0, 0, 0]); const x = !!pose.xray; S.mouse.showXray(x); S.uni.uXray.value = x ? 1 : 0; S.band(0, x ? h : 0); f?.(S); S.pose({ ...D, ...pose }); S.render(0, x ? h : 0);
    const b = await new Promise(r => cv.toBlob(r, 'image/webp', .68)); await fetch('/save/yedek-' + name + '.webp', { method: 'POST', body: b }); out.push(name + ' ' + Math.round(b.size / 1024) + ' KB');
  };
  S.pad.root.visible = false; await save('giris', 960, 560, { w: 168, h: 98, rx: 16, ry: 143, cy: 17 });
  S.pad.root.visible = S.pad.film.visible = true; await save('guc', 960, 560, { xray: 1, w: 230, h: 138, rx: 33, ry: 330, cy: 12 }, () => { S.uni.uTime.value = 2; S.mouse.X.coil.uniforms.uOn.value = S.pad.film.material.uniforms.uOn.value = 1; for (const k of ['coil', 'chip', 'cell']) S.mouse.path[k].uOn.value = 1; S.mouse.X.cell.uniforms.uLevel.value = .8; });
  S.pad.root.visible = false; await save('ic', 760, 700, { w: 190, h: 208, rx: 20, ry: 142, cy: 78, oy: -.01 }, () => S.mouse.explode([0, 24, 50, 72, 92, 122], 1));
  return out.join(' | ');
};
lab.shot();
