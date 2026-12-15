// Bake semua karakter menjadi file biner kecil: public/assets/chars/<id>.bin
// Pakai: node tools/bake.js [id ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHARS } from '../shared/characters.js';
import { model } from './models.js';
import { mesh, field, weights } from './sdf.js';
import { add, mul, sub, cross, dot, clamp } from '../shared/m3.js';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/assets/chars');
fs.mkdirSync(out, { recursive: true });
const only = process.argv.slice(2);
const pad = (x) => (x.length % 4 ? Buffer.concat([x, Buffer.alloc(4 - (x.length % 4))]) : x);
const buf = (T, a) => pad(Buffer.from(T.from(a).buffer));

// buang segitiga yang tertutup bagian lain, lalu titik yang tak terpakai
function cull(m, others) {
  const hid = m.pos.map((p) => others.some((f) => f(p) < -0.009)), idx = [], map = new Map(), keep = [];
  for (let t = 0; t < m.idx.length; t += 3) if (!(hid[m.idx[t]] && hid[m.idx[t + 1]] && hid[m.idx[t + 2]])) for (let k = 0; k < 3; k++) { const v = m.idx[t + k]; if (!map.has(v)) { map.set(v, keep.length); keep.push(v); } idx.push(map.get(v)); }
  m.idx = idx; for (const k of ['pos', 'nor', 'w']) m[k] = keep.map((i) => m[k][i]);
}

for (const { id } of CHARS) {
  if (only.length && !only.includes(id)) continue;
  const t0 = Date.now(), M = model(id), groups = [[], [], [], []];
  const solid = M.comps.filter((c) => !/alis|lensa|kacamata|kancing|mulut/.test(c.name));
  // medan jarak untuk ambient occlusion
  const fields = solid.map((c) => {
    const f = field(c), lo = [0, 1, 2].map((i) => Math.min(...c.prims.map((p) => p.lo[i])) - 0.17), hi = [0, 1, 2].map((i) => Math.max(...c.prims.map((p) => p.hi[i])) + 0.17);
    return (p) => (p[0] < lo[0] || p[1] < lo[1] || p[2] < lo[2] || p[0] > hi[0] || p[1] > hi[1] || p[2] > hi[2] ? 1 : f(p));
  });
  fields.forEach((f, i) => { f.src = solid[i]; });
  const occ = (p, n) => {
    let a = 0;
    for (const [d, w] of [[0.02, 0.4], [0.055, 0.35], [0.13, 0.25]]) { const q = add(p, mul(n, d)); let m = d; for (const f of fields) m = Math.min(m, f(q)); a += w * clamp((d - m) / d, 0, 1); }
    return 1 - 0.72 * a;
  };
  for (const c of M.comps) {
    const m = mesh({ ...c, h: c.h * (c.name === 'head' ? 1.2 : c.h < 0.0075 ? 1.25 : 1.6) }); if (!m.pos.length) { console.log('  kosong:', c.name); continue; }
    cull(m, fields.filter((f) => f.src !== c));
    groups[c.group].push({ ...m, col: m.pos.map((p, i) => { const a = occ(p, m.nor[i]), k = typeof c.color === 'function' ? c.color(p) : c.color; return k.map((v) => v * a); }) });
  }
  for (const r of M.raw) groups[r.group].push(r);
  for (const d of M.dec) groups[3].push({ ...d, col: d.pos.map(() => [1, 1, 1]), w: d.pos.map((p, i) => weights(d.host[i].prims, p, d.host[i].sig)) });

  const pos = [], nor = [], col = [], bi = [], bw = [], idx = [], uv = [], ranges = [];
  for (const g of groups) {
    const i0 = idx.length, v0 = pos.length / 3;
    for (const p of g) {
      const base = pos.length / 3;
      for (let t = 0; t < p.idx.length; t += 3) { // samakan arah lilitan segitiga dengan normal
        const [a, b, c] = [p.idx[t], p.idx[t + 1], p.idx[t + 2]], n = cross(sub(p.pos[b], p.pos[a]), sub(p.pos[c], p.pos[a]));
        if (dot(n, add(add(p.nor[a], p.nor[b]), p.nor[c])) > 0) idx.push(base + a, base + c, base + b); else idx.push(base + a, base + b, base + c);
      }
      p.pos.forEach((v, i) => { pos.push(...v); nor.push(...p.nor[i]); col.push(...p.col[i]); for (const [b, w] of p.w[i]) { bi.push(b); bw.push(w); } uv.push(...(p.uv?.[i] ?? [0, 0])); });
    }
    ranges.push([i0, idx.length - i0, v0, pos.length / 3 - v0]);
  }
  const n = pos.length / 3; if (n > 65535) throw new Error(id + ': terlalu banyak titik ' + n);
  const file = path.join(out, id + '.bin');
  fs.writeFileSync(file, Buffer.concat([Buffer.from(JSON.stringify({ n, i: idx.length, ranges }).padEnd(256)),
    buf(Int16Array, pos.map((v) => Math.round(v * 12000))), buf(Int8Array, nor.map((v) => Math.round(v * 127))), buf(Uint8Array, col.map((v) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255))),
    buf(Uint8Array, bi), buf(Uint8Array, bw.map((v) => Math.round(v * 255))), buf(Uint16Array, uv.map((v) => Math.round(v * 65535))), buf(Uint16Array, idx)]));
  console.log(id, n, 'titik', idx.length / 3, 'segitiga', Date.now() - t0, 'ms', (fs.statSync(file).size / 1024) | 0, 'KB');
}
