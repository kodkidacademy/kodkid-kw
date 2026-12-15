// Pose = 43 kanal angka. Tangan & kaki diatur lewat posisi target (IK), bukan sudut sendi,
// supaya gerakan membentuk busur alami dan bisa dihaluskan dengan pegas.
import { J, JOINTS, PARENT } from '../shared/rig.js';
import { D2R, add, sub, mul, dot, cross, len, norm, clamp, qmul, qinv, qrot, qx, qy, qz, qypr, qaxis, qbasis } from '../shared/m3.js';

export const N = 43;
export const CH = { HX: 0, HY: 1, HZ: 2, HP: 3, HW: 4, HR: 5, SP: 6, SY: 7, SR: 8, NP: 9, NY: 10, NR: 11, R: 12, L: 20, RF: 28, LF: 34, MO: 40, EY: 41, FF: 42 };

// Bentuk ringkas pose:
// hip [x, y(1=berdiri), z]  rot [pitch, yaw, roll]  sp/nk [pitch, yaw, roll]
// R/L tangan [keluar, atas, depan (1 = panjang lengan, relatif bahu), siku, pergelangan, puntir, genggam, angkat bahu]
// rf/lf kaki [keluar, atas, depan (meter, dari titik pijak), lutut, pitch, yaw]   mo mulut  ey mata  ff kaki lemas
const MAP = { hip: 0, rot: 3, sp: 6, nk: 9, R: 12, L: 20, rf: 28, lf: 34, mo: 40, ey: 41, ff: 42 };
export function pose(base, spec) {
  const p = base ? Float32Array.from(base) : new Float32Array(N);
  for (const k in spec) { const o = MAP[k], v = spec[k]; if (o === undefined) continue; if (typeof v === 'number') p[o] = v; else for (let i = 0; i < v.length; i++) if (v[i] != null) p[o + i] = v[i]; }
  return p;
}
export function mirror(p) { // cermin kiri-kanan
  const q = Float32Array.from(p);
  for (let i = 0; i < 8; i++) { q[12 + i] = p[20 + i]; q[20 + i] = p[12 + i]; }
  for (let i = 0; i < 6; i++) { q[28 + i] = p[34 + i]; q[34 + i] = p[28 + i]; }
  for (const i of [0, 4, 5, 7, 8, 10, 11]) q[i] = -p[i];
  return q;
}

const perp = (v, d) => { const p = sub(v, mul(d, dot(v, d))), l = len(p); return l > 1e-4 ? mul(p, 1 / l) : null; };
const limb = (root, target, pole, a, b) => { // IK dua tulang; pole = arah sendi tengah menonjol
  let v = sub(target, root), d = len(v); if (d < 1e-4) { v = [0, -1, 0]; d = 1e-4; }
  const dir = mul(v, 1 / d); d = clamp(d, Math.abs(a - b) + 0.04, (a + b) * 0.9985);
  const pp = perp(pole, dir) || perp([0, 0, 1], dir) || [1, 0, 0], c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), s = Math.sqrt(1 - c * c);
  const u = add(mul(dir, c), mul(pp, s)), mid = add(root, mul(u, a)), end = add(root, mul(dir, d)), w = mul(sub(end, mid), 1 / b);
  return { u, w, mid, end, pp: perp(pp, u) || pp, flex: Math.acos(clamp(dot(u, w), -1, 1)) };
};

// hasil: lq (rotasi lokal), wp/wq (posisi & rotasi ruang root)
export function makeSolver(rig) {
  const lq = JOINTS.map(() => [0, 0, 0, 1]), wq = JOINTS.map(() => [0, 0, 0, 1]), wp = JOINTS.map(() => [0, 0, 0]), hip = [0, 0, 0], s = rig.s;
  const fk = (i) => { const p = PARENT[i]; wp[i] = add(wp[p], qrot(wq[p], rig.off[i])); wq[i] = qmul(wq[p], lq[i]); };
  const setW = (i, q) => { const p = PARENT[i]; wp[i] = add(wp[p], qrot(wq[p], rig.off[i])); wq[i] = q; lq[i] = qmul(qinv(wq[p]), q); };
  function solve(c, grab) {
    hip[0] = c[0] * s; hip[1] = c[1] * rig.hip; hip[2] = c[2] * s;
    wp[0] = hip; wq[0] = lq[0] = qypr(c[3] * D2R, c[4] * D2R, c[5] * D2R);
    lq[J.spine] = qypr(c[6] * D2R * 0.5, c[7] * D2R * 0.45, c[8] * D2R * 0.5); fk(J.spine);
    lq[J.chest] = qypr(c[6] * D2R * 0.5, c[7] * D2R * 0.55, c[8] * D2R * 0.5); fk(J.chest);
    lq[J.neck] = qypr(c[9] * D2R * 0.4, c[10] * D2R * 0.4, c[11] * D2R * 0.45); fk(J.neck);
    lq[J.head] = qypr(c[9] * D2R * 0.6, c[10] * D2R * 0.6, c[11] * D2R * 0.55); fk(J.head);
    for (let k = 0; k < 2; k++) {
      const x = k ? -1 : 1, o = k ? 20 : 12, S = k ? 'L' : 'R', cl = J['clav' + S], ar = J['arm' + S], fo = J['fore' + S], ha = J['hand' + S], fi = J['fing' + S];
      lq[cl] = qmul(qz(x * (c[o + 7] - 5) * D2R), qy(-x * clamp(c[o + 2], -0.4, 1) * 0.22)); fk(cl);
      const sh = add(wp[cl], qrot(wq[cl], rig.off[ar])), Q = wq[J.chest];
      let t = add(sh, qrot(Q, [c[o] * x * rig.reach, c[o + 1] * rig.reach, c[o + 2] * rig.reach]));
      const g = grab && grab[S]; if (g && g.w > 0) t = add(mul(t, 1 - g.w), mul(g.p, g.w));
      const ax = norm(sub(t, sh)), pole = qrot(qaxis(ax, x * c[o + 3] * D2R), qrot(Q, [0.5 * x, -0.45, -0.72]));
      const m = limb(sh, t, pole, rig.arm, rig.fore), y = mul(m.u, -1), z = mul(m.pp, -1);
      setW(ar, qbasis(cross(y, z), y, z));
      const tw = x * c[o + 5] * D2R * 0.5;
      lq[fo] = qmul(qx(-m.flex), qy(tw)); fk(fo);
      lq[ha] = qmul(qy(tw), qx(c[o + 4] * D2R)); fk(ha);
      lq[fi] = qz(-x * clamp(c[o + 6], -0.1, 1.15) * 1.75); fk(fi);
    }
    for (let k = 0; k < 2; k++) {
      const x = k ? -1 : 1, o = k ? 34 : 28, S = k ? 'L' : 'R', th = J['thigh' + S], sh = J['shin' + S], fo = J['foot' + S];
      const r = add(wp[0], qrot(wq[0], rig.off[th])), t = [c[o] * x * s, c[o + 1] * s + rig.ankle, c[o + 2] * s], K = c[o + 3] * D2R;
      const m = limb(r, t, qrot(wq[0], [Math.sin(K) * x, 0, Math.cos(K)]), rig.thigh, rig.shin), y = mul(m.u, -1);
      setW(th, qbasis(cross(y, m.pp), y, m.pp));
      lq[sh] = qx(m.flex); fk(sh);
      const planted = qmul(qinv(wq[sh]), qmul(qy(c[o + 5] * x * D2R), qx(c[o + 4] * D2R))), ff = clamp(c[42], 0, 1);
      if (ff <= 0) lq[fo] = planted; else { const f = qx(0.5), d = f[0] * planted[0] + f[3] * planted[3] < 0 ? -1 : 1, q = planted.map((v, i) => v * d * (1 - ff) + f[i] * ff), l = Math.hypot(...q) || 1; lq[fo] = q.map((v) => v / l); }
      fk(fo);
    }
    lq[J.lids] = qx(clamp(c[41], -0.2, 1) * 1.0);
    return api;
  }
  const api = { lq, wp, wq, hip, solve };
  return api;
}
