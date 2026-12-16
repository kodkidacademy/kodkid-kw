// Otak bot: memilih input seperti pemain sungguhan (stick + tombol), tidak curang langsung ke state.
import { RING, RING_H, ITEMS, STRIKES, SECRET } from './moves.js';
import { angDiff, clamp } from './m3.js';

const LV = [ // santai, normal, ganas
  { react: 0.55, act: 0.45, block: 0.12, kick: 3.2, rest: 0.6 },
  { react: 0.3, act: 0.7, block: 0.32, kick: 5.2, rest: 0.3 },
  { react: 0.14, act: 0.95, block: 0.6, kick: 7, rest: 0.08 },
];

export function botThink(sim, f, dt) {
  const b = (f.ai ??= { t: 0, plan: 'fight', pt: 0, tgt: -1, mash: 0, blk: 0, wob: 0 }), L = LV[f.level] || LV[1], I = f.in, R = sim.rnd;
  b.t -= dt; b.pt -= dt; b.blk -= dt; I.block = b.blk > 0;
  if (!f.alive) return;
  // menghentak tombol saat di-pin / terkapar
  if (f.st === 'pinned' || f.st === 'down') { b.mash += dt * L.kick * (0.6 + R() * 0.8); if (b.mash > 1) { b.mash = 0; f.press.push('a'); } I.x = I.z = 0; return; }
  if (f.st === 'lock') {
    if (f.mv === 'v') { if (f.t > 0.25 && f.ctr > 0 && R() < L.block * dt * 2.5) f.press.push('b'); return; }
    if (b.t > 0) return; b.t = L.react + R() * 0.35; const r = R();
    if (r < 0.2) f.press.push('a'); else { const a = f.yaw + (r < 0.5 ? 0 : r < 0.72 ? Math.PI : r < 0.85 ? Math.PI / 2 : 0); if (r < 0.85) { I.x = Math.sin(a); I.z = Math.cos(a); } else I.x = I.z = 0; f.press.push('g'); } return;
  }
  if (f.st === 'corner' && f.mv === 'top') { if (f.t > 0.35) f.press.push('a'); return; }
  if (f.st !== 'free' && f.st !== 'block') return;

  const go = (x, z, run) => { const dx = x - f.x, dz = z - f.z, l = Math.hypot(dx, dz) || 1; I.x = dx / l; I.z = dz / l; I.run = !!run && l > 1.8; return l; };
  // pilih sasaran
  let T = sim.f[b.tgt]; if (!T || !sim.foe(f, T) || b.pt <= 0) {
    let best = null, bs = 1e9; for (const o of sim.f) if (sim.foe(f, o)) { const s = sim.dist(f, o) + (o.zone !== f.zone ? 4 : 0) + R() * 2.5 + (o.hp / o.max) * 1.2; if (s < bs) { bs = s; best = o; } }
    T = best; b.tgt = T ? T.i : -1; b.pt = 2.5 + R() * 3; const r = R();
    b.plan = !f.item && !f.sw && r < 0.24 ? 'item' : r < 0.36 && T && T.st === 'down' ? 'dive' : 'fight'; b.side = R() < 0.5 ? -1 : 1;
    if (sim.crate && !f.sw && R() < 0.35 + f.level * 0.2) b.plan = 'crate';
  }
  if (b.plan === 'crate') { // rebut kotak kayu di tengah ring
    const c = sim.crate; if (!c || f.sw) b.plan = 'fight';
    else if (c.st === 'rest' || c.y < RING_H + 2.5) {
      if (!f.zone) { const ax = Math.abs(f.x) > Math.abs(f.z); go(ax ? Math.sign(f.x || 1) * 3.4 : clamp(f.x, -1.8, 1.8), ax ? clamp(f.z, -1.8, 1.8) : Math.sign(f.z || 1) * 3.4, true); if (b.t <= 0 && Math.max(Math.abs(f.x), Math.abs(f.z)) < RING + 1.15) { b.t = 0.5; f.press.push('u'); } return; }
      if (go(c.x, c.z, true) < 0.95 && c.st === 'rest' && b.t <= 0) { b.t = 0.35; f.press.push('u'); } return; }
  }
  if (!T) { I.x = I.z = 0; return; }
  const edge = () => { const ax = Math.abs(T.x) > Math.abs(T.z), m = f.zone ? RING : RING + 0.9; return ax ? [Math.sign(T.x || 1) * m, Math.max(-2, Math.min(2, T.z))] : [Math.max(-2, Math.min(2, T.x)), Math.sign(T.z || 1) * m]; };

  if (T.zone !== f.zone && T.st !== 'over') { // susul lawan keluar/masuk ring
    const m = Math.max(Math.abs(f.x), Math.abs(f.z)); let px, pz;
    if (f.zone) [px, pz] = edge(); else if (Math.abs(f.x) > Math.abs(f.z)) { px = Math.sign(f.x) * 3.4; pz = Math.max(-1.8, Math.min(1.8, f.z)); } else { px = Math.max(-1.8, Math.min(1.8, f.x)); pz = Math.sign(f.z) * 3.4; }
    go(px, pz, false); if ((f.zone ? m > RING - 0.6 : m < RING + 1.15) && b.t <= 0) { b.t = 0.5; f.press.push('u'); } return;
  }
  if (b.plan === 'item' && !f.item) {
    let it = null, bd = 4.5; for (const q of sim.items) if (q.st === 'rest' && q.zone === f.zone) { const d = Math.hypot(q.x - f.x, q.z - f.z); if (d < bd) { bd = d; it = q; } }
    if (!it) b.plan = 'fight'; else { if (go(it.x, it.z, bd > 2) < 0.9 && b.t <= 0) { b.t = 0.4; f.press.push('u'); b.plan = 'fight'; } return; }
  }
  if (b.plan === 'dive' && f.zone && T.st === 'down' && !f.item) {
    const cx = Math.sign(f.x || 1) * 2.6, cz = Math.sign(f.z || 1) * 2.6; if (go(cx, cz, true) < 0.6 && b.t <= 0) { b.t = 0.6; f.press.push('u'); b.plan = 'fight'; } return;
  }
  const d = sim.dist(f, T), down = T.st === 'down', threat = sim.f.find((o) => sim.foe(f, o) && o.st === 'strike' && o.t < STRIKES[o.mv].hit && sim.dist(f, o) < 1.7);
  if (threat && b.blk <= 0 && !f.item && R() < L.block * dt * 9) { b.blk = 0.35 + R() * 0.3; I.block = true; I.x = I.z = 0; return; }

  const gun = f.sw && SECRET[f.sw.k].shot;
  if (gun && !down) {
    const a = Math.atan2(T.x - f.x, T.z - f.z), off = Math.abs(angDiff(a, f.yaw)); b.wob += dt;
    if (d < 2.6) { I.x = -Math.sin(a); I.z = -Math.cos(a); I.run = false; } else if (d > 6.5) { I.x = Math.sin(a); I.z = Math.cos(a); I.run = d > 8; } else { I.x = Math.cos(a) * b.side * 0.6; I.z = -Math.sin(a) * b.side * 0.6; I.run = false; }
    if (b.t <= 0 && d < 9 && off < 0.9 && f.sw.cd <= 0) { f.press.push('a'); b.t = L.react + R() * 0.4; }
    return;
  }
  // gerak mendekat, sedikit memutar supaya tidak lurus seperti robot
  b.wob += dt; const want = down ? 0.75 : f.item ? 1.15 : 0.95;
  if (d > want) { const a = Math.atan2(T.x - f.x, T.z - f.z) + (d < 3 && !down ? b.side * 0.45 * Math.sin(b.wob * 1.3) : 0); I.x = Math.sin(a); I.z = Math.cos(a); I.run = d > 2.6 && f.sta > 30; } else { I.run = false; const s = Math.sin(b.wob * 2.1) > 0.6 && !down ? 0.5 : 0; I.x = Math.cos(f.yaw) * s * b.side; I.z = -Math.sin(f.yaw) * s * b.side; }
  if (f.zone === 0 && d > 2.2 && Math.abs(Math.atan2(T.x, T.z) - Math.atan2(f.x, f.z)) > 0.9) { const a = Math.atan2(f.x, f.z) + Math.sign(angDiff(Math.atan2(T.x, T.z), Math.atan2(f.x, f.z))) * 0.45; go(Math.sin(a) * 6.4, Math.cos(a) * 6.4, true); }
  if (b.t > 0) return;
  if (f.met >= 100 && d < (['tentara', 'gojek', 'bakso', 'ketoprak', 'polisi', 'laba', 'kalong', 'besi', 'ijo', 'preman', 'parkir', 'petani', 'sultan', 'kost'].includes(f.char) ? 4.5 : 1.8) && !down && R() < 0.7) { f.press.push('s'); b.t = 1; return; }
  const run = Math.hypot(f.vx, f.vz) > 3.1; if (run && d < 1.7 && !down && Math.abs(angDiff(Math.atan2(T.x - f.x, T.z - f.z), f.yaw)) < 0.6) { f.press.push(R() < 0.75 ? 'a' : 'g'); b.t = L.react; return; }
  if (d > 1.45) { if (d > 4 && f.met < 100 && R() < 0.02) { f.press.push('t'); b.t = 1.5; } else if (f.item && d > 2 && d < 4 && R() < 0.06) { f.press.push('g'); b.t = 0.8; } return; }
  b.t = L.react + R() * (L.rest + 0.25); if (R() > L.act) return;
  if (down) { if (!f.item && f.zone && T.hp < T.max * (0.55 - f.level * 0.05) && R() < 0.75) f.press.push('u'); else f.press.push(R() < 0.7 ? 'a' : 'g'); return; }
  if (f.item) { f.press.push('a'); return; }
  f.press.push(R() < (T.st === 'dizzy' || T.st === 'greed' ? 0.8 : 0.36) ? 'g' : 'a'); if (R() < 0.5) b.t *= 0.5;
}
export { RING_H, ITEMS };
