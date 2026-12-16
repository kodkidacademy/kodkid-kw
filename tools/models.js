// Resep bentuk tubuh + pakaian tiap karakter, dalam bentuk komponen SDF.
import { buildRig, J } from '../shared/rig.js';
import { CHAR } from '../shared/characters.js';
import { add, qx, qy, qz, qmul, clamp, lerp, D2R } from '../shared/m3.js';
import { ell, sph, cone, rbox, skirt, torus, place, folds, noise, uvSphere, field } from './sdf.js';

export const hex = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const mixc = (a, b, t) => a.map((v, i) => lerp(v, b[i], clamp(t, 0, 1)));
const gauss = (p, c, r) => Math.exp(-((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2) / (r * r));
const wrap = (v) => ((v % 1) + 1) % 1;
const SKIN = 0, CLOTH = 1, GLOSS = 2;

export function model(id) {
  const B = CHAR[id].body, R = buildRig(B), s = R.s, f = B.fat, m = B.muscle, fp = Math.max(f, 0), mp = Math.max(m, 0);
  const P = (n) => R.bindP[J[n]], at = (n, x, y, z) => add(P(n), [x, y, z]);
  const H = P('hips'), S = P('spine'), C = P('chest'), N = P('neck'), HD = P('head');
  const out = [], raw = [];
  const both = (fn) => [...fn(1, 'R'), ...fn(-1, 'L')];
  const shoulder = (k, r) => ({ ...sph(P('arm' + k), r + 0.013 * m + 0.013 * f, 0), b: () => [[J['arm' + k], 0.7], [J['clav' + k], 0.3]] });

  // ---------- badan dasar
  const torso = () => [
    ell(add(H, [0, -0.01, 0]), [0.145 + 0.045 * f, 0.115, 0.108 + 0.04 * f], J.hips),
    ...both((x) => [sph(add(H, [x * 0.065, -0.05, -0.05 - 0.015 * fp]), 0.082 + 0.018 * f, J.hips)]),
    ell(add(S, [0, 0.04, 0]), [0.128 + 0.06 * f + 0.006 * m, 0.15, 0.098 + 0.05 * f], J.spine),
    ...(f > 0.1 ? [ell(add(S, [0, -0.015 * f, 0.045 + 0.075 * f]), [0.115 + 0.085 * f, 0.12 + 0.05 * f, 0.07 + 0.125 * f], J.belly)] : []),
    ell(add(C, [0, 0.07 * s, -0.005]), [0.146 + 0.03 * f + 0.018 * m, 0.175 * s, 0.108 + 0.03 * f + 0.018 * m], J.chest),
    ell(add(C, [0, 0.15 * s, -0.005]), [0.158 * (B.shoulder ?? 1), 0.075, 0.082 + 0.015 * f + 0.01 * m], J.chest),
    ...both((x) => [ell(add(C, [x * 0.068, 0.1 * s, 0.062 + 0.03 * fp + 0.02 * mp]), [0.076, 0.056, 0.044 + 0.012 * Math.max(mp, fp) - 0.016 * Math.max(0, 0.3 - mp - fp)], J.chest)]),
    ...both((x, k) => [cone(add(N, [x * 0.02, -0.005, -0.02]), at('arm' + k, -x * 0.03, 0.018, -0.008), 0.05, 0.043 + 0.008 * m, J['clav' + k])]),
    ...both((x, k) => [shoulder(k, 0.058)]),
    ...(m > 0.5 ? both((x) => [ell(add(C, [x * 0.12, 0.03, -0.025]), [0.06, 0.12, 0.06], J.chest)]) : []),
  ];
  const ar = 0.05 + 0.013 * m + 0.015 * f, er = 0.04 + 0.006 * m + 0.01 * f, wr = 0.0285 + 0.003 * m + 0.005 * f;
  const upper = (k) => { const a = P('arm' + k), e = P('fore' + k); return [cone(a, e, ar, er, J['arm' + k]), ell([(a[0] + e[0]) / 2, (a[1] + e[1]) / 2, a[2] + 0.014], [ar * 0.95, ar * 0.95, ar * 0.9 + 0.012 * m], J['arm' + k])]; };
  const fore = (k) => { const a = P('fore' + k), e = P('hand' + k); return [cone(a, e, er, wr, J['fore' + k]), ell([lerp(a[0], e[0], 0.27), lerp(a[1], e[1], 0.27), a[2]], [er * 1.12, er * 1.12, er * 1.1], J['fore' + k])]; };
  const leg = (k) => { const a = P('thigh' + k), e = P('shin' + k), g = P('foot' + k);
    return [cone(a, e, 0.085 + 0.024 * f + 0.008 * m, 0.055 + 0.01 * f, J['thigh' + k]), cone(e, g, 0.052 + 0.009 * f, 0.036 + 0.004 * f, J['shin' + k]),
      ell([e[0], lerp(e[1], g[1], 0.28), -0.018], [0.05 + 0.008 * f, 0.1, 0.05 + 0.006 * m], J['shin' + k])]; };

  // ---------- warna kulit
  const K = LOOK[id], skin = hex(K.skin), dark = mixc(skin, [0.12, 0.03, 0.015], 0.35), red = mixc(skin, [0.55, 0.12, 0.08], 0.4);
  const skinCol = (p) => mixc(skin, dark, 0.15 + 0.2 * noise(p[0] * 9, p[1] * 9, p[2] * 9));

  // ---------- kepala (koordinat lokal sendi kepala, meter, lalu diskalakan hs)
  const hs = s * 1.1 * (K.headS ?? 1), fa = K.faceFat ?? fp, jaw = K.jaw ?? 1;
  const h = (x, y, z) => add(HD, [x * hs, y * hs, z * hs]);
  const hd = (c, r, q, b = J.head) => ell(h(...c), r.map((v) => v * hs), b, q);
  const mir = (fn) => [fn(1), fn(-1)];
  const faceCol = (p) => {
    const q = [(p[0] - HD[0]) / hs, (p[1] - HD[1]) / hs, (p[2] - HD[2]) / hs], ax = Math.abs(q[0]), a = [ax, q[1], q[2]];
    let c = skinCol(p);
    c = mixc(c, red, 0.55 * gauss(a, [0.045, 0.045, 0.08], 0.028) + 0.6 * gauss(q, [0, 0.045, 0.11], 0.018) + 0.5 * gauss(a, [0.08, 0.06, -0.005], 0.02));
    c = mixc(c, dark, 0.8 * gauss(a, [0.032, 0.075, 0.095], 0.02) * (K.tired ?? 0.6));
    if (K.stubble && q[1] < 0.035 && q[2] > 0) c = mixc(c, [0.06, 0.045, 0.04], K.stubble * clamp((0.035 - q[1]) * 40, 0, 1) * clamp(q[2] * 25, 0, 1));
    if (K.scalp && q[1] > 0.12) c = mixc(c, [0.05, 0.04, 0.035], K.scalp * clamp((q[1] - 0.12 - Math.max(q[2], 0) * 0.35) * 40, 0, 1));
    if (K.scar) { const [x0, y0, x1, y1] = K.scar, dx = x1 - x0, dy = y1 - y0, u = clamp(((q[0] - x0) * dx + (q[1] - y0) * dy) / (dx * dx + dy * dy), 0, 1), d = Math.hypot(q[0] - x0 - dx * u, q[1] - y0 - dy * u); if (q[2] > 0.03 && d < 0.0055) c = mixc(c, [0.36, 0.09, 0.08], 0.8 * (1 - d / 0.0055)); }
    const lip = Math.exp(-(((q[1] - 0.018) / 0.0105) ** 2)) * clamp((0.027 - ax) * 160, 0, 1) * (q[2] > 0.07 ? 1 : 0);
    return mixc(c, mixc(skin, [0.42, 0.07, 0.06], 0.45), lip * 0.8);
  };
  out.push({ name: 'head', h: 0.0068 * hs, group: SKIN, k: 0.022 * hs, color: faceCol, sig: 0.012, prims: [
    hd([0, 0.118, 0.0], [0.077, 0.086, 0.1]), hd([0, 0.14, 0.03], [0.066, 0.055, 0.066]),
    hd([0, 0.055, 0.03], [0.061 + 0.008 * fa, 0.08, 0.063]),
    hd([0, 0.002, 0.04], [(0.044 + 0.016 * fa) * jaw, 0.034, 0.046]), hd([0, -0.02, 0.076], [0.019 * jaw, 0.015, 0.014]),
    ...mir((x) => hd([x * 0.046, 0.05, 0.062], [0.02 + 0.008 * fa, 0.019 + 0.008 * fa, 0.02])),
    ...(fa > 0.3 ? mir((x) => hd([x * 0.048, 0.008, 0.045], [0.03 * fa, 0.034 * fa, 0.035 * fa])) : []),
    ...(fa > 0.5 ? [hd([0, -0.04, 0.038], [0.06 * fa, 0.026 * fa, 0.045 * fa])] : []),
    { ...cone(h(-0.036, 0.094, 0.08), h(0.036, 0.094, 0.08), 0.0125 * hs, 0.0125 * hs, J.head), k: 0.016 * hs },
    { ...cone(h(0, 0.083, 0.09), h(0, 0.05, 0.108), 0.0075 * hs, 0.0115 * hs * (K.nose ?? 1), J.head), k: 0.012 * hs },
    ...mir((x) => ({ ...hd([x * 0.0125, 0.044, 0.1], [0.0095, 0.0075, 0.0095].map((v) => v * (K.nose ?? 1))), k: 0.008 * hs })),
    { ...cone(h(-0.016, 0.026, 0.089), h(0.016, 0.026, 0.089), 0.0068 * hs, 0.0068 * hs, J.head), k: 0.009 * hs },
    { ...cone(h(-0.013, 0.0085, 0.087), h(0.013, 0.0085, 0.087), 0.0075 * hs, 0.0075 * hs, J.head), k: 0.009 * hs },
    ...mir((x) => ({ ...hd([x * 0.081, 0.06, -0.006], [0.0085, 0.031 * (K.ear ?? 1), 0.02 * (K.ear ?? 1)], qmul(qy(-x * 0.45), qz(-x * 0.15))), k: 0.008 * hs })),
    cone(h(0, 0.03, -0.015), add(N, [0, 0, 0]), 0.056 * hs + 0.008 * fp + 0.006 * m, 0.058 * s + 0.012 * fp + 0.01 * mp, J.neck),
    cone(add(N, [0, 0, 0]), add(N, [0, -0.07, 0]), 0.058 * s + 0.012 * fp, 0.07, J.chest),
    ...both((x) => [cone(h(x * 0.06, 0.02, -0.02), add(N, [x * 0.015, -0.035, 0.045]), 0.012, 0.014, J.neck)]),
  ], subs: [
    ...mir((x) => ({ ...hd([x * 0.0315, 0.0745, 0.1], [0.019, 0.0135, 0.015]), k: 0.014 * hs })),
    ...mir((x) => ({ ...hd([x * 0.0315, 0.073, 0.082], [0.0135, 0.0095, 0.03]), k: 0.003 })),
    ...mir((x) => ({ ...hd([x * 0.0885, 0.061, 0.0], [0.005, 0.02, 0.011]), k: 0.004 })),
    ...mir((x) => ({ ...hd([x * 0.007, 0.0375, 0.103], [0.0038, 0.004, 0.005]), k: 0.003 })),
  ] });
  // mata, kelopak, mulut
  const iris = hex(K.iris ?? '#3a2213');
  for (const x of [1, -1]) {
    const c = h(x * 0.0315, 0.073, 0.0765), r = 0.0158 * hs, gz = K.crossEye ? -x * 0.22 : 0;
    const e = uvSphere(c, r, 18, 20, (d) => d[2] > -0.2, J.head);
    raw.push({ ...e, group: GLOSS, col: e.dirs.map((d) => {
      const a = Math.acos(clamp(d[0] * Math.sin(gz) + d[2] * Math.cos(gz), -1, 1));
      return a < 0.17 ? [0.004, 0.003, 0.003] : a < 0.4 ? iris : a < 0.46 ? iris.map((v) => v * 0.3) : mixc([0.6, 0.57, 0.53], [0.6, 0.25, 0.2], (a - 0.8) * 1.2 + (K.crossEye ? 0.15 : 0));
    }) });
    const th = K.lid ?? 0.24, l = uvSphere(c, r * 1.1, 22, 24, (d) => Math.atan2(d[1], d[2]) > th - 0.12 && d[2] > -0.75 && d[1] > -0.1, J.lids);
    raw.push({ ...l, group: SKIN, col: l.dirs.map((d) => mixc(skin, dark, 0.5 + 0.5 * (Math.atan2(d[1], d[2]) < th + 0.12))) });
  }
  out.push({ name: 'mulut', h: 0.004, group: GLOSS, k: 0.002, sig: 0.01,
    color: (p) => { const y = (p[1] - HD[1]) / hs; return y > 0.026 && p[2] > HD[2] + 0.08 * hs ? [0.75, 0.7, 0.6] : y < 0.009 ? [0.35, 0.06, 0.06] : [0.035, 0.005, 0.006]; },
    prims: [hd([0, 0.0175, 0.087], [0.0235, 0.0185, 0.0135], null, J.mouth)] });

  // rambut, alis, kumis
  const hc = hex(K.hairC ?? '#15100d'), strand = (amp) => (p) => amp * noise(p[0] * 130, p[1] * 22, p[2] * 130);
  const hairCol = (p) => mixc(hc, [0.25, 0.22, 0.2], 0.12 + 0.12 * noise(p[0] * 160, p[1] * 14, p[2] * 160));
  const ba = K.browA ?? 0.004, bt = K.browT ?? 1;
  out.push({ name: 'alis', h: 0.0042, group: CLOTH, k: 0.004, color: hairCol, prims: mir((x) => [
    cone(h(x * 0.015, 0.091 - ba, 0.0945), h(x * 0.034, 0.096, 0.091), 0.0042 * bt, 0.0045 * bt, J.head),
    cone(h(x * 0.034, 0.096, 0.091), h(x * 0.05, 0.09 + ba * 0.6, 0.077), 0.0045 * bt, 0.002, J.head)]).flat() });
  if (K.kumis) out.push({ name: 'kumis', h: 0.005, group: CLOTH, k: 0.008, color: hairCol, disp: strand(0.0022), prims: mir((x) => [
    cone(h(x * 0.004, 0.0345, 0.098), h(x * 0.024, 0.031, 0.089), 0.0065 * K.kumis, 0.006 * K.kumis, J.head),
    cone(h(x * 0.024, 0.031, 0.089), h(x * 0.036, 0.017, 0.077), 0.0055 * K.kumis, 0.002, J.head)]).flat() });
  if (K.janggut) out.push({ name: 'janggut', h: 0.006, group: CLOTH, k: 0.014, color: hairCol, disp: strand(0.003), prims: [cone(h(0, -0.022, 0.085), h(0, -0.06 * K.janggut, 0.088), 0.017, 0.005, J.head)] });
  if (K.hair) {
    const face = { ...hd([0, 0.06, 0.1], [0.07, 0.092 * (K.fringe ?? 1), 0.07]), k: 0.012 };
    const pr = [hd([0, 0.126, -0.006], [0.0835, 0.087, 0.1055]), ...mir((x) => hd([x * 0.07, 0.085, -0.01], [0.015, 0.045, 0.035]))];
    const sb = [face, ...mir((x) => ({ ...hd([x * 0.09, 0.05, -0.002], [0.03, 0.04, 0.026]), k: 0.005 })), { ...hd([0, -0.03, -0.05], [0.12, 0.07, 0.09]), k: 0.01 }];
    if (K.hair === 'gondrong') {
      sb.length = 1;
      for (let i = 0; i < 15; i++) {
        const a = (-1.25 + (2.5 * i) / 14) * 1.35 + Math.PI, r0 = 0.082, x = Math.sin(a), z = Math.cos(a), L = 0.14 + 0.03 * Math.sin(i * 7.3);
        pr.push(cone(h(x * r0 * 0.96, 0.1, z * r0 - 0.005), h(x * (r0 + 0.016), 0.0, z * (r0 + 0.012)), 0.021 * hs, 0.02 * hs, 0),
          cone(h(x * (r0 + 0.016), 0.0, z * (r0 + 0.012)), h(x * (r0 + 0.02 + 0.01 * Math.sin(i * 3.1)), -L + 0.03, z * (r0 + 0.006)), 0.02 * hs, 0.005 * hs, 0));
      }
      pr.forEach((q) => { q.b = (p) => { const t = clamp((HD[1] + 0.09 * hs - p[1]) / (0.14 * hs), 0, 1); return [[J.head, 1 - t], [J.hair, t]]; }; });
      for (const x of [1, -1]) pr.push(cone(h(x * 0.012, 0.2, 0.055), h(x * 0.056, 0.155, 0.088), 0.022 * hs, 0.02 * hs, J.head), cone(h(x * 0.056, 0.155, 0.088), h(x * 0.08, 0.06, 0.066), 0.02 * hs, 0.016 * hs, J.head), cone(h(x * 0.08, 0.06, 0.066), h(x * 0.086, -0.085, 0.052), 0.016 * hs, 0.005 * hs, J.hair));
      face.d = ell(h(0, 0.055, 0.1), [0.058 * hs, 0.085 * hs, 0.075 * hs], 0).d;
    } else if (K.hair === 'gila') {
      for (let i = 0; i < 34; i++) {
        const a = i * 2.399, u = 1 - (i / 34) * 1.05, r = Math.sqrt(Math.max(0, 1 - u * u)), dx = r * Math.cos(a), dz = r * Math.sin(a); if (dz > 0.45 && u < 0.5) continue;
        const L = 1.4 + 0.5 * noise(i * 3.3, 1, 2);
        pr.push(cone(h(dx * 0.07, 0.125 + u * 0.07, -0.006 + dz * 0.09), h(dx * 0.1 * L, 0.125 + u * 0.085 * L, -0.006 + dz * 0.105 * L), 0.022 * hs, 0.003 * hs, J.head));
      }
    } else if (K.hair === 'kribo') { // kribo mengembang: kubah besar ditutup gumpalan ikal kecil, dahi tetap terbuka
      pr.push(hd([0, 0.145, -0.02], [0.112, 0.095, 0.125]));
      for (let i = 0; i < 46; i++) { const u = 1 - (i / 46) * 1.25, r = Math.sqrt(Math.max(0, 1 - u * u)), a = i * 2.399, dx = r * Math.sin(a), dz = r * Math.cos(a); if (dz > 0.55 && u < 0.35) continue; pr.push(hd([dx * 0.112, 0.145 + u * 0.095, -0.02 + dz * 0.125], [0.026, 0.026, 0.026])); }
    } else if (K.hair === 'jambul') { if (K.hairT) pr.push(hd([0, 0.135, -0.004], [0.088, 0.09, 0.11])); pr.push(cone(h(-0.03, 0.195, 0.06), h(0.03, 0.212, 0.085), 0.024 * hs, 0.016 * hs, J.head)); }
    out.push({ name: 'rambut', h: 0.0075 * (K.hairT ?? 1), group: CLOTH, k: 0.014, color: hairCol, disp: strand(0.0035), prims: pr, subs: sb });
  }

  // ---------- tangan
  for (const [x, k] of [[1, 'R'], [-1, 'L']]) {
    const hp = P('hand' + k), q = R.bindW[J['hand' + k]], g = s * (1.02 + 0.08 * f + 0.06 * m), L = (px, py, pz) => [px * x * g, py * g, pz * g];
    const pl = (pr, b) => place(pr, hp, q, b), hb = J['hand' + k], fb = J['fing' + k];
    const pr = [pl(ell(L(0.001, -0.048, -0.002), [0.0165 * g, 0.047 * g, 0.041 * g], 0), hb), pl(cone(L(0, 0.02, 0), L(0, -0.02, 0), wr * 0.96, wr * 0.95, 0), hb)];
    [[0.029, 0.068], [0.01, 0.077], [-0.01, 0.072], [-0.028, 0.056]].forEach(([z, l]) => pr.push(
      { ...pl(cone(L(0.001, -0.08, z), L(-0.007, -0.08 - l * 0.55, z * 1.05), 0.0098 * g, 0.009 * g, 0), fb), k: 0.007 },
      { ...pl(cone(L(-0.007, -0.08 - l * 0.55, z * 1.05), L(-0.022, -0.08 - l, z * 1.02), 0.009 * g, 0.0072 * g, 0), fb), k: 0.007 }));
    pr.push({ ...pl(cone(L(-0.002, -0.022, 0.03), L(-0.012, -0.058, 0.054), 0.0145 * g, 0.0115 * g, 0), hb), k: 0.014 }, { ...pl(cone(L(-0.012, -0.058, 0.054), L(-0.018, -0.088, 0.055), 0.011 * g, 0.008 * g, 0), hb), k: 0.006 });
    out.push({ name: 'tangan' + k, h: 0.0066, group: K.glove ? CLOTH : SKIN, k: 0.012, color: K.glove ? hex(K.glove) : (p) => mixc(skinCol(p), red, 0.22), prims: pr, sig: 0.01, inf: K.glove ? 0.002 : 0 });
  }

  // ---------- lengan & kaki
  const slv = K.sleeve ?? 0.6, loose = K.loose ?? 0; // 0..1 lengan atas, 1..2 sampai pergelangan
  const along = (k, t) => { const a = P('arm' + k), e = P('fore' + k), w = P('hand' + k); return [0, 1, 2].map((i) => (t <= 1 ? lerp(a[i], e[i], t) : lerp(e[i], w[i], t - 1))); };
  for (const [x, k] of [[1, 'R'], [-1, 'L']]) {
    if (slv < 1.9) out.push({ name: 'lengan' + k, h: 0.0115, group: SKIN, k: 0.025, color: skinCol, prims: [...upper(k), ...fore(k), ...(K.singlet ? [shoulder(k, 0.058), cone(add(N, [x * 0.02, -0.005, -0.02]), at('arm' + k, -x * 0.03, 0.018, -0.008), 0.05, 0.045, J['clav' + k])] : [])] });
    if (!K.singlet) {
      const cut = along(k, slv), dir = [Math.sin(52 * D2R) * x, -Math.cos(52 * D2R)], dd = cut[0] * dir[0] + cut[1] * dir[1];
      out.push({ name: 'lenganbaju' + k, h: 0.0125, group: CLOTH, k: 0.03, color: hex(K.sleeveC ?? K.shirt), inf: 0.011 + loose, disp: folds(0.0045),
        prims: [...upper(k), ...(slv > 1 ? fore(k) : []), shoulder(k, 0.056)], clip: (p) => p[0] * dir[0] + p[1] * dir[1] - dd });
      if (K.cuff) out.push({ name: 'manset' + k, h: 0.008, group: CLOTH, k: 0.03, color: hex(K.cuff), inf: 0.015 + loose, prims: slv > 1 ? fore(k) : upper(k), clip: (p) => Math.abs(p[0] * dir[0] + p[1] * dir[1] - dd + 0.004) - 0.011 });
    }
    const ft = P('foot' + k), fb = J['foot' + k], floor = ft[1] - R.ankle, shoe = (g) => [
      cone(add(ft, [x * 0.002, -0.036 * s, -0.03]), add(ft, [x * 0.012, -0.046 * s, 0.115 * s]), 0.036 * g, 0.036 * g, fb),
      cone(add(ft, [x * 0.002, -0.036 * s, 0.03]), add(ft, [-x * 0.008, -0.05 * s, 0.135 * s]), 0.034 * g, 0.028 * g, fb),
      cone(add(ft, [0, 0.015, 0]), add(ft, [0, -0.02, 0.02]), 0.04 * g, 0.042 * g, fb)];
    if (K.sandal) {
      out.push({ name: 'kaki' + k, h: 0.0095, group: SKIN, k: 0.02, color: (p) => mixc(skinCol(p), red, 0.15), prims: [...shoe(0.92), ...[0, 1, 2, 3, 4].map((i) => ({ ...sph(add(ft, [x * (-0.026 + i * 0.016), -0.052 * s, (0.168 - i * i * 0.0028) * s]), 0.0125 - i * 0.0012, fb), k: 0.006 }))], clip: (p) => floor + 0.016 - p[1] });
      out.push({ name: 'sandal' + k, h: 0.009, group: CLOTH, k: 0.01, color: hex(K.sandal), prims: shoe(1.06), clip: (p) => Math.max(p[1] - floor - 0.018, floor - p[1]) });
      out.push({ name: 'tali' + k, h: 0.0065, group: GLOSS, k: 0.02, inf: 0.005, color: hex(K.strap ?? '#1c4fa0'), prims: shoe(0.92), clip: (p) => Math.max(Math.abs(p[2] - ft[2] - 0.095 * s + Math.abs(p[0] - ft[0] + x * 0.01) * 1.4) - 0.0085, floor + 0.016 - p[1]) });
    } else {
      const boot = K.boot ? [cone(add(ft, [0, 0.13, -0.004]), add(ft, [0, -0.02, 0]), 0.053, 0.046, J['shin' + k])] : [];
      out.push({ name: 'sepatu' + k, h: 0.0105, group: GLOSS, k: 0.022, color: (p) => hex(p[1] < floor + 0.014 ? K.sole ?? '#151210' : K.shoe ?? '#17130f'), prims: [...shoe(1.07), ...boot], clip: (p) => Math.max(floor - p[1], p[1] - ft[1] - (K.boot ? 0.12 : 0.045)) });
    }
  }
  const legs = [...leg('R'), ...leg('L'), ...torso().slice(0, 3)], hem = (K.hem ?? 0.06) * s;
  out.push({ name: 'celana', h: 0.0155, group: CLOTH, k: 0.035, color: K.pantsFn ?? hex(K.pants), inf: 0.013 + (K.pantsLoose ?? 0), disp: folds(0.0055), prims: legs, clip: (p) => Math.max(hem - p[1], p[1] - H[1] - 0.075) });
  if (hem > 0.2) for (const k of ['R', 'L']) out.push({ name: 'betis' + k, h: 0.0125, group: SKIN, k: 0.03, color: skinCol, prims: leg(k) });

  // ---------- baju
  const hemY = H[1] + (K.shirtHem ?? 0) * s, trunk = torso();
  const neckCut = [{ ...ell(add(N, [0, 0.02, 0.035]), [0.076 + 0.012 * fp, 0.085, 0.08 + 0.012 * fp], 0), k: 0.006 }];
  const shirt = { name: 'baju', h: 0.0145, group: CLOTH, k: 0.04, color: K.shirtFn ?? hex(K.shirt), inf: 0.01 + loose, disp: folds(0.005), prims: trunk, subs: neckCut, clip: (p) => hemY - p[1] };
  if (K.singlet) {
    out.push({ name: 'dada', h: 0.0145, group: SKIN, k: 0.04, color: skinCol, prims: trunk, clip: (p) => C[1] - 0.12 - p[1] });
    shirt.subs = [{ ...ell(add(N, [0, 0.0, 0.05]), [0.085, 0.14, 0.2], 0), k: 0.006 }, ...both((x, k) => [{ ...ell(at('arm' + k, x * 0.035, -0.03, 0), [0.088, 0.14, 0.3], 0), k: 0.006 }])];
  }
  out.push(shirt);
  // tempelan yang mengikuti permukaan baju
  const onShirt = (name, inf, mask, color, o = {}) => out.push({ name, h: o.h ?? 0.008, group: o.group ?? CLOTH, k: 0.04, color: typeof color === 'string' ? hex(color) : color,
    inf: (o.base ?? 0.01 + loose) + inf, disp: o.flat ? undefined : folds(0.005), prims: o.prims ?? trunk, subs: o.subs, clip: mask });
  if (K.collar) out.push({ name: 'kerah', h: 0.0075, group: CLOTH, k: 0.01, color: hex(K.collar), prims: [torus(add(N, [0, -0.028, 0.012]), 0.074 + 0.012 * fp, 0.013, J.chest, qx(0.42)), torus(add(N, [0, -0.012, 0.005]), 0.07 + 0.012 * fp, 0.01, J.chest, qx(0.38))], clip: (p) => (K.openCollar && p[2] > N[2] ? 0.022 - Math.abs(p[0]) : -1) });
  if (K.belt) onShirt('sabuk', 0.011, (p) => Math.abs(p[1] - H[1] - 0.045) - 0.019, (p) => hex(Math.abs(p[0]) < 0.03 && p[2] > 0 ? '#c9a43c' : K.belt), { group: GLOSS, flat: true, base: 0.014 });
  if (K.buttons) for (let i = 0; i < 5; i++) { const y = C[1] + 0.12 - i * 0.075; onShirt('kancing' + i, 0.004, (p) => Math.max(Math.hypot(p[0], p[1] - y) - 0.0085, -p[2]), K.buttons, { h: 0.005, flat: true, base: 0.012 + loose }); }
  if (K.tie) onShirt('dasi', 0.009, (p) => { const t = (N[1] - 0.05 - p[1]) / 0.36, w = t < 0.09 ? 0.02 : 0.011 + 0.024 * t - Math.max(0, t - 0.88) * 0.28; return Math.max(Math.abs(p[0] - (K.tieX ?? 0) * t) - w, -p[2], -t * 0.36, (t - 1) * 0.36); },
    (p) => hex(wrap((p[0] + p[1]) * 12) < 0.3 ? K.tie2 : K.tie), { flat: true, base: 0.013 + loose, h: 0.007 });

  // jas / jubah terbuka; bagian bawah ikut paha
  const thC = (p) => { const t = clamp((H[1] - p[1]) / 0.35, 0, 1), r = clamp(0.5 + p[0] * 7, 0, 1); return [[J.hips, 1 - t], [J.thighR, t * 0.6 * r], [J.thighL, t * 0.6 * (1 - r)], [J.cloth, t * 0.4]]; };
  if (K.coat) {
    const o = K.coat, yb = H[1] - o.len * s, rx = 0.17 + 0.05 * f, rz = 0.135 + 0.055 * f, op = (y) => o.open * (1 - clamp((N[1] - 0.02 - y) / 0.3, 0, 1) * o.close);
    out.push({ name: 'jas', h: 0.0145, group: CLOTH, k: 0.05, color: hex(o.c), inf: 0.022 + loose, disp: folds(0.006),
      prims: [...trunk, skirt([0, 0, 0.005 + 0.02 * fp], H[1] + 0.06, yb, [rx, rz], [rx + 0.1 * o.len, rz + 0.09 * o.len], thC)],
      subs: [...neckCut, { d: (p) => Math.max(Math.abs(p[0]) - op(p[1]) - Math.max(0, H[1] + 0.12 - p[1]) * 0.24, -p[2]), k: 0.006 }], clip: (p) => yb - p[1] });
    for (const x of [1, -1]) onShirt('kerahjas' + x, 0.02, (p) => { const t = (N[1] - p[1]) / 0.27, a = x * p[0] - op(p[1]); return Math.max(-p[2] + 0.02, -t * 0.27, (t - 1) * 0.27, -a + 0.001, a - 0.052 * (1 - Math.abs(t - 0.35) * 0.9)); }, o.lapel ?? o.c, { base: 0.02 + loose, flat: true });
    for (const c of out) if (c.name.startsWith('lenganbaju')) { c.color = hex(o.c); c.inf = 0.017 + loose; }
  }
  if (K.apron) {
    const yt = C[1] + 0.15, yb = H[1] - 0.34 * s, ac = hex(K.apron), ad = ac.map((v) => v * 0.5);
    onShirt('celemek', 0.014, (p) => Math.max(Math.abs(p[0]) - (p[1] > C[1] ? lerp(0.15, 0.1, (p[1] - C[1]) / 0.15) : 0.165 + 0.03 * fp), 0.015 - p[2], p[1] - yt, H[1] - 0.02 - p[1]), (p) => (p[1] > yt - 0.018 ? ad : ac), { base: 0.012 + loose, h: 0.0125 });
    const ax = 0.175 + 0.06 * fp, az = 0.15 + 0.07 * fp;
    out.push({ name: 'celemekbawah', h: 0.0115, group: CLOTH, k: 0.02, color: (p) => (p[1] < yb + 0.02 ? ad : ac), disp: folds(0.004), sig: 0.05,
      prims: [skirt([0, 0, 0.005], H[1] + 0.03, yb, [ax, az], [ax + 0.015, az + 0.015], thC)], clip: (p) => Math.max(0.05 - p[2], Math.abs(p[0]) - 0.16 - 0.03 * fp, (1 - Math.hypot(p[0] / ax, p[2] / az)) * az - 0.018) });
    out.push({ name: 'taliapron', h: 0.0085, group: CLOTH, k: 0.04, color: ad, inf: 0.018 + loose, prims: trunk, clip: (p) => Math.max(Math.abs(Math.abs(p[0]) - 0.085 + Math.max(0, p[1] - C[1] - 0.1) * 0.12) - 0.012, (p[2] > 0 ? yt - 0.02 : N[1] - 0.2) - p[1]), subs: [{ ...ell(add(N, [0, 0.02, 0.035]), [0.07, 0.085, 0.08], 0) }] });
  }
  if (K.handuk) out.push({ name: 'handuk', h: 0.0105, group: CLOTH, k: 0.03, color: (p) => hex(Math.abs(wrap(p[1] * 22) - 0.5) < 0.1 ? K.handuk2 : K.handuk), disp: folds(0.004), prims: [
    torus(add(N, [0, -0.022, 0.004]), 0.09 + 0.014 * fp, 0.024, J.chest, qx(0.42), 0.95),
    ] });
  if (K.handuk) onShirt('handukdepan', 0.034, (p) => { const t = (N[1] - 0.03 - p[1]) / 0.2; return Math.max(Math.abs(Math.abs(p[0]) - 0.088) - 0.033, -p[2] + 0.02, -t * 0.2, (t - 1) * 0.2); }, (p) => hex(Math.abs(wrap(p[1] * 22) - 0.5) < 0.1 || wrap(p[1] * 22) < 0.06 ? K.handuk2 : K.handuk), { base: 0.012 + loose, h: 0.009 });
  if (K.lanyard) onShirt('lanyard', 0.009, (p) => { const t = (N[1] - 0.04 - p[1]) / 0.24; return Math.max(Math.abs(Math.abs(p[0]) - 0.062 * (1 - t)) - 0.0075, -p[2], -t, t - 1); }, K.lanyard, { flat: true, base: 0.014 + loose, h: 0.0065 });
  const handAt = (k) => { const x = k === 'R' ? 1 : -1, g = s * (1.02 + 0.08 * f + 0.06 * m); return { hp: P('hand' + k), q: R.bindW[J['hand' + k]], b: J['hand' + k], L: (px, py, pz) => [px * x * g, py * g, pz * g] }; };
  const mask = (o) => { // topeng: bentuk kepala yang digelembungkan sedikit, warna dihitung di koordinat kepala
    const lq = (p) => [(p[0] - HD[0]) / hs, (p[1] - HD[1]) / hs, (p[2] - HD[2]) / hs], head = out.find((c) => c.name === 'head');
    out.push({ name: 'topeng', h: 0.0062 * hs, group: o.group ?? CLOTH, k: 0.026 * hs, inf: o.inf ?? 0.0065, sig: 0.012, color: (p) => o.col(lq(p), p), prims: [...head.prims, ...(o.add ?? [])], clip: o.clip && ((p) => o.clip(lq(p)) * hs) });
  };
  if (K.extra) K.extra({ out, h, hd, hs, HD, N, C, S, H, P, at, onShirt, mir, both, trunk, skinCol, handAt, mask });

  // ---------- tempelan teks: kisi kecil yang diproyeksikan ke permukaan baju
  const hosts = out.filter((c) => ['baju', 'jas', 'celemek', 'celemekbawah'].includes(c.name)).map((c) => ({ d: field(c), src: c }));
  const surf = (p) => Math.min(...hosts.map((q) => q.d(p)));
  const dec = K.decals.map(([cx, cy, w, hh, back], row) => {
    const pos = [], nor = [], uv = [], idx = [], host = [], nx = 12, ny = 5, sg = back ? -1 : 1, e = 0.004;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = cx * sg + (i / nx - 0.5) * w, y = C[1] + cy * s + (0.5 - j / ny) * hh; let z = 0.55 * sg;
      for (let q = 0; q < 90; q++) { const d = surf([x, y, z]) - 0.0045; if (d < 0.0004 || Math.abs(z) < 0.02) break; z -= sg * d * 0.75; }
      pos.push([x, y, z]);
      const g = [surf([x + e, y, z]) - surf([x - e, y, z]), surf([x, y + e, z]) - surf([x, y - e, z]), surf([x, y, z + e]) - surf([x, y, z - e])], l = Math.hypot(...g) || 1;
      nor.push(g.map((v) => v / l)); uv.push([back ? i / nx : 1 - i / nx, (row + j / ny) / K.decals.length]);
      host.push(hosts.reduce((a, q) => (q.d([x, y, z]) < a.d([x, y, z]) ? q : a)).src);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1; idx.push(a, b, c, b, c + 1, c); }
    return { pos, nor, uv, idx, host };
  });
  return { comps: out, raw, dec };
}

// ---------- penampilan per karakter. decals: [x, y relatif dada, lebar, tinggi, di punggung]
const CAMO = ['#1f2416', '#7b7a4c', '#4a3a24', '#4b5a2f'].map(hex);
const camo = (p) => { const n = noise(p[0] * 11 + 3, p[1] * 9, p[2] * 11) + 0.4 * noise(p[0] * 25, p[1] * 21, p[2] * 25), k = noise(p[0] * 9 - 8, p[1] * 12 + 5, p[2] * 9); return CAMO[k > 0.28 ? 0 : n > 0.18 ? 1 : n < -0.3 ? 2 : 3]; };
const G = { hijau: hex('#17a33e'), hitam: hex('#101312'), putih: hex('#e8ece6') };

// ---------- karakter secret (parodi pahlawan super versi KW)
const lv = (h) => { const s = h / 1.75; return { s, hip: 0.955 * s, chest: 1.225 * s, neck: 1.47 * s }; };
const band = (v, w) => Math.abs(wrap(v) - 0.5) > 0.5 - w; // garis tipis berulang
const ell2 = (x, y, rx, ry) => (x / rx) ** 2 + (y / ry) ** 2; // < 1 berarti di dalam elips
const eyes = (q, cy, rx, ry, tilt) => { const x = Math.abs(q[0]) - 0.034, y = q[1] - cy - x * tilt; return q[2] > 0.03 ? ell2(x, y, rx, ry) : 9; };
const C2 = { merah: hex('#c8282a'), biru: hex('#1f47a8'), hitam: hex('#0d0d10'), putih: hex('#f2f2ee'), emas: hex('#d9a83a'), merahB: hex('#a3161c'), sian: hex('#c4f7ff'), abu: hex('#4a4e57'), kuning: hex('#e8b923'), biruX: hex('#1f3f8f'), ijo: hex('#4d9a31') };
const strip = (out, re) => { for (let i = out.length - 1; i >= 0; i--) if (re.test(out[i].name)) out.splice(i, 1); };
const SECRET_LOOK = {
  laba: (() => { const L = lv(1.76), cy = L.chest + 0.06;
    const web = (x, y, back) => { const a = Math.atan2(y, x), r = Math.hypot(x, y) + back; return band(a / (Math.PI * 2) * 16, 0.035) || band(r * 17, 0.05); };
    const spider = (x, y) => ell2(x, y - 0.01, 0.017, 0.038) < 1 || (Math.hypot(x, y) < 0.075 && Math.abs(Math.abs(x) * 1.1 - Math.abs(y) - 0.005) < 0.006);
    return { skin: '#c8282a', shirt: '#c8282a', pants: '#1f47a8', shoe: '#c8282a', sole: '#7a1416', boot: true, hem: 0.03, sleeve: 1.93, sleeveC: '#c8282a', glove: '#c8282a', shirtHem: -0.12, iris: '#222222', decals: [[0, -0.2, 0.08, 0.04, true]],
      shirtFn: (p) => { if (p[2] > 0 && spider(p[0], p[1] - cy)) return C2.hitam; if (Math.abs(p[0]) > 0.115 + (p[1] - L.chest) * 0.15 && p[1] < L.chest + 0.06) return C2.biru; return web(p[0], p[1] - cy, Math.max(0, -p[2]) * 1.5) ? C2.hitam : C2.merah; },
      extra: ({ out, mask }) => {
        for (const c of out) if (c.name.startsWith('lenganbaju')) c.color = (p) => (band(p[1] * 24, 0.06) || band(Math.atan2(p[2], Math.abs(p[0]) - 0.3) * 1.3, 0.04) ? C2.hitam : C2.merah);
        mask({ col: (q) => { const e = eyes(q, 0.082, 0.027, 0.02, 0.45); if (e < 1) return C2.putih; if (e < 1.55) return C2.hitam; return web(q[0], q[1] - 0.06, Math.max(0, 0.06 - q[2]) * 0.8) ? C2.hitam : C2.merah; } });
      } }; })(),
  kalong: (() => { const L = lv(1.86);
    return { skin: '#c49a6c', shirt: '#4a4e57', pants: '#4a4e57', shoe: '#141416', boot: true, hem: 0.03, sleeve: 1.93, sleeveC: '#4a4e57', glove: '#141416', belt: '#c9a227', jaw: 1.18, stubble: 0.15, browT: 1.3, decals: [[0, 0.08, 0.15, 0.065]],
      coat: { c: '#141418', len: 0.78, open: 0.32, close: 0 },
      extra: ({ out, h, hs, mask }) => {
        for (const c of out) if (c.name.startsWith('lenganbaju')) { c.color = (p) => (p[1] < L.chest - 0.35 && Math.abs(p[0]) > 0.45 ? C2.hitam : C2.abu); c.inf = 0.011; }
        strip(out, /^kerahjas/);
        mask({ add: [-1, 1].map((x) => cone(h(x * 0.052, 0.16, -0.012), h(x * 0.064, 0.27, -0.02), 0.02 * hs, 0.002 * hs, J.head)),
          col: (q) => (eyes(q, 0.077, 0.022, 0.009, 0.25) < 1 ? C2.putih : C2.hitam), clip: (q) => Math.min(q[2] - 0.025, 0.048 - q[1]) });
      } }; })(),
  ijo: { skin: '#5aa83a', shirt: '#5aa83a', pants: '#5b2a86', hem: 0.36, pantsLoose: 0.016, sandal: '#4d9a31', strap: '#3f8a28', hair: 'pendek', hairC: '#16120f', browT: 1.8, browA: 0.01, jaw: 1.28, nose: 1.18, iris: '#2f6b1c', lid: 0.45, tired: 1, faceFat: 0.2, decals: [[0, 0.04, 0.22, 0.06, true]],
    extra: ({ out, skinCol }) => { strip(out, /^lenganbaju|^manset/); Object.assign(out.find((c) => c.name === 'baju'), { group: SKIN, color: skinCol, disp: undefined, inf: 0.002 }); } },
  besi: (() => { const L = lv(1.84);
    return { skin: '#c49a6c', shirt: '#a3161c', pants: '#a3161c', shoe: '#a3161c', sole: '#2a2a2a', boot: true, hem: 0.03, sleeve: 1.93, sleeveC: '#a3161c', glove: '#a3161c', shirtHem: -0.12, decals: [[0, -0.24, 0.07, 0.035, true]],
      shirtFn: (p) => (p[2] > 0 && Math.abs(p[0]) < 0.1 && p[1] > L.hip + 0.04 && p[1] < L.chest - 0.02 ? C2.emas : Math.abs(p[0]) > 0.15 && p[1] > L.chest + 0.08 ? C2.emas : C2.merahB),
      pantsFn: (p) => (p[2] > 0.02 && p[1] > L.hip - 0.45 && p[1] < L.hip - 0.12 ? C2.emas : C2.merahB),
      extra: ({ out, mask, onShirt, C }) => {
        for (const c of out) if (c.name.startsWith('lenganbaju')) c.color = (p) => (p[1] < L.chest - 0.3 ? C2.emas : C2.merahB);
        onShirt('reaktor', 0.01, (p) => Math.max(Math.hypot(p[0], p[1] - C[1] - 0.075) - 0.04, -p[2]), (p) => (Math.hypot(p[0], p[1] - C[1] - 0.075) < 0.028 ? C2.sian : hex('#5a5e66')), { group: GLOSS, flat: true, h: 0.005, base: 0.013 });
        mask({ group: GLOSS, inf: 0.008, col: (q) => { const fr = q[2] > 0.03; if (fr && Math.abs(q[1] - 0.077) < 0.008 && Math.abs(Math.abs(q[0]) - 0.033) < 0.019) return C2.sian; if (fr && Math.abs(q[1] - 0.018) < 0.0035 && Math.abs(q[0]) < 0.022) return C2.hitam; return fr && q[1] < 0.15 && q[1] > -0.045 && Math.abs(q[0]) < 0.062 + Math.max(0, q[1] - 0.09) * 0.2 ? C2.emas : C2.merahB; } });
      } }; })(),
  cakar: (() => { const L = lv(1.66);
    return { skin: '#c49a6c', shirt: '#e8b923', pants: '#1f3f8f', shoe: '#e8b923', sole: '#1a1a1a', boot: true, hem: 0.03, sleeve: 1.93, sleeveC: '#e8b923', glove: '#1f3f8f', belt: '#c21c16', shirtHem: -0.12, jaw: 1.12, stubble: 0.55, browA: 0.008, browT: 1.4, kumis: 0.5, decals: [[0, 0.07, 0.06, 0.06]],
      shirtFn: (p) => { const side = Math.abs(p[0]) > 0.1 + Math.max(0, L.chest - p[1]) * 0.12; if (p[1] > L.chest + 0.1 && Math.abs(p[0]) > 0.07) return C2.biruX; if (side) return band(p[1] * 9 + Math.abs(p[0]) * 4, 0.12) ? C2.hitam : C2.biruX; return C2.kuning; },
      extra: ({ out, h, hs, mask, handAt }) => {
        for (const c of out) if (c.name.startsWith('lenganbaju')) c.color = (p) => (p[1] > L.chest + 0.02 ? C2.biruX : C2.kuning);
        mask({ add: [-1, 1].map((x) => cone(h(x * 0.07, 0.14, 0.01), h(x * 0.115, 0.25, -0.035), 0.022 * hs, 0.002 * hs, J.head)),
          col: (q) => { const e = eyes(q, 0.077, 0.02, 0.009, 0.3); if (e < 1) return C2.putih; const x = Math.abs(q[0]); return (q[2] > 0.0 && x < 0.085 && Math.abs(q[1] - 0.085 - (x - 0.02) * 0.9) < 0.028) || x > 0.085 ? C2.hitam : C2.kuning; },
          clip: (q) => Math.min(q[2] - 0.025, 0.048 - q[1]) });
        for (const k of ['R', 'L']) { const { hp, q, b, L: Lh } = handAt(k); out.push({ name: 'cakar' + k, h: 0.0035, group: GLOSS, k: 0.002, color: hex('#dfe4ea'), prims: [0.024, 0.004, -0.016].map((z) => place(cone(Lh(0.0, -0.075, z), Lh(-0.006, -0.34, z * 1.15), 0.0058, 0.0012, 0), hp, q, b)) }); }
      } }; })(),
};
// ---------- karakter rakyat: preman, tukang parkir, anak kost, petani, anak sultan
const chain = (onShirt, N, col) => onShirt('kalung', 0.012, (p) => { const t = (N[1] - 0.05 - p[1]) / 0.13; return Math.max(Math.abs(Math.abs(p[0]) - 0.05 * (1 - t)) - 0.0045, -p[2], -t, t - 1); }, col, { group: GLOSS, flat: true, h: 0.005, base: 0.012 });
const specs = (out, h, hs, mir, frame, lens, dz = 0, w = 0.0026) => { // dz: majukan kacamata untuk wajah tembam/mata menonjol
  out.push({ name: 'kacamata', h: 0.0048, group: GLOSS, k: 0.002, color: hex(frame), prims: [...mir((x) => torus(h(x * 0.034, 0.072, 0.1065 + dz), 0.0215 * hs, w, J.head, qx(Math.PI / 2))), cone(h(-0.013, 0.076, 0.109 + dz), h(0.013, 0.076, 0.109 + dz), w, w, J.head), ...mir((x) => cone(h(x * 0.055, 0.074, 0.104 + dz), h(x * 0.082, 0.07, 0.0), w, w, J.head))] });
  if (lens) out.push({ name: 'lensa', h: 0.0055, group: GLOSS, color: hex(lens), prims: mir((x) => ell(h(x * 0.034, 0.072, 0.105 + dz), [0.0205 * hs, 0.0205 * hs, 0.004 * hs], J.head)) });
};
const NEW_LOOK = {
  preman: { skin: '#8a5634', shirt: '#9e1b22', singlet: true, shirtHem: -0.04, pants: '#2f4566', hem: 0.05, pantsLoose: 0.006, belt: '#1a120c', shoe: '#1b1410', sole: '#0c0a08', boot: true, sleeve: 0,
    coat: { c: '#3a2418', len: 0.08, open: 0.1, close: 0, lapel: '#2a190f' }, headS: 0.9, faceFat: 0.15, jaw: 1.32, kumis: 1.1, stubble: 0.55, browA: 0.012, browT: 1.6, lid: 0.42, scalp: 0.4, ear: 1.12, nose: 1.28, scar: [0.024, 0.118, 0.06, 0.028],
    decals: [[0, 0.07, 0.25, 0.07, true]],
    extra: ({ onShirt, N }) => chain(onShirt, N, '#d9a83a') },
  parkir: { skin: '#9a6640', shirt: '#2d4f8a', loose: 0.006, shirtHem: -0.04, pants: '#4a4238', hem: 0.07, pantsLoose: 0.008, sandal: '#2a2a2a', strap: '#c9332b', sleeve: 0.55,
    coat: { c: '#f07c1a', len: 0.06, open: 0.014, close: 0 }, headS: 1.08, faceFat: 0.05, jaw: 0.92, nose: 1.2, ear: 1.18, kumis: 1.0, stubble: 0.3, tired: 1.5, hair: 'pendek', hairC: '#8d877f',
    decals: [[0, 0.07, 0.2, 0.06], [0, 0.07, 0.24, 0.07, true]],
    extra: ({ out, h, hd, hs, HD, onShirt, C }) => {
      for (const c of out) if (c.name.startsWith('lenganbaju')) { c.color = hex('#2d4f8a'); c.inf = 0.017; }
      [C[1] - 0.045, C[1] - 0.17].forEach((y, i) => onShirt('scotlight' + i, 0.024, (p) => Math.max(Math.abs(p[1] - y) - 0.013, p[2] > 0 ? 0.02 - Math.abs(p[0]) : -1), '#dfe6ea', { group: GLOSS, flat: true, base: 0.012, h: 0.006 }));
      out.push({ name: 'topi', h: 0.0082, group: CLOTH, k: 0.012, color: (p) => hex(Math.abs(p[1] - HD[1] - 0.152 * hs) < 0.008 ? '#f07c1a' : '#1f2a44'), prims: [hd([0, 0.15, -0.004], [0.092, 0.075, 0.113]), ell(h(0, 0.137, 0.095), [0.078 * hs, 0.008, 0.075 * hs], J.head, qx(0.12))], clip: (p) => HD[1] + 0.118 * hs - p[1] });
    } },
  kost: { skin: '#c08a5e', shirt: '#8a96a3', loose: 0.009, shirtHem: -0.06, pants: '#35523a', hem: 0.4, pantsLoose: 0.008, sandal: '#e8e4d8', strap: '#1f47a8', sleeve: 0.5,
    hair: 'kribo', hairC: '#1a1512', headS: 0.97, faceFat: -0.35, jaw: 0.86, nose: 1.05, ear: 1.05, tired: 1.9, lid: 0.55, stubble: 0.2, browA: -0.004, handuk: '#6fb3d9', handuk2: '#f2f2ee',
    decals: [[0, -0.02, 0.11, 0.05], [0, -0.11, 0.21, 0.042]],
    extra: ({ out, h, hs, mir }) => specs(out, h, hs, mir, '#1a1a1a', null, 0.016, 0.0042) },
  petani: { skin: '#7a4a2c', shirt: '#6d7f99', loose: 0.01, shirtHem: -0.07, collar: '#5e6f87', openCollar: true, buttons: '#d8d2c0', sleeve: 1.3, cuff: '#5e6f87', pants: '#2e2a26', hem: 0.3, pantsLoose: 0.01,
    shoe: '#202020', sole: '#151515', boot: true, faceFat: -0.2, jaw: 1.12, kumis: 0.6, stubble: 0.45, tired: 1.6, nose: 1.15, ear: 1.14, browT: 1.3, hair: 'pendek', hairC: '#2a2420',
    decals: [[-0.075, 0.1, 0.09, 0.03]],
    extra: ({ out, hs, HD }) => out.push({ name: 'caping', h: 0.008, group: CLOTH, k: 0.006, color: (p) => hex(band(Math.atan2(p[0] - HD[0], p[2] - HD[2]) * 7, 0.12) || band((p[1] - HD[1]) * 70, 0.1) ? '#b8954a' : '#dcbc72'),
      prims: [skirt([HD[0], 0, HD[2]], HD[1] + 0.33 * hs, HD[1] + 0.168 * hs, [0.012 * hs, 0.012 * hs], [0.235 * hs, 0.235 * hs], J.head)] }) },
  sultan: { skin: '#dcae86', shirt: '#f3e9d2', pants: '#f2f2ee', pantsLoose: 0.004, belt: '#2a1a10', shoe: '#f5f5f2', sole: '#d4af37', sleeve: 1.9, cuff: '#f3e9d2',
    coat: { c: '#7a1f3d', len: 0.15, open: 0.09, close: 0.7, lapel: '#d4af37' }, collar: '#f3e9d2', openCollar: true, hair: 'jambul', hairC: '#4a2a14', hairT: 1.9, fringe: 0.85, headS: 1.07, jaw: 0.85, faceFat: 0.75, nose: 0.85, ear: 0.94, browA: -0.003, lid: 0.32,
    decals: [[0, 0.07, 0.22, 0.08, true]],
    extra: ({ out, h, hs, mir, onShirt, N }) => { specs(out, h, hs, mir, '#d9ab34', '#1a130c', 0.012); chain(onShirt, N, '#e0b43a'); } },
};
const LOOK = {
  polisi: { skin: '#b57a4e', shirt: '#7d6a4a', shirtHem: 0.04, loose: 0.002, collar: '#6b5a3d', openCollar: true, buttons: '#d7b23d', pants: '#3b3226', belt: '#14110d', shoe: '#0c0b0a', sleeve: 0.72, cuff: '#6b5a3d', kumis: 1.35, browT: 1.3, scalp: 0.5, hairC: '#17110e',
    decals: [[0, 0.07, 0.25, 0.075, true], [0.075, 0.115, 0.085, 0.022]],
    extra: ({ out, h, hd, hs, onShirt, C, at, both, HD }) => {
      out.push({ name: 'pet', h: 0.0085, group: CLOTH, k: 0.02, color: hex('#4a3d28'), prims: [ell(h(0, 0.205, -0.008), [0.122 * hs, 0.034 * hs, 0.13 * hs], J.head, qx(-0.12)), hd([0, 0.165, -0.003], [0.089, 0.055, 0.108])], clip: (p) => HD[1] + 0.142 * hs - p[1] });
      out.push({ name: 'petpita', h: 0.007, group: GLOSS, k: 0.01, color: (p) => hex(p[2] > HD[2] + 0.06 && Math.abs(p[0]) < 0.02 ? '#e6bf3f' : '#c9332b'), prims: [hd([0, 0.16, -0.003], [0.092, 0.06, 0.111])], clip: (p) => Math.abs(p[1] - HD[1] - 0.156 * hs) - 0.011 });
      out.push({ name: 'petlidah', h: 0.007, group: GLOSS, k: 0.01, color: hex('#0d0c0b'), prims: [ell(h(0, 0.135, 0.095), [0.075 * hs, 0.008, 0.052 * hs], J.head, qx(0.42))] });
      onShirt('lencana', 0.008, (p) => Math.max(Math.hypot((p[0] + 0.08) * 1.1, p[1] - C[1] - 0.11) - 0.022, -p[2]), '#e6bf3f', { group: GLOSS, flat: true, h: 0.005, base: 0.013 });
      out.push({ name: 'pangkat', h: 0.0075, group: CLOTH, k: 0.01, color: hex('#e6bf3f'), prims: both((x, k) => [rbox(at('arm' + k, -x * 0.035, 0.066, 0), [0.038, 0.007, 0.022], 0.005, J['clav' + k], qz(-x * 0.3))]) });
    } },
  tentara: { skin: '#9c6a44', shirt: '#4d5a30', shirtHem: -0.02, pants: '#4d5a30', belt: '#23261a', shoe: '#14120e', boot: true, hem: 0.16, sleeve: 0.5, cuff: '#3d4826', jaw: 1.16, ear: 1.08, browA: 0.007, browT: 1.15, nose: 1.08, scalp: 0.16, stubble: 0.25, lid: 0.42, shirtFn: camo, pantsFn: camo,
    decals: [[0, 0.1, 0.26, 0.06, true], [0.085, 0.11, 0.09, 0.024]],
    extra: ({ out, N, C, onShirt }) => {
      for (const c of out) if (c.name.startsWith('lenganbaju')) c.color = camo;
      onShirt('kalung', 0.012, (p) => { const t = (N[1] - 0.05 - p[1]) / 0.13; return Math.max(Math.abs(Math.abs(p[0]) - 0.05 * (1 - t)) - 0.0035, -p[2], -t, t - 1); }, '#b8bcc0', { group: GLOSS, flat: true, h: 0.005, base: 0.012 });
      out.push({ name: 'tag', h: 0.005, group: GLOSS, color: hex('#c8ccd0'), prims: [rbox([0, N[1] - 0.195, C[2] + 0.158], [0.013, 0.02, 0.003], 0.003, J.chest)] });
    } },
  dokter: { skin: '#c99a72', shirt: '#3f9d92', pants: '#3f9d92', shoe: '#e6e6e2', sole: '#8a8a86', sleeve: 1.93, coat: { c: '#e9ece8', len: 0.36, open: 0.075, close: 0.3 }, hair: 'gila', hairC: '#b9b4aa', headS: 1.02, iris: '#5aa39a', lid: 0.62, crossEye: true, tired: 1, browA: -0.006, browT: 1.5, stubble: 0.35, nose: 1.15, glove: '#7fb8d8',
    decals: [[0, 0.07, 0.24, 0.055, true], [0.1, 0.07, 0.075, 0.026]],
    extra: ({ out, h, hs, HD, N, C }) => {
      out.push({ name: 'lampukepala', h: 0.006, group: GLOSS, k: 0.01, color: (p) => hex(p[2] > HD[2] + 0.11 * hs ? '#d8e4ec' : '#3a3d40'), prims: [ell(h(0.012, 0.165, 0.103), [0.034 * hs, 0.034 * hs, 0.009], J.head, qx(-0.3))] });
      out.push({ name: 'stetoskop', h: 0.0065, group: GLOSS, k: 0.005, color: hex('#23262a'), prims: [torus([0, N[1] - 0.02, 0], 0.088, 0.0065, J.chest, qx(0.35)), cone([0.07, N[1] - 0.05, 0.06], [0.05, C[1] + 0.08, 0.145], 0.0062, 0.0062, J.chest), cone([-0.07, N[1] - 0.05, 0.06], [0.05, C[1] + 0.04, 0.148], 0.0062, 0.0062, J.chest), ell([0.05, C[1] + 0.03, 0.15], [0.02, 0.02, 0.01], J.chest)] });
    } },
  koruptor: { skin: '#c48a5c', shirt: '#f1efe8', pants: '#1d2333', shoe: '#2a120b', sleeve: 1.9, cuff: '#f1efe8', coat: { c: '#222a40', len: 0.13, open: 0.07, close: 0.86, lapel: '#161c2e' }, collar: '#f1efe8', tie: '#a3161c', tie2: '#d9b23c', scalp: 0.1, kumis: 0.6, nose: 1.15, ear: 1.1, belt: '#1a0e08', hem: 0.045, pantsLoose: 0.003,
    decals: [[0.1, 0.11, 0.06, 0.02]],
    extra: ({ out, h, hd, hs, mir }) => {
      out.push({ name: 'kacamata', h: 0.0048, group: GLOSS, k: 0.002, color: hex('#d9ab34'), prims: [...mir((x) => torus(h(x * 0.034, 0.072, 0.1065), 0.0215 * hs, 0.0026, J.head, qx(Math.PI / 2))), cone(h(-0.013, 0.076, 0.109), h(0.013, 0.076, 0.109), 0.0026, 0.0026, J.head), ...mir((x) => cone(h(x * 0.055, 0.074, 0.104), h(x * 0.082, 0.07, 0.0), 0.0026, 0.0026, J.head))] });
      out.push({ name: 'lensa', h: 0.0055, group: GLOSS, color: hex('#1a130c'), prims: mir((x) => hd([x * 0.034, 0.072, 0.105], [0.0205, 0.0205, 0.004])) });
      out.push({ name: 'rambutsamping', h: 0.0065, group: CLOTH, k: 0.01, color: hex('#2a2320'), disp: (p) => 0.002 * noise(p[0] * 120, p[1] * 30, p[2] * 120), prims: [hd([0, 0.085, -0.012], [0.084, 0.05, 0.1])], clip: (p) => Math.max(p[2] - h(0, 0, 0.012)[2], h(0, 0.045, 0)[1] - p[1], p[1] - h(0, 0.108, 0)[1]), subs: mir((x) => ({ ...hd([x * 0.09, 0.06, 0.0], [0.03, 0.04, 0.03]), k: 0.004 })) });
      out.push({ name: 'cerutu', h: 0.0045, group: CLOTH, color: (p) => hex(p[2] > h(0, 0, 0.148)[2] ? '#e8602a' : '#5a3216'), prims: [cone(h(0.016, 0.015, 0.09), h(0.034, 0.008, 0.155), 0.0065, 0.0072, J.head)] });
    } },
  bakso: { skin: '#a06c43', shirt: '#e8e4d8', loose: 0.004, shirtHem: -0.06, pants: '#33465e', hem: 0.3, pantsLoose: 0.012, sandal: '#c9b48a', strap: '#1b7a3a', sleeve: 0.62, kumis: 0.9, stubble: 0.3, hair: 'pendek', handuk: '#f0ede4', handuk2: '#2f62b5', sleeveC: '#b8342c', apron: '#f2c230',
    shirtFn: (p) => hex(wrap(p[1] / 0.058) < 0.5 ? '#e8e4d8' : '#b8342c'), decals: [[0, -0.04, 0.21, 0.085], [0, -0.3, 0.22, 0.05]],
    extra: ({ out, h, hd, hs, HD }) => out.push({ name: 'topi', h: 0.0082, group: CLOTH, k: 0.012, color: (p) => hex(Math.abs(p[1] - HD[1] - 0.152 * hs) < 0.009 ? '#f2ede0' : '#274b86'), prims: [hd([0, 0.15, -0.004], [0.092, 0.075, 0.113]), ell(h(0, 0.137, -0.002), [0.138 * hs, 0.008, 0.152 * hs], J.head, qx(0.08))], clip: (p) => HD[1] + 0.118 * hs - p[1] }) },
  nasgor: { skin: '#8f5d3a', shirt: '#232327', pants: '#55504a', sleeve: 0.45, loose: 0.002, shirtHem: -0.05, shoe: '#b9b4a8', sole: '#ece8dc', jaw: 1.06, hair: 'jambul', stubble: 0.45, browA: 0.006, browT: 1.2, apron: '#c22d1c', decals: [[0, 0.01, 0.22, 0.08], [0, -0.28, 0.24, 0.045]],
    extra: ({ out, h, hd, hs, HD }) => out.push({ name: 'bandana', h: 0.007, group: CLOTH, k: 0.01, color: (p) => hex(noise(p[0] * 60, p[1] * 60, p[2] * 60) > 0.35 ? '#f5e6c8' : '#d23a1c'), prims: [hd([0, 0.126, -0.002], [0.0875, 0.09, 0.111]), cone(h(0, 0.12, -0.11), h(0.035, 0.06, -0.14), 0.012, 0.016, J.head), cone(h(0, 0.12, -0.11), h(-0.02, 0.05, -0.145), 0.012, 0.014, J.head)], clip: (p) => (p[2] < HD[2] - 0.098 * hs ? -1 : Math.abs(p[1] - HD[1] - 0.142 * hs - (p[2] - HD[2]) * 0.12) - 0.016) }) },
  ketoprak: { skin: '#85563a', shirt: '#6f7f5d', loose: 0.005, shirtHem: -0.08, pants: '#3a342e', hem: 0.07, sandal: '#4a3524', strap: '#2a1a10', sleeve: 0.78, hair: 'pendek', hairC: '#57504a', kumis: 0.8, janggut: 1, tired: 1, collar: '#5d6c4d', openCollar: true, buttons: '#e8e0cc', handuk: '#e6dcc4', handuk2: '#7a4a2a', nose: 1.12, ear: 1.1,
    decals: [[0, 0.06, 0.25, 0.06, true], [0, -0.02, 0.24, 0.04, true]],
    extra: ({ out, hd, hs, HD, onShirt, H }) => {
      out.push({ name: 'peci', h: 0.0078, group: CLOTH, k: 0.01, color: hex('#141216'), prims: [hd([0, 0.165, -0.006], [0.0895, 0.085, 0.112])], clip: (p) => Math.max(HD[1] + 0.135 * hs - p[1] - (p[2] - HD[2]) * 0.1, p[1] - HD[1] - 0.212 * hs) });
      onShirt('sarung', 0.02, (p) => Math.max(p[1] - H[1] - 0.06, H[1] - 0.085 - p[1]), (p) => hex(Math.abs(wrap(p[0] * 16) - 0.5) < 0.13 || Math.abs(wrap(p[1] * 20) - 0.5) < 0.13 ? '#e4d9b4' : '#7a2430'), { base: 0.02, h: 0.0115 });
    } },
  gorengan: { skin: '#a8724a', shirt: '#efece2', singlet: true, shirtHem: -0.05, pants: '#6a5238', hem: 0.42, pantsLoose: 0.014, sandal: '#2d5fae', strap: '#f1f1ec', sleeve: 0, hair: 'jambul', faceFat: 0.75, kumis: 0.5, stubble: 0.2, apron: '#e8b02c', handuk: '#e05a3c', handuk2: '#f7efdc', lid: 0.35, decals: [[0, -0.03, 0.23, 0.07], [0, -0.3, 0.18, 0.05]],
    extra: ({ out, hd, HD, hs }) => out.push({ name: 'ikat', h: 0.007, group: CLOTH, k: 0.01, color: (p) => hex(wrap(p[1] * 60) < 0.35 ? '#e05a3c' : '#f7efdc'), prims: [hd([0, 0.126, -0.002], [0.088, 0.09, 0.111])], clip: (p) => Math.abs(p[1] - HD[1] - 0.143 * hs) - 0.014 }) },
  gojek: { skin: '#a87248', shirt: '#17a33e', loose: 0.007, shirtHem: -0.03, pants: '#2b3140', hem: 0.05, shoe: '#e9e9e4', sole: '#16a03c', sleeve: 1.92, cuff: '#101312', collar: '#101312', stubble: 0.12, hair: 'pendek', glove: '#1a1c1b', decals: [[0, 0.07, 0.23, 0.085, true], [0.085, 0.1, 0.085, 0.026]],
    shirtFn: (p) => (Math.abs(p[0]) < 0.006 && p[2] > 0 ? G.hitam : p[1] > 1.33 ? G.hitam : p[1] > 1.315 ? G.putih : G.hijau),
    extra: ({ out, hd, hs, HD }) => {
      out.push({ name: 'helm', h: 0.0085, group: GLOSS, k: 0.01, color: (p) => ((p[1] - HD[1]) / hs < 0.045 ? G.hitam : Math.abs(p[0]) < 0.018 ? G.putih : G.hijau), prims: [hd([0, 0.112, -0.012], [0.106, 0.112, 0.127])], subs: [{ ...hd([0, 0.055, 0.12], [0.084, 0.078, 0.115]), k: 0.008 }, { ...hd([0, 0.03, 0.0], [0.088, 0.1, 0.1]), k: 0.004 }], clip: (p) => HD[1] + 0.012 * hs - p[1] });
      out.push({ name: 'kaca', h: 0.007, group: GLOSS, k: 0.01, color: hex('#2a3340'), prims: [hd([0, 0.13, -0.006], [0.109, 0.108, 0.133])], clip: (p) => Math.max(HD[2] + 0.06 - p[2], Math.abs(p[1] - HD[1] - 0.162 * hs) - 0.022) });
      for (const c of out) if (c.name.startsWith('lenganbaju')) c.color = (p) => (Math.abs(p[0]) > 0.33 && Math.abs(p[0]) < 0.36 ? G.putih : G.hijau);
    } },
  ...SECRET_LOOK,
  ...NEW_LOOK,
  pegawai: { skin: '#bd8a60', shirt: '#dfe3ea', loose: 0.009, pants: '#2e3138', pantsLoose: 0.006, belt: '#2a1a10', shoe: '#2b201a', sole: '#100c0a', sleeve: 1.35, cuff: '#cdd2dc', collar: '#dfe3ea', openCollar: true, hair: 'gondrong', hairC: '#16110f', tie: '#31457a', tie2: '#8a98c0', tieX: 0.05, tired: 1.5, stubble: 0.35, lid: 0.5, jaw: 0.9, browA: -0.006, buttons: '#f6f6f2', decals: [[-0.062, -0.045, 0.066, 0.034]] },
};
