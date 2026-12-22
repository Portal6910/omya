import { BufferGeometry, BufferAttribute, DataTexture, RedFormat, LinearFilter, UnsignedByteType } from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

/** model.bin → three.js geometrileri (birim: mm) ve zemin gölgesi dokuları. */
export async function readModel(buffer) {
  await MeshoptDecoder.ready;
  const hl = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, hl)));
  const at = ([o, l]) => new Uint8Array(buffer, 4 + hl + o, l);
  const parts = {};
  for (const [name, p] of Object.entries(head.parts)) {
    const vb = new Uint8Array(p.n * 12), ib = new Uint8Array(p.i * 4);
    MeshoptDecoder.decodeVertexBuffer(vb, p.n, 12, at(p.v));
    MeshoptDecoder.decodeIndexBuffer(ib, p.i, 4, at(p.x));
    const u = new Uint16Array(vb.buffer), s = new Int16Array(vb.buffer);
    const pos = new Float32Array(p.n * 3), nrm = new Float32Array(p.n * 3), ao = new Uint8Array(p.n * 2);
    for (let i = 0; i < p.n; i++) {
      for (let a = 0; a < 3; a++) pos[i * 3 + a] = p.lo[a] + u[i * 6 + a] * p.step;
      ao[i * 2] = vb[i * 12 + 6]; ao[i * 2 + 1] = vb[i * 12 + 7];
      let x = s[i * 6 + 4] / 32752, y = s[i * 6 + 5] / 32752; const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { const X = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), Y = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = X; y = Y; }
      const l = Math.hypot(x, y, z); nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nrm, 3));
    g.setAttribute('ao', new BufferAttribute(ao, 2, true));
    const idx = new Uint32Array(ib.buffer);
    g.setIndex(new BufferAttribute(p.n < 65536 ? new Uint16Array(idx) : idx, 1));
    g.computeBoundingSphere();
    parts[name] = g;
  }
  const { res, size, lifts } = head.shadow;
  const shadows = head.shadow.at.map(c => {
    const t = new DataTexture(at(c).slice(), res, res, RedFormat, UnsignedByteType);
    t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
    return t;
  });
  return { parts, shadow: { size, lifts, maps: shadows } };
}
