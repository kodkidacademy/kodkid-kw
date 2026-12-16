// Tampilan satu pegulat: mengubah state dari server menjadi gerakan halus.
// Alur: klip/langkah prosedural -> target kanal -> pegas (inersia, overshoot) -> IK -> tulang.
import { Body } from './body.js';
import { N, pose } from './pose.js';
import { GUARD, RELAX, LIE_U, LIE_D, STRIKE, HIT, FALL, JOLT, GETUP, LOCK, PAIR_A, PAIR_V, MISC, SPC, SHOW, SPC_PROP, ENTR_WALK, SHOOT, GEAR_OV, sample } from './clips.js';
import { CHAR } from '../shared/characters.js';
import { J } from '../shared/rig.js';
import { PAIRS, STRIKES, ITEMS, ENTR, RING_H } from '../shared/moves.js';
import { clamp, lerp, smooth, angDiff, D2R, qrot, qinv, qmul, qx, qz, qbasis, norm, sub, add, mul, cross, dot } from '../shared/m3.js';

const R2D = 180 / Math.PI, CARRY_BIG = pose(GUARD, { R: [-0.05, -0.22, 0.52, 10, 0, 0, 1, 2], L: [-0.05, -0.22, 0.52, 10, 0, 0, 1, 2] }), CARRY = pose(GUARD, { R: [0.12, -0.25, 0.4, 10, 0, 0, 1, 2] });
// grup kanal untuk kekakuan pegas: 0 pinggul, 1 badan, 2 kepala, 3 tangan, 4 kaki, 5 wajah
const GRP = new Uint8Array(N).map((_, i) => (i < 6 ? 0 : i < 9 ? 1 : i < 12 ? 2 : i < 28 ? 3 : i < 40 ? 4 : i < 42 ? 5 : 4));
// [frekuensi, redaman] per grup untuk tiap suasana
const SP = {
  std: [[15, 0.82], [14, 0.66], [11, 0.5], [18, 0.62], [26, 0.9], [22, 0.9]],
  snap: [[24, 0.85], [24, 0.72], [15, 0.5], [34, 0.7], [34, 0.85], [26, 0.9]],
  pair: [[30, 0.95], [20, 0.7], [12, 0.42], [20, 0.6], [24, 0.75], [22, 0.9]],
  limp: [[30, 0.92], [13, 0.5], [9, 0.32], [10, 0.36], [16, 0.5], [22, 0.9]],
  lie: [[16, 0.9], [9, 0.8], [7, 0.6], [8, 0.55], [9, 0.7], [12, 0.9]],
};
const tmp = new Float32Array(N), noise = (t, s) => Math.sin(t * 1.3 + s) * 0.5 + Math.sin(t * 2.17 + s * 2.3) * 0.3 + Math.sin(t * 3.71 + s * 1.7) * 0.2;

export class Fighter {
  constructor(scene, id, geom, props) {
    this.id = id; this.c = CHAR[id]; this.body = new Body(scene, id, geom); this.props = props; this.rig = this.body.rig; this.mesh = this.body.mesh;
    this.v = Float32Array.from(RELAX); this.d = new Float32Array(N); this.tg = Float32Array.from(RELAX); this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.row = null; this.st = 'free'; this.mv = ''; this.ct = 0; this.sq = -1; this.tp = -1;
    this.time = Math.random() * 50; this.seed = Math.random() * 100; this.phase = 0; this.gk = 0; this.moving = 0; this.lvx = this.lvz = 0; this.pv = [0, 0, 0]; this.held = {}; this.jb = [0, 0, 0]; this.jv = [0, 0, 0]; this.jh = [0, 0]; this.jhv = [0, 0]; this.prevC = null; this.blink = 2; this.hurtK = 0; this.grab = { R: { p: [0, 0, 0], w: 0 }, L: { p: [0, 0, 0], w: 0 } }; this.impact = [0, 0];
    const h = 0.115; this.feet = [1, -1].map((s) => ({ s, x: s * h, z: 0, y: 0, yaw: 0, pitch: 0, sw: 0, t: 0, T: 0.3, sx: 0, sz: 0, sy: 0, syaw: 0 })); this.mode = 'loco'; this.placeFeet(); this.visible = true;
  }
  dispose() { for (const k in this.held) this.held[k].m.dispose(); this.gear(null); this.body.dispose(); }
  setVisible(v) { if (this.visible === v) return; this.visible = v; this.mesh.setEnabled(v); for (const k in this.held) this.held[k].m.setEnabled(v); for (const g of this.gr || []) g.m.setEnabled(v); }
  teleport(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.lvx = this.lvz = 0; this.v.set(RELAX); this.d.fill(0); this.mode = 'loco'; this.placeFeet(); this.prevC = null; }
  placeFeet() { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); for (const f of this.feet) { const h = f.s * 0.12 * this.rig.s; f.x = this.x + c * h; f.z = this.z - s * h; f.y = 0; f.yaw = this.yaw; f.pitch = 0; f.sw = 0; } }

  // ---------- pindah kerangka acuan tanpa mengubah pose di dunia
  rebase(x, y, z, yaw) {
    const v = this.v, d = this.d, s = this.rig.s, dy = this.yaw - yaw, c = Math.cos(dy), n = Math.sin(dy), C = Math.cos(-yaw), S = Math.sin(-yaw), ox = this.x - x, oz = this.z - z, lx = C * ox + S * oz, lz = -S * ox + C * oz;
    const mv = (ix, iz, sd) => { const a = v[ix] * sd, b = v[iz]; v[ix] = (c * a + n * b + lx / s) * sd; v[iz] = -n * a + c * b + lz / s; const p = d[ix] * sd, q = d[iz]; d[ix] = (c * p + n * q) * sd; d[iz] = -n * p + c * q; };
    mv(0, 2, 1); mv(28, 30, 1); mv(34, 36, -1); v[4] += dy * R2D; v[33] += dy * R2D; v[39] -= dy * R2D; v[1] += (this.y - y) / this.rig.hip; v[29] += (this.y - y) / s; v[35] += (this.y - y) / s;
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
  }
  feed(row, age) { // baris snapshot terbaru
    const prev = this.row; this.row = row; this.age = age;
    if (!prev) { this.teleport(row[0], row[1], row[2], row[3]); this.tp = row[11]; }
    if (row[11] !== this.tp) { this.tp = row[11]; const far = Math.hypot(row[0] - this.x, row[2] - this.z) > 4; if (far) this.teleport(row[0], row[1], row[2], row[3]); else this.rebase(row[0], row[1], row[2], row[3]); }
    if (row[10] !== this.sq) { this.sq = row[10]; this.start(row[6], row[8], row[7], row); }
    else if (Math.abs(row[7] + age - this.ct) > 0.12) this.ct = row[7] + age;
  }
  start(st, mv, t) {
    const old = this.st; this.st = st; this.mv = mv; this.ct = t; this.lastSt = old; if (st === 'spc' || st === 'fall') this.spin = 0;
    for (const i of [3, 4, 5]) { const g = i === 4 ? 0 : this.row && (st === 'down' || st === 'pinned') && i === 3 ? (this.row[16] === 'd' ? 90 : -90) : 0; while (this.v[i] - g > 185) this.v[i] -= 360; while (this.v[i] - g < -185) this.v[i] += 360; }
  }
  jolt(dx, dz, pow) { // hentakan fisik saat kena pukul
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), lx = c * dx - s * dz, lz = s * dx + c * dz, d = this.d, k = pow * 60; d[6] += lz * k * 3; d[8] -= lx * k * 3; d[9] -= lz * k * 6; d[11] += lx * k * 6; d[14] += lz * pow * 5; d[22] += lz * pow * 5; d[12] += pow * 4; d[20] += pow * 4; d[0] += lx * pow * 0.8; d[2] += lz * pow * 0.8; this.jv[2] -= lz * pow; this.jv[1] += pow * 0.6;
  }

  // ---------- target pose berdasarkan state
  choose(dt, W) {
    const { st, mv, tg } = this, t = this.ct + 0.045, row = this.row; let sp = 'std', clip = null, g = null; this.loco = false; this.hx = 0;
    switch (st) {
      case 'free': this.loco = true; break;
      case 'whip': this.loco = true; break;
      case 'strike': clip = STRIKE[mv]; sp = 'snap'; break;
      case 'hit': clip = HIT[mv] || HIT.head; sp = t < 0.16 ? 'snap' : 'limp'; break;
      case 'dizzy': tg.set(MISC.hurt.k[0][1]); sp = 'std'; { const a = this.time * 2.6; tg[0] = Math.cos(a) * 0.07; tg[2] = Math.sin(a) * 0.06; tg[6] = 12 + Math.sin(a) * 14; tg[8] = Math.cos(a) * 14; tg[9] = Math.sin(a + 1) * 22; tg[11] = Math.cos(a + 0.7) * 24; tg[13] = -0.9; tg[21] = -0.92; tg[12] = 0.2; tg[14] = 0.15 + Math.sin(a) * 0.15; tg[41] = 0.55; tg[40] = 0.5; } break;
      case 'block': clip = MISC.block; break;
      case 'fall': clip = FALL[mv] || FALL.back; sp = 'limp'; break;
      case 'down': { const u = row[16] !== 'd'; if (mv === 'jolt' && t < 0.6) { clip = JOLT[u ? 'u' : 'd']; sp = 'snap'; } else { tg.set(u ? LIE_U : LIE_D); sp = 'lie'; const b = Math.sin(this.time * 4.2); tg[6] += b * 2.5; tg[10] += noise(this.time, this.seed) * 18; tg[35 - 1 + 2] += noise(this.time * 0.6, 3) * 0.06; tg[41] = 0.75; tg[40] = 0.25 + b * 0.15; } break; }
      case 'pinned': { tg.set(LIE_U); sp = 'std'; const k = row[19], w = Math.sin(this.time * 17) * (0.25 + k), q = Math.sin(this.time * 12 + 1); tg[6] = 10 + w * 14; tg[29] = 0.18 + 0.2 * Math.max(0, w); tg[30] = 0.65; tg[35] = 0.1 + 0.25 * Math.max(0, -w); tg[36] = 0.6 + q * 0.06; tg[9] = -10 + q * 16; tg[10] = q * 25; tg[14] = 0.2 + 0.3 * Math.max(0, q); tg[22] = 0.2 + 0.3 * Math.max(0, -q); tg[40] = 0.7; tg[3] = -84 + w * 5; break; }
      case 'pin': clip = MISC.pin; break;
      case 'getup': clip = GETUP[mv] || GETUP.u; break;
      case 'out': tg.set(row[16] === 'd' ? LIE_D : LIE_U); tg[41] = 1; tg[9] += 4; sp = 'lie'; break;
      case 'lock': { tg.set(LOCK.base); g = LOCK.g; const a = this.time * 3.1 + (mv === 'v' ? 2 : 0), p = Math.sin(a); tg[2] += p * 0.045; tg[0] += Math.sin(a * 0.7) * 0.03; tg[3] += p * 5; tg[8] += Math.sin(a * 1.3) * 5; tg[30] -= p * 0.04; tg[40] = 0.45; const fresh = row[7] < 0.9 && this.kn > 0; if (fresh) { this.kn -= dt; if (mv === 'a') { clip = STRIKE.knee; sp = 'snap'; this.kt = (this.kt || 0) + dt; sample(clip, this.kt, tg); clip = null; } else if (this.kn < 0.3) { tg[6] += 30; tg[1] -= 0.06; tg[40] = 1; } } break; }
      case 'mva': clip = PAIR_A[mv]; g = clip?.g; sp = 'pair'; break;
      case 'mvv': clip = PAIR_V[mv]; sp = 'pair'; break;
      case 'shove': clip = MISC.shove; sp = 'snap'; break;
      case 'miss': case 'pick': case 'throw': case 'kickout': case 'rebound': case 'freeze': case 'greed': case 'dive': case 'over': clip = MISC[st]; if (['dive', 'over'].includes(st)) sp = 'pair'; break;
      case 'climb': clip = MISC['climb' + mv]; sp = 'snap'; break;
      case 'corner': clip = MISC['corner' + mv]; break;
      case 'spc': clip = SPC[mv]; sp = 'snap'; break;
      case 'shoot': clip = SHOOT[mv]; sp = 'snap'; break;
      case 'taunt': clip = SHOW[this.id]; break;
      case 'win': clip = SHOW[this.id]; break;
      case 'show': clip = SHOW[this.id]; break;
      default: this.loco = true;
    }
    if (clip) { const e = clip.k[clip.k.length - 1][0]; sample(clip, st === 'win' ? t % (e + 1.4) : t, tg); }
    if (st === 'freeze') { tg[0] += Math.sin(this.time * 46) * 0.006; tg[8] += Math.sin(this.time * 41) * 1.2; }
    if (st === 'spc' && mv === 'tentara' && t > 0.5 && t < 1.4) { const a = t * 17; tg[30] = Math.cos(a) * 0.55; tg[29] = Math.max(0, Math.sin(a)) * 0.35; tg[36] = -Math.cos(a) * 0.55; tg[35] = Math.max(0, -Math.sin(a)) * 0.35; tg[32] = 20; tg[38] = 20; }
    if (st === 'spc' && mv === 'polisi' && t > 1.02 && t < 1.8) { const a = t * 15; tg[30] = Math.cos(a) * 0.42; tg[29] = Math.max(0, Math.sin(a)) * 0.22; tg[36] = -Math.cos(a) * 0.42; tg[35] = Math.max(0, -Math.sin(a)) * 0.22; tg[5] = Math.sin(a) * 6; }
    if (st === 'spc' && mv === 'pegawai' && t < 0.46) { const a = t * 18; tg[30] = Math.cos(a) * 0.4; tg[36] = -Math.cos(a) * 0.4; }
    // perut besar: pinggul lebih tinggi saat berbaring
    if (tg[1] < 0.4) tg[1] += 0.055 * Math.max(0, this.c.body.fat) + 0.01;
    const o = g && W.byIndex?.(row[9]); this.grabs(dt, g, o, t);
    return sp;
  }
  grabs(dt, g, o, t) { // tangan benar-benar memegang badan lawan
    for (const S of ['R', 'L']) {
      const q = this.grab[S]; let want = 0;
      if (g && o && o.visible) for (const [h, j, a, b] of g) if (h === S && t > a && t < b) { want = 1; const w = o.body.world(J[j]), p = this.body.toLocal(w), k = 1 - Math.exp(-30 * dt); if (q.w < 0.05) q.p = p; else for (let i = 0; i < 3; i++) q.p[i] += (p[i] - q.p[i]) * k; }
      q.w += (want - q.w) * (1 - Math.exp(-(want ? 14 : 18) * dt)); if (q.w < 0.01) q.w = 0;
    }
  }

  // ---------- langkah kaki: telapak menempel di lantai, hanya pindah saat mengayun
  walk(dt, vx, vz, opt) {
    const g = this.c.gait, s = this.rig.s, sp = Math.hypot(vx, vz), tg = this.tg, t = this.time, mk = this.moving += ((sp > 0.22 ? 1 : 0) - this.moving) * (1 - Math.exp(-9 * dt));
    const run = smooth((sp - 2.2) / 1.7), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = fz, rz = -fx, fwd = sp > 0.1 ? (vx * fx + vz * fz) / sp : 1, K = this.gk;
    // pose dasar: santai <-> kuda-kuda <-> bawa barang
    const base = opt.item ? (ITEMS[opt.item]?.big ? CARRY_BIG : CARRY) : GUARD, hurt = opt.hurt; for (let i = 0; i < N; i++) tg[i] = lerp(RELAX[i], base[i], i >= 12 && i < 28 && opt.item ? 1 : K);
    if (hurt > 0.01 && !opt.item) { const h = MISC.hurt.k[0][1]; for (const i of [1, 3, 6, 9, 40, 41]) tg[i] = lerp(tg[i], h[i], hurt * 0.8); for (let i = 12; i < 20; i++) tg[i] = lerp(tg[i], h[i], hurt * (1 - run) * 0.8); }
    const stride = lerp(0.62 + 0.42 * sp, 2.75, run) * s, freq = sp > 0.22 ? sp / stride : 0.9, duty = lerp(0.6, 0.35, run); if (sp > 0.22) this.phase = (this.phase + freq * dt) % 1;
    const a = this.phase * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), c2 = Math.cos(a * 2 + 0.5), mr = mk * (1 + run * 0.6) * fwd, w = g.sway;
    // pinggul, badan, lengan mengikuti fase langkah
    tg[0] += (n * 0.022 * w * (1 - run * 0.5)) * mk; tg[1] += mk * (-0.012 - 0.03 * run - c2 * (0.011 + 0.02 * run) * g.bounce); tg[3] += (g.lean * 0.35 + run * 11 * fwd + (1 - run) * 2 * fwd) * mk; tg[4] += -c * 7 * mr; tg[5] += -n * 2.4 * w * mk;
    tg[6] += g.lean * (0.65 - 0.2 * K) + run * 5 * fwd; tg[7] += c * 12 * mr * (1 - K * 0.4); tg[8] += n * 1.6 * w * mk; tg[10] += -c * 4 * mr; tg[9] += -run * 12 * fwd - g.lean * 0.3;
    const sw = c * mk * g.arms * fwd, ak = (opt.item ? 0.25 : 1) * (1 - K * 0.55 * (1 - run)), arm = (o, q) => {
      tg[o + 2] += q * (0.3 + 0.18 * run) * ak; if (run > 0.01 && !opt.item) { tg[o] = lerp(tg[o], 0.02 - 0.12 * Math.max(0, q), run); tg[o + 1] = lerp(tg[o + 1], -0.45 + 0.3 * Math.max(0, q) - 0.1 * Math.max(0, -q), run); tg[o + 2] = lerp(tg[o + 2], 0.22 + 0.48 * q, run); tg[o + 6] = lerp(tg[o + 6], 0.85, run); } };
    arm(12, -sw); arm(20, sw);
    // diam: napas, pindah tumpuan, tangan bergoyang tak beraturan
    const br = Math.sin(t * (2.1 + hurt * 2.4)), idle = 1 - mk; tg[6] += br * (1.3 + hurt * 2.5); tg[19] += br * 1.6 + 1; tg[27] += br * 1.6 + 1; tg[9] -= br * 0.8; tg[0] += idle * (Math.sin(t * 0.9 + this.seed) * 0.022 + K * Math.sin(t * 3.2) * 0.016); tg[1] -= idle * K * (0.012 + 0.012 * Math.sin(t * 6.4));
    if (!opt.item) for (const o of [12, 20]) { tg[o] += noise(t * 1.1, o + this.seed) * 0.035; tg[o + 1] += noise(t * 1.4, o * 2 + this.seed) * 0.04; tg[o + 2] += noise(t * 1.2, o * 3) * 0.045 * (0.4 + K); }
    tg[10] += idle * noise(t * 0.5, this.seed) * 12 * (1 - K) + clamp(opt.look, -70, 70) * 0.8; tg[7] += clamp(opt.look, -50, 50) * 0.18; tg[11] += noise(t * 0.4, this.seed + 5) * 3;
    if (this.id === 'dokter') { const z = Math.max(0, Math.sin(t * 1.7 + this.seed)) ** 24; tg[11] += z * 30 + 6; tg[9] += z * Math.sin(t * 50) * 6; tg[40] += z * 0.5; }
    if (opt.whip) { tg[6] -= 12; tg[9] += 14; tg[12] = 0.5; tg[13] = 0.2 + n * 0.2; tg[14] = 0.2; tg[20] = 0.5; tg[21] = 0.1 - n * 0.2; tg[22] = 0.2; tg[40] = 1; }
    if (opt.ov) { const o = opt.ov; if (o.R) for (let i = 0; i < o.R.length; i++) tg[12 + i] = o.R[i]; if (o.L) for (let i = 0; i < o.L.length; i++) tg[20 + i] = o.L[i]; if (o.sp) tg[6] += o.sp; if (o.wave) tg[12] += Math.sin(t * 7) * 0.16; if (o.slump) { tg[9] += 16; tg[6] += Math.sin(t * 2) * 3; } if (o.bounce) tg[1] += Math.abs(n) * 0.03; if (o.twitch) { tg[8] += noise(t * 5, 1) * 14; tg[11] += noise(t * 6, 4) * 20; tg[40] = 0.4; } if (o.march) { tg[6] -= 8; tg[9] -= 2; tg[13] = -0.85 + Math.abs(c) * 0.12; tg[21] = tg[13]; tg[18] = tg[26] = 0.9; } }
    // telapak kaki
    const wide = (0.085 + g.wide) * s * (1 - run * 0.4), home = (f) => { const q = f.s > 0 ? 28 : 34; return idle > 0.5 ? [tg[q] * f.s * s, tg[q + 2] * s] : [wide * f.s * (1 + 0.35 * K), 0]; };
    const other = [this.feet[1], this.feet[0]]; let hipY = 9;
    this.feet.forEach((f, i) => {
      const [hx, hz] = home(f), wx = this.x + rx * hx + fx * hz, wz = this.z + rz * hx + fz * hz, fy = this.yaw + f.s * (run > 0.5 ? 3 : 10 + 10 * K * (f.s > 0)) * D2R, p = (this.phase + i * 0.5) % 1;
      if (sp > 0.22) {
        const T = 1 / freq;
        if (p < duty) { if (f.sw) { f.sw = 0; f.y = 0; } const u = p / duty; f.y += ((u > 0.72 ? (u - 0.72) * 0.22 * (1 + run) * Math.max(0.3, fwd) : 0) - f.y) * 0.6; f.pitch = u < 0.14 ? lerp(-16 * (1 - run) * fwd, 0, u / 0.14) : u > 0.66 ? ((u - 0.66) / 0.34) * 38 * Math.max(0.2, fwd) : f.pitch * 0.6;
          if (Math.hypot(f.x - wx, f.z - wz) > 0.75 * s) { f.x += (wx - f.x) * 0.2; f.z += (wz - f.z) * 0.2; } }
        else { if (!f.sw) { f.sw = 1; f.sx = f.x; f.sz = f.z; f.sy = f.y; f.syaw = f.yaw; f.sp = f.pitch; } const u = (p - duty) / (1 - duty), q = smooth(u), rem = (1 - u) * (1 - duty) * T + duty * T * 0.5, lx = wx + vx * rem, lz = wz + vz * rem; f.x = lerp(f.sx, lx, q); f.z = lerp(f.sz, lz, q); f.y = lerp(f.sy, 0, u) + Math.sin(Math.PI * Math.min(1, u * 1.05)) * (0.06 + 0.2 * run + (opt.march ? 0.28 : 0)) * s; f.yaw = f.syaw + angDiff(fy, f.syaw) * q; f.pitch = lerp(f.sp, (-18 * (1 - run) + 8 * run) * fwd, u) + Math.sin(Math.PI * u) * run * 25; }
      } else {
        const er = Math.hypot(f.x - wx, f.z - wz), ey = Math.abs(angDiff(fy, f.yaw)), o = other[i];
        if (!f.sw && (er > 0.11 || ey > 0.5 || f.y > 0.02) && (!o.sw || o.t > 0.6)) { f.sw = 2; f.t = 0; f.T = 0.2 + Math.min(0.12, er * 0.25); f.sx = f.x; f.sz = f.z; f.sy = f.y; f.syaw = f.yaw; f.sp = f.pitch; }
        if (f.sw) { f.t = f.sw === 2 ? f.t + dt / f.T : Math.min(1, f.t + dt * 5); const u = Math.min(1, f.t), q = smooth(u); if (f.sw === 1) { f.sw = 2; f.t = 0; f.T = 0.2; f.sx = f.x; f.sz = f.z; f.sy = f.y; f.syaw = f.yaw; f.sp = f.pitch; } else { f.x = lerp(f.sx, wx, q); f.z = lerp(f.sz, wz, q); f.y = lerp(f.sy, 0, u) + Math.sin(Math.PI * u) * 0.05; f.yaw = f.syaw + angDiff(fy, f.syaw) * q; f.pitch = lerp(f.sp, 0, u); if (u >= 1) { f.sw = 0; f.y = 0; } } }
        else { f.y *= 0.7; f.pitch *= 0.7; }
      }
      // ke kerangka badan & batasi tinggi pinggul agar kaki tetap sampai lantai
      const ox = f.x - this.x, oz = f.z - this.z, lx = (rx * ox + rz * oz) / s, lz = (fx * ox + fz * oz) / s, q = f.s > 0 ? 28 : 34, hd = Math.hypot(lx * s - f.s * this.rig.off[J.thighR][0] - this.v[0] * s, lz * s - this.v[2] * s), leg = this.rig.leg * 0.995;
      this.v[q] = lx * f.s; this.v[q + 1] = f.y / s; this.v[q + 2] = lz; this.v[q + 3] = lerp(this.v[q + 3], tg[q + 3], 0.2); this.v[q + 4] = f.pitch; this.v[q + 5] = angDiff(f.yaw, this.yaw) * R2D * f.s; for (let k = 0; k < 6; k++) { this.d[q + k] = 0; tg[q + k] = this.v[q + k]; }
      if (!f.sw || run < 0.3) hipY = Math.min(hipY, (Math.sqrt(Math.max(0.1, leg * leg - hd * hd)) + this.rig.ankle + f.y + this.rig.hipDrop) / this.rig.hip);
    });
    if (tg[1] > hipY) tg[1] = Math.max(hipY, 0.78); tg[42] = 0;
  }
  syncFeet() { // ambil alih posisi kaki dari klip sebelumnya
    const s = this.rig.s, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); for (const f of this.feet) { const q = f.s > 0 ? 28 : 34, lx = this.v[q] * f.s * s, lz = this.v[q + 2] * s; f.x = this.x + fz * lx + fx * lz; f.z = this.z - fx * lx + fz * lz; f.y = Math.max(0, this.v[q + 1] * s); f.yaw = this.yaw + this.v[q + 5] * D2R * f.s; f.pitch = this.v[q + 4]; f.sw = 0; f.t = 0; }
  }

  // ---------- per frame
  update(dt, W) {
    const row = this.row; if (!row || !this.visible) return; dt = Math.min(dt, 0.05); this.time += dt; this.ct += dt; this.age += dt;
    const k = 1 - Math.exp(-(['free', 'block'].includes(this.st) ? 16 : 24) * dt), tx = row[0] + row[4] * Math.min(this.age, 0.12), tz = row[2] + row[5] * Math.min(this.age, 0.12), px = this.x, pz = this.z;
    this.x += (tx - this.x) * k; this.z += (tz - this.z) * k; this.y += (row[1] - this.y) * (1 - Math.exp(-(this.st === 'free' ? 14 : 34) * dt)); this.yaw += angDiff(row[3], this.yaw) * k;
    const vx = row[4], vz = row[5], fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const near = W.near?.(this), K = near || this.st === 'block' ? 1 : 0; this.gk += (K - this.gk) * (1 - Math.exp(-5 * dt)); this.hurtK += ((row[12] < this.c.hp * 0.3 && row[12] > 0 ? 1 : 0) - this.hurtK) * 0.05;
    const sp = this.choose(dt, W);
    if (this.loco) { if (this.mode !== 'loco') { this.syncFeet(); this.mode = 'loco'; } const look = near ? angDiff(Math.atan2(near.x - this.x, near.z - this.z), this.yaw) * R2D : 0, sw = row[23]; this.walk(dt, vx, vz, { item: row[15] ? W.itemType?.(row[15]) : sw === 'katana' ? 'katana' : null, hurt: this.hurtK, look, whip: this.st === 'whip', ov: GEAR_OV[sw], ...this.ext }); }
    else this.mode = 'clip';
    this.finish(dt, sp, vx, vz);
    this.lvx = (this.x - px) / dt; this.lvz = (this.z - pz) / dt;
    const it = row[15] ? W.item?.(row[15]) : null; this.hold(it, dt); this.gear(row[23] || null); this.equip(this.st === 'spc' ? SPC_PROP[this.mv] : ['taunt', 'win', 'show'].includes(this.st) && !it ? SHOW[this.id].prop : this.extProp);
  }
  finish(dt, sp, vx, vz) {
    const { v, d, tg } = this, P = SP[sp], fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    // inersia: percepatan badan menarik dada, kepala, dan tangan ke belakang
    const ax = clamp((vx - this.pv[0]) / Math.max(dt, 0.008), -30, 30), az = clamp((vz - this.pv[2]) / Math.max(dt, 0.008), -30, 30); this.pv[0] = vx; this.pv[2] = vz; const af = ax * fx + az * fz, ar = ax * fz - az * fx;
    if (sp !== 'pair') { d[6] -= af * 14 * dt; d[8] += ar * 14 * dt; d[9] -= af * 10 * dt; d[14] -= af * 0.13 * dt * 4; d[22] -= af * 0.13 * dt * 4; }
    const n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n;
    for (let s = 0; s < n; s++) for (let i = 0; i < N; i++) { if (this.loco && i >= 28 && i < 40) continue; const [w, z] = P[GRP[i]]; d[i] += (w * w * (tg[i] - v[i]) - 2 * z * w * d[i]) * h; v[i] += d[i] * h; }
    // kedip
    this.blink -= dt; if (this.blink < 0) { if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 3.5; } const ey = v[41]; if (this.blink < 0) v[41] = 1;
    const m = this.mesh; m.position.set(this.x, this.y, this.z); m.rotationQuaternion.set(0, Math.sin(this.yaw / 2), 0, Math.cos(this.yaw / 2));
    this.jiggle(dt); this.body.apply(v, this.grab); v[41] = ey;
  }
  jiggle(dt) { // perut, rambut, dan ujung jas bergoyang
    const b = this.body, w = b.world(J.chest), p = this.prevC || (this.prevC = { p: w.slice(), v: [0, 0, 0] }); const v = [0, 1, 2].map((i) => (w[i] - p.p[i]) / Math.max(dt, 0.004)), a = [0, 1, 2].map((i) => clamp((v[i] - p.v[i]) / Math.max(dt, 0.004), -60, 60)); p.p = w.slice(); p.v = v; const lw = qrot(qinv(qmul(b.q, b.sol.wq[J.chest])), a), fat = Math.max(0.1, this.c.body.fat), hv = qrot(qinv(qmul(b.q, b.sol.wq[J.head])), v);
    const h = dt / 2; for (let s = 0; s < 2; s++) { for (let i = 0; i < 3; i++) { this.jv[i] += (-lw[i] * 0.3 * fat - 260 * this.jb[i] - 11 * this.jv[i]) * h; this.jb[i] = clamp(this.jb[i] + this.jv[i] * h, -0.04, 0.04) * (fat > 0.15 ? 1 : 0); }
      const tx = clamp(hv[2] * 9, -38, 46) + clamp(-hv[1] * 6, -10, 30), tz = clamp(-hv[0] * 9, -35, 35); this.jhv[0] += ((tx - this.jh[0]) * 70 - 8 * this.jhv[0]) * h; this.jhv[1] += ((tz - this.jh[1]) * 70 - 8 * this.jhv[1]) * h; this.jh[0] += this.jhv[0] * h; this.jh[1] += this.jhv[1] * h; }
    b.belly = this.jb; b.hair = qmul(qx(clamp(this.jh[0], -20, 70) * D2R), qz(clamp(this.jh[1], -45, 45) * D2R)); b.cloth = qx(clamp(this.jh[0], -25, 25) * D2R * 0.6);
  }

  // ---------- barang di tangan
  handFrame(S) { const b = this.body, j = J['hand' + S], q = qmul(b.q, b.sol.wq[j]), p = b.world(j); return { p: add(p, qrot(q, [0, -0.085 * this.rig.s, 0])), q }; }
  hold(it, dt) {
    if (!it) return; const m = it.mesh, big = ITEMS[it.type].big;
    if (big) { // dua tangan: barang memanjang menjauhi bahu
      const a = this.handFrame('R').p, b = this.handFrame('L').p, c = mul(add(a, b), 0.5), sh = mul(add(this.body.world(J.armR), this.body.world(J.armL)), 0.5), Q = qmul(this.body.q, this.body.sol.wq[J.chest]), rt = qrot(Q, [1, 0, 0]); let y = norm(sub(c, sh)); const up = qrot(Q, [0, 1, 0]); y = norm(add(mul(y, 0.75), mul(up, 0.65))); const x = norm(sub(rt, mul(y, dot(rt, y)))), z = cross(x, y), q = qbasis(x, y, z), cc = add(c, mul(y, 0.06)); m.position.set(cc[0], cc[1], cc[2]); m.rotationQuaternion.set(...q);
    } else { const h = this.handFrame('R'); m.position.set(...h.p); m.rotationQuaternion.set(...h.q); }
  }
  // ---------- senjata rahasia: dipasang di tangan, bahu, atau kepala
  gear(k) {
    if (this.gk2 !== k) { for (const g of this.gr || []) g.m.dispose(); this.gk2 = k; this.gr = k ? this.props.gear(k, this.rig.s) : []; for (const g of this.gr) g.m.setEnabled(this.visible); }
    if (!k || !this.visible) return; const b = this.body, yq = [0, Math.sin(this.yaw / 2), 0, Math.cos(this.yaw / 2)];
    for (const g of this.gr) {
      let p, q;
      if (g.at === 'head') { const j = J.head; q = qmul(b.q, b.sol.wq[j]); p = b.world(j); }
      else if (g.at === 'gun') { p = this.handFrame('R').p; q = yq; }
      else if (g.at === 'bahu') { p = add(b.world(J.armR), qrot(yq, [0.02, 0.1, 0.05])); q = yq; }
      else ({ p, q } = this.handFrame(g.at));
      g.m.position.set(p[0], p[1], p[2]); g.m.rotationQuaternion.set(q[0], q[1], q[2], q[3]);
    }
  }
  equip(want) {
    for (const k in this.held) if (!want || want[k] !== this.held[k].n) { this.held[k].m.dispose(); delete this.held[k]; }
    if (!want) return;
    for (const k in want) {
      const h = this.held[k] || (this.held[k] = { n: want[k], m: this.props.make(want[k]) }); if (!h.m) continue;
      if (k === 'root') { const t = this.ct, show = this.st !== 'spc' || (t > 0.35 && t < 2.2); h.m.setEnabled(show); h.m.position.set(this.x, this.y, this.z); h.m.rotationQuaternion.set(0, Math.sin(this.yaw / 2), 0, Math.cos(this.yaw / 2)); h.m.metadata?.spin?.(Math.hypot(this.lvx, this.lvz)); }
      else { const f = this.handFrame(k); h.m.position.set(...f.p); h.m.rotationQuaternion.set(...f.q); }
    }
  }
}
export { RING_H, PAIRS, STRIKES, ENTR, ENTR_WALK, tmp };
