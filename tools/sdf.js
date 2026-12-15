// Pemodelan SDF + surface nets: menghasilkan permukaan organik yang menyatu halus.
import { add, sub, mul, dot, len, norm, clamp, lerp, qrot, qinv } from '../shared/m3.js';

export const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

// ---------- primitif: { d(p), b: bone | fn(p)->[[bone,w]], lo, hi }
const box = (pts, r) => ({ lo: [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])) - r), hi: [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + r) });
export const ell = (c, r, b, q) => {
  const iq = q && qinv(q), R = Math.max(...r);
  return { b, ...box([c], R), d(p) {
    let v = sub(p, c); if (iq) v = qrot(iq, v);
    const k0 = Math.hypot(v[0] / r[0], v[1] / r[1], v[2] / r[2]);
    if (k0 < 1e-5) return -Math.min(...r);
    return k0 * (k0 - 1) / Math.hypot(v[0] / r[0] ** 2, v[1] / r[1] ** 2, v[2] / r[2] ** 2);
  } };
};
export const sph = (c, r, b) => ({ b, ...box([c], r), d: (p) => len(sub(p, c)) - r });
export const cone = (a, e, r1, r2, b) => {
  const ba = sub(e, a), l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  return { b, ...box([a, e], Math.max(r1, r2)), d(p) {
    const pa = sub(p, a), y = dot(pa, ba), z = y - l2;
    const xx = sub(mul(pa, l2), mul(ba, y)), x2 = dot(xx, xx), y2 = y * y * l2, z2 = z * z * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  } };
};
export const rbox = (c, h, r, b, q) => {
  const iq = q && qinv(q);
  return { b, ...box([c], Math.hypot(...h) + r), d(p) {
    let v = sub(p, c); if (iq) v = qrot(iq, v);
    const x = Math.abs(v[0]) - h[0] + r, y = Math.abs(v[1]) - h[1] + r, z = Math.abs(v[2]) - h[2] + r;
    return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r;
  } };
};
// tabung elips vertikal (jas/jubah), jari-jari berubah dari atas ke bawah
export const skirt = (c, yTop, yBot, rt, rb, b) => ({ b,
  lo: [c[0] - Math.max(rt[0], rb[0]), yBot, c[2] - Math.max(rt[1], rb[1])], hi: [c[0] + Math.max(rt[0], rb[0]), yTop, c[2] + Math.max(rt[1], rb[1])],
  d(p) {
    const t = clamp((yTop - p[1]) / (yTop - yBot), 0, 1), a = lerp(rt[0], rb[0], t), e = lerp(rt[1], rb[1], t);
    const side = (Math.hypot((p[0] - c[0]) / a, (p[2] - c[2]) / e) - 1) * Math.min(a, e);
    return Math.max(side, p[1] - yTop, yBot - p[1]);
  } });
export const torus = (c, R, r, b, q, sz = 1) => {
  const iq = q && qinv(q);
  return { b, ...box([c], Math.max(R, R * sz) + r), d(p) { let v = sub(p, c); if (iq) v = qrot(iq, v); return Math.hypot(Math.hypot(v[0], v[2] / sz) - R, v[1]) - r; } };
};
export const place = (pr, pos, q, b) => { // pindahkan primitif dari ruang lokal tulang ke ruang bind
  const iq = qinv(q), cs = [];
  for (let i = 0; i < 8; i++) cs.push(add(pos, qrot(q, [i & 1 ? pr.hi[0] : pr.lo[0], i & 2 ? pr.hi[1] : pr.lo[1], i & 4 ? pr.hi[2] : pr.lo[2]])));
  return { b: b ?? pr.b, ...box(cs, 0), d: (p) => pr.d(qrot(iq, sub(p, pos))) };
};

// ---------- noise
const hash = (x, y, z) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const noise = (x, y, z) => {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z);
  const L = (dy, dz) => lerp(hash(X, Y + dy, Z + dz), hash(X + 1, Y + dy, Z + dz), u);
  return lerp(lerp(L(0, 0), L(1, 0), v), lerp(L(0, 1), L(1, 1), v), w) * 2 - 1;
};
export const folds = (amp) => (p) => amp * 0.6 * (noise(p[0] * 9, p[1] * 24 + p[0] * 14, p[2] * 9) + 0.6 * noise(p[0] * 16 + 7, p[1] * 46 - p[0] * 20, p[2] * 16));

// ---------- komponen -> fungsi jarak
export const field = (c) => (p) => {
  let d = 1e3;
  for (const pr of c.prims) d = smin(d, pr.d(p), pr.k ?? c.k ?? 0.03);
  if (c.inf) d -= c.inf;
  if (c.disp) d += c.disp(p);
  if (c.subs) for (const s of c.subs) d = smax(d, -s.d(p), s.k ?? 0.004);
  if (c.clip) d = smax(d, c.clip(p), c.h * 0.6);
  return d;
};
export const grad = (f, p, e = 0.0015) => norm([
  f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]),
  f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]),
  f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]);

export const weights = (prims, p, sig = 0.02) => {
  const ds = prims.map((pr) => pr.d(p)), m = Math.min(...ds), acc = new Map();
  prims.forEach((pr, i) => {
    const w = Math.exp(-(ds[i] - m) / sig); if (w < 0.01) return;
    const bs = typeof pr.b === 'function' ? pr.b(p) : [[pr.b, 1]];
    for (const [b, bw] of bs) if (bw > 0) acc.set(b, (acc.get(b) || 0) + w * bw);
  });
  const a = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4), s = a.reduce((t, x) => t + x[1], 0);
  while (a.length < 4) a.push([0, 0]);
  return a.map(([b, w]) => [b, w / s]);
};

// surface nets
export function mesh(c) {
  const f = field(c), h = c.h, pad = h * 2 + (c.inf || 0) + 0.012;
  const lo = [0, 1, 2].map((i) => Math.min(...c.prims.map((p) => p.lo[i])) - pad), hi = [0, 1, 2].map((i) => Math.max(...c.prims.map((p) => p.hi[i])) + pad);
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1);
  const g = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++)
    g[id(x, y, z)] = (x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1) ? h : f([lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]);
  const vi = new Int32Array(g.length).fill(-1), pos = [], idx = [], v = new Array(8);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let m = 0;
    for (let i = 0; i < 8; i++) { v[i] = g[id(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2))]; if (v[i] < 0) m |= 1 << i; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, k = 0;
    for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) {
      const j = i | b; if (j === i || (v[i] < 0) === (v[j] < 0)) continue;
      const t = v[i] / (v[i] - v[j]);
      sx += (i & 1) + (b === 1 ? t : 0); sy += ((i >> 1) & 1) + (b === 2 ? t : 0); sz += (i >> 2) + (b === 4 ? t : 0); k++;
    }
    vi[id(x, y, z)] = pos.length;
    pos.push([lo[0] + (x + sx / k) * h, lo[1] + (y + sy / k) * h, lo[2] + (z + sz / k) * h]);
  }
  const quad = (a, b, e, d) => { if (a < 0 || b < 0 || e < 0 || d < 0) return; idx.push(a, b, e, a, e, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = g[id(x, y, z)] < 0;
    if (a !== g[id(x + 1, y, z)] < 0) quad(vi[id(x, y - 1, z - 1)], vi[id(x, y, z - 1)], vi[id(x, y, z)], vi[id(x, y - 1, z)]);
    if (a !== g[id(x, y + 1, z)] < 0) quad(vi[id(x - 1, y, z - 1)], vi[id(x - 1, y, z)], vi[id(x, y, z)], vi[id(x, y, z - 1)]);
    if (a !== g[id(x, y, z + 1)] < 0) quad(vi[id(x - 1, y - 1, z)], vi[id(x, y - 1, z)], vi[id(x, y, z)], vi[id(x - 1, y, z)]);
  }
  const nor = pos.map((p, i) => { // tarik titik tepat ke permukaan, lalu ambil normal
    for (let k = 0; k < 2; k++) { const d = f(p), G = grad(f, p); p = sub(p, mul(G, clamp(d, -h * 0.5, h * 0.5) * 0.9)); }
    pos[i] = p; return grad(f, p, 0.003);
  });
  return { pos, nor, idx, w: pos.map((p) => weights(c.prims, p, c.sig)), f };
}

// bola UV (mata, kelopak) dengan kutub di +Z
export function uvSphere(c, r, rings, segs, keep, b) {
  const pos = [], nor = [], idx = [], dirs = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j < segs; j++) {
    const a = (i / rings) ** 1.3 * Math.PI, t = (j / segs) * Math.PI * 2, d = [Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t), Math.cos(a)];
    pos.push([c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r]); nor.push(d); dirs.push(d);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const q = [i * segs + j, i * segs + (j + 1) % segs, (i + 1) * segs + (j + 1) % segs, (i + 1) * segs + j];
    if (keep && !q.every((k) => keep(dirs[k]))) continue;
    idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  return { pos, nor, idx, dirs, w: pos.map(() => [[b, 1], [0, 0], [0, 0], [0, 0]]) };
}
