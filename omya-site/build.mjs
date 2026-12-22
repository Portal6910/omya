// node build.mjs           → dist/index.html (tek dosya, olduğu gibi yayınlanır)
// node build.mjs --serve   → http://127.0.0.1:4317 (her yenilemede yeniden derler)
import * as esbuild from 'esbuild';
import subset from 'subset-font';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('.', import.meta.url), read = p => readFile(new URL(p, root)), path = p => fileURLToPath(new URL(p, root));
const bundle = async (entry, minify) => (await esbuild.build({ entryPoints: [path(entry)], bundle: true, format: 'esm', minify, define: { DEV: String(!minify) }, write: false, target: 'es2022', logLevel: 'silent', legalComments: 'eof' })).outputFiles[0].text;

let fontCss;
async function fonts() {
  if (fontCss) return fontCss;
  const latin = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + 'ÇçÖöÜüıâîû×°·…–—’‘“”\u00a0', ext = 'ĞğİŞş₺';
  const face = async (f, text) => `@font-face{font-family:"Mona Sans";font-weight:200 900;font-stretch:75% 125%;font-display:swap;src:url(data:font/woff2;base64,${(await subset(await readFile(new URL(import.meta.resolve(`@fontsource-variable/mona-sans/files/mona-sans-${f}-standard-normal.woff2`))), text, { targetFormat: 'woff2' })).toString('base64')}) format("woff2");unicode-range:${[...new Set(text)].map(c => 'U+' + c.codePointAt(0).toString(16)).join()}}`;
  return fontCss = (await Promise.all([face('latin', latin), face('latin-ext', ext)])).join('');
}
export async function page(minify) {
  const [html, css, js, model, font] = await Promise.all([read('src/index.html'), read('src/style.css'), bundle('src/main.js', minify), read('src/model.bin'), fonts()]);
  const posters = (await Promise.all([['giris', 'OM-01, karbon siyah'], ['guc', 'OM-01 pad’in üstünde şarj olurken, içi görünür'], ['ic', 'OM-01’in katmanları']].map(async ([k, alt]) => existsSync(new URL(`src/yedek-${k}.webp`, root)) ? `<img data-for="${k}" alt="${alt}" src="data:image/webp;base64,${(await read(`src/yedek-${k}.webp`)).toString('base64')}">` : ''))).join('');
  const style = minify ? (await esbuild.transform(css.toString(), { loader: 'css', minify: true })).code : css.toString();
  const put = { FONT: font, CSS: style, JS: js.replaceAll('</script', '<\\/script'), MODEL: model.toString('base64'), POSTERS: posters };
  return html.toString().replace(/\/\*(FONT|CSS|JS|MODEL|POSTERS)\*\//g, (_, k) => put[k]);
}

if (process.argv.includes('--serve')) {
  const port = +process.env.PORT || 4317, types = { js: 'text/javascript', bin: 'application/octet-stream', html: 'text/html; charset=utf-8', png: 'image/png', jpg: 'image/jpeg' };
  createServer(async (q, s) => {
    const p = new URL(q.url, 'http://x').pathname, send = (t, b, c = 200) => { s.writeHead(c, { 'content-type': t, 'cache-control': 'no-store' }); s.end(b); };
    try {
      if (q.method === 'POST') { const body = []; for await (const c of q) body.push(c); const b = Buffer.concat(body); if (p.startsWith('/save/') && /^\/save\/[\w-]+\.(jpg|png|webp)$/.test(p)) { await writeFile(new URL('src/' + p.slice(6), root), b); return send('text/plain', 'ok'); } console.log('form:', b.length, 'bayt'); return send('text/plain', 'ok'); }
      if (p === '/') { // ?calm: hareketi azalt modu · ?nogl: WebGL yok (yalnızca deneme için)
        let h = await page(false), pre = ''; const f = new URL(q.url, 'http://x').searchParams;
        if (f.has('calm')) { h = h.replace('(prefers-reduced-motion: reduce)', 'all'); pre += "const mm=matchMedia;window.matchMedia=s=>s.includes('reduced-motion')?{matches:true,addEventListener(){}}:mm.call(window,s);"; }
        if (f.has('nogl')) pre += "const gc=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return/webgl/.test(t)?null:gc.call(this,t,...a)};";
        return send(types.html, pre ? h.replace('<body>', () => '<body><script>' + pre + '</script>') : h);
      }
      if (p === '/dist') return send(types.html, await read('dist/index.html'));
      if (p === '/lab') { const css = await fonts(); return send(types.html, (await read('lab.html')).toString().replace('/*FONT*/', () => css)); }
      const f = 'src' + p, ext = p.split('.').pop();
      if (ext === 'js' && existsSync(new URL(f, root))) return send(types.js, await bundle(f, false));
      if (types[ext] && existsSync(new URL(f, root))) return send(types[ext], await read(f));
      send('text/plain', 'yok', 404);
    } catch (e) { console.error(e.message); send('text/plain', String(e.message), 500); }
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
} else {
  const html = await page(true); await mkdir(new URL('dist/', root), { recursive: true }); await writeFile(new URL('dist/index.html', root), html);
  console.log('dist/index.html', (Buffer.byteLength(html) / 1024 / 1024).toFixed(2), 'MB');
}
