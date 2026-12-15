// Simulasi pertandingan (otoritatif, dijalankan server 30x per detik).
import { CHAR } from './characters.js';
import { STRIKES, PAIRS, SPECIALS, ITEMS, DUR, ENTR, RING, APRON, RING_H, BARRIER, RADIUS, LOCK_D } from './moves.js';
import { clamp, angDiff, D2R } from './m3.js';

const ROPE = RING - 0.3;         // batas pusat badan di dalam ring
const OUT_IN = APRON + 0.4, OUT_MAX = BARRIER - 0.4;
const START = [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]];
const FREE = new Set(['free', 'block']);
const AIR = new Set(['over', 'climb', 'corner', 'dive', 'spc']);
const LYING = new Set(['down', 'pinned']);
const SAFE = new Set(['mva', 'mvv', 'out', 'gone', 'over', 'climb', 'win', 'lose', 'getup', 'entr']);

export class Sim {
  constructor({ mode, endless, time, players, rnd = Math.random }) {
    this.mode = mode; this.endless = !!endless; this.rnd = rnd; this.limit = endless ? 0 : time; this.clock = this.limit; this.time = 0;
    this.phase = 'entrance'; this.pt = 0; this.idx = 0; this.ev = []; this.items = []; this.balls = []; this.puddles = []; this.nid = 1; this.result = null;
    this.f = players.map((p, i) => {
      const c = CHAR[p.char], [x, z] = START[i];
      return { i, char: p.char, c, name: p.name, bot: !!p.bot, level: p.level ?? 1, team: mode === 'tag' ? p.team : i, x, y: RING_H, z, yaw: Math.atan2(-x, -z), vx: 0, vz: 0, zone: 1,
        st: 'entr', t: 0, mv: '', p: -1, role: 0, sq: 0, tp: 0, hp: c.hp, max: c.hp, sta: 100, met: 20, item: null, alive: true, inv: 0, face: 'u', combo: 0, comboT: 0, stun: 0, dur: 0,
        fx: { burn: 0, conf: 0, slip: 0, pois: 0 }, lastHit: 9, done: {}, kick: 0, need: 0, in: { x: 0, z: 0, run: false, block: false }, press: [], stat: { dmg: 0, pins: 0, kos: 0, place: 0 }, outT: 0, by: -1 };
    });
    this.spawnItems();
  }

  // ---------- utilitas
  emit(type, ...a) { this.ev.push([type, ...a]); }
  foe(a, b) { return a !== b && b.alive && b.st !== 'gone' && (this.mode === 'rumble' || a.team !== b.team); }
  set(f, st, mv = '', dur = 0) { f.st = st; f.mv = mv; f.t = 0; f.dur = dur; f.sq++; f.done = {}; if (!AIR.has(st)) f.y = f.zone ? RING_H : 0; }
  once(f, k) { if (f.done[k]) return false; f.done[k] = 1; return true; }
  tele(f, x, z, yaw) { f.x = x; f.z = z; f.yaw = yaw; f.vx = f.vz = 0; f.tp++; }
  dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
  nearest(f, ok, max = 99) { let best = null, bd = max; for (const o of this.f) if (this.foe(f, o) && o.zone === f.zone && (!ok || ok(o))) { const d = this.dist(f, o); if (d < bd) { bd = d; best = o; } } return best; }
  facing(f, o, deg) { return Math.abs(angDiff(Math.atan2(o.x - f.x, o.z - f.z), f.yaw)) < deg * D2R; }
  look(f, o) { f.yaw = Math.atan2(o.x - f.x, o.z - f.z); }
  valid(x, z, zone) { const m = Math.max(Math.abs(x), Math.abs(z)); return zone ? m < ROPE + 0.05 : m > OUT_IN && m < OUT_MAX + 0.1; }
  bounds(f) {
    if (f.zone) { const hx = Math.abs(f.x) > ROPE, hz = Math.abs(f.z) > ROPE; f.x = clamp(f.x, -ROPE, ROPE); f.z = clamp(f.z, -ROPE, ROPE); return hx ? [Math.sign(f.x), 0] : hz ? [0, Math.sign(f.z)] : null; }
    f.x = clamp(f.x, -OUT_MAX, OUT_MAX); f.z = clamp(f.z, -OUT_MAX, OUT_MAX);
    if (Math.max(Math.abs(f.x), Math.abs(f.z)) < OUT_IN) { if (Math.abs(f.x) > Math.abs(f.z)) f.x = Math.sign(f.x || 1) * OUT_IN; else f.z = Math.sign(f.z || 1) * OUT_IN; }
    return null;
  }
  spawnItems() {
    const put = (type, x, z, zone, yaw = this.rnd() * 6) => this.items.push({ id: this.nid++, type, x, y: zone ? RING_H : 0, z, zone, yaw, st: 'rest', by: -1, uses: ITEMS[type].uses, vx: 0, vy: 0, vz: 0, t: 0 });
    put('kursi', 0.2, 1.7, 1, 0.4); put('kursi', -4.9, 0.6, 0, 1.6); put('meja', 4.9, -0.4, 0, 1.57); put('meja', 0.6, -2.0, 1, 0.1);
    put('gas', -4.4, -4.2, 0); put('panci', 4.4, 4.3, 0); put('bambu', 4.6, -4.5, 0); put('tv', -1.5, 4.8, 0); put('panci', -2.0, 0.2, 1);
  }
  drop(f, push = 1) {
    const it = f.item; if (!it) return; f.item = null; it.by = -1; it.st = 'air'; it.zone = f.zone; it.x = f.x; it.z = f.z; it.y = f.y + 0.9; it.vx = Math.sin(f.yaw + 1.4) * push; it.vz = Math.cos(f.yaw + 1.4) * push; it.vy = 1; it.own = -1; it.yaw = f.yaw;
  }
  breakItem(it) { it.st = 'gone'; it.t = 0; it.by = -1; for (const f of this.f) if (f.item === it) f.item = null; this.emit('break', it.x, it.y + 0.5, it.z, it.type); }
  release(f) { // lepaskan pasangan bila salah satu terganggu
    const o = this.f[f.p]; f.p = -1; if (!o || o.p !== f.i) return; o.p = -1;
    if (o.st === 'pinned') { this.set(o, 'down', '', 0.7); } else if (['lock', 'mvv', 'mva', 'pin'].includes(o.st)) this.set(o, 'free');
  }

  // ---------- kerusakan & reaksi
  hurt(a, v, dmg) {
    dmg *= 0.6; dmg *= a ? a.c.power * (a.sta < 12 ? 0.75 : 1) : 1; dmg = Math.min(dmg, Math.max(0, v.hp));
    v.hp -= dmg; v.lastHit = 0; v.met = Math.min(100, v.met + dmg * 0.7);
    if (a) { a.stat.dmg += dmg; a.met = Math.min(100, a.met + dmg * 1.15 + 1); v.by = a.i; }
    if (this.endless && v.hp < 1) v.hp = 1;
    return dmg;
  }
  strike(a, v, dmg, r, at, power = 1) { // hasil: kena / ditangkis
    if (v.inv > 0 || SAFE.has(v.st) || v.st === 'gone') return false;
    const ang = Math.atan2(v.x - a.x, v.z - a.z), behind = Math.abs(angDiff(ang, v.yaw)) < 1.2;
    if (v.st === 'block' && !behind && r !== 'down') {
      const perfect = v.t < 0.22; this.emit('blocked', v.x, v.y + 1.2, v.z, perfect ? 1 : 0);
      if (perfect) { v.met = Math.min(100, v.met + 8); if (a.st === 'strike') this.set(a, 'hit', 'gut', DUR.heavy); return true; }
      this.hurt(a, v, dmg * 0.2); v.vx += Math.sin(ang) * 1.6; v.vz += Math.cos(ang) * 1.6; v.sta -= dmg * 2; if (v.sta <= 0) { v.sta = 20; this.set(v, 'dizzy', '', 1.4); } return true;
    }
    const heavyKO = !this.endless && v.hp <= 0.5 && dmg >= 9;
    const got = this.hurt(a, v, dmg); this.emit('hit', v.x, v.y + (LYING.has(v.st) ? 0.3 : at === 'gut' ? 1.05 : 1.5), v.z, r, at, Math.round(got), v.i, a.i);
    if (heavyKO) return this.ko(v, a), true;
    if (LYING.has(v.st)) { if (v.st === 'pinned') this.release(v); v.sq++; v.mv = 'jolt'; v.t = Math.max(0, v.t - 0.35); v.st = 'down'; return true; }
    if (v.st === 'spc' && r === 'light') return true; // kebal pukulan ringan saat jurus spesial
    if (v.p >= 0) { if (v.st === 'lock' && r === 'light') { v.stun += dmg; return true; } this.release(v); }
    v.stun += dmg * (r === 'light' ? 1.5 : 1);
    if (r === 'launch' || (r === 'heavy' && (v.hp < v.max * 0.35 || v.stun > 26))) this.knock(v, ang, (r === 'launch' ? 4.6 : 2.8) * power, behind);
    else if (v.stun > 30) { v.stun = 0; this.set(v, 'dizzy', '', 1.7); if (v.item) this.drop(v); }
    else { v.vx = Math.sin(ang) * (r === 'heavy' ? 2.6 : 1.3); v.vz = Math.cos(ang) * (r === 'heavy' ? 2.6 : 1.3); this.set(v, 'hit', behind ? 'back' : at, r === 'heavy' ? DUR.heavy : DUR.hit); if (r === 'heavy' && v.item) this.drop(v); }
    return true;
  }
  knock(v, ang, sp, behind) {
    if (v.item) this.drop(v, 2); if (v.p >= 0) this.release(v);
    v.vx = Math.sin(ang) * sp; v.vz = Math.cos(ang) * sp; v.yaw = behind ? ang : ang + Math.PI; v.face = behind ? 'd' : 'u'; v.stun = 0;
    this.set(v, 'fall', behind ? 'front' : 'back', DUR.fall);
  }
  lay(v, extra = 0) { const low = 1 - v.hp / v.max; this.set(v, 'down', '', 1.1 + low * 2.0 + extra); }
  ko(v, a) {
    if (!v.alive) return; a && a.stat.kos++; this.emit('ko', v.i, a ? a.i : -1); this.eliminate(v, a, 'KO');
  }
  eliminate(v, a, how) {
    if (v.p >= 0) this.release(v); v.alive = false; v.outT = 0; v.stat.place = this.f.filter((o) => o.alive).length + 1; if (v.item) this.drop(v);
    if (!LYING.has(v.st) && v.st !== 'fall') { v.face = 'u'; this.set(v, 'fall', 'back', DUR.fall); } else if (v.st !== 'fall') this.set(v, 'out');
    this.emit('elim', v.i, a ? a.i : -1, how);
    if (this.mode === 'tag') return this.finish(this.f.filter((o) => o.team !== v.team), how);
    const left = this.f.filter((o) => o.alive); if (left.length <= 1) this.finish(left, how);
  }
  finish(winners, how) {
    if (this.phase !== 'fight') return; this.phase = 'end'; this.pt = 0; this.result = { winners: winners.map((w) => w.i), how };
    for (const w of winners) if (!w.stat.place || this.mode === 'tag') w.stat.place = 1;
    if (this.mode === 'tag') for (const f of this.f) if (!winners.includes(f)) f.stat.place = 2;
    this.emit('bell', 3); this.emit('win', ...this.result.winners);
  }

  // ---------- langkah utama
  step(dt) {
    this.ev.length = 0; this.pt += dt; this.time += dt;
    if (this.phase === 'entrance') {
      if (this.pt > ENTR.dur) { this.pt = 0; this.idx++; }
      if (this.idx >= this.f.length) { this.phase = 'ready'; this.pt = 0; this.f.forEach((f) => { f.tp++; this.set(f, 'free'); }); }
      return;
    }
    if (this.phase === 'ready') { if (this.pt > 2.2) { this.phase = 'fight'; this.pt = 0; this.emit('bell', 1); } for (const f of this.f) { f.press.length = 0; f.t += dt; } return; }
    if (this.phase === 'fight' && this.limit) {
      this.clock -= dt;
      if (this.clock <= 0) { this.clock = 0; const score = (f) => (f.alive ? f.hp / f.max : 0); let win;
        if (this.mode === 'tag') { const s = [0, 1].map((t) => this.f.filter((f) => f.team === t).reduce((a, f) => a + score(f), 0)); win = this.f.filter((f) => f.team === (s[0] >= s[1] ? 0 : 1)); }
        else { const o = this.f.filter((f) => f.alive).sort((a, b) => score(b) - score(a)); o.forEach((f, i) => { f.stat.place = i + 1; }); win = o.slice(0, 1); }
        this.finish(win, 'WAKTU HABIS'); }
    }
    for (const f of this.f) this.tick(f, dt);
    this.separate(); this.stairs(); this.tickItems(dt); this.tickBalls(dt);
    for (const p of this.puddles) p.t -= dt; this.puddles = this.puddles.filter((p) => p.t > 0);
    if (this.phase === 'end') for (const i of this.result.winners) { const w = this.f[i]; if (w.st === 'free' && this.pt > 0.6) { w.vx = w.vz = 0; if (w.item) this.drop(w); w.yaw = Math.PI; this.set(w, 'win'); } }
  }

  tick(f, dt) {
    f.t += dt; f.inv = Math.max(0, f.inv - dt); f.lastHit += dt; f.comboT -= dt; if (f.comboT <= 0) f.combo = 0;
    f.stun = Math.max(0, f.stun - 7 * dt);
    if (f.st === 'gone') return;
    if (f.alive) {
      const x = f.fx; x.slip = Math.max(0, x.slip - dt); x.conf = Math.max(0, x.conf - dt);
      if (x.burn > 0) { x.burn -= dt; f.hp = Math.max(1, f.hp - 2.6 * dt); }
      if (x.pois > 0) { x.pois -= dt; f.hp = Math.max(1, f.hp - 2.2 * dt); }
      const run = f.st === 'free' && f.in.run && Math.hypot(f.vx, f.vz) > 2.4;
      f.sta = clamp(f.sta + (run ? -13 : f.st === 'free' ? 15 : 7) * dt, 0, 100);
      if (this.endless) { if (f.lastHit > 3) f.hp = Math.min(f.max, f.hp + 9 * dt); } else if (f.lastHit > 6) f.hp = Math.min(f.max * 0.5 > f.hp ? f.max * 0.5 : f.hp, f.hp + 0.8 * dt);
    }
    const can = this.phase === 'fight' && f.alive, press = can ? f.press.splice(0) : (f.press.length = 0, []);
    const h = this['st_' + f.st]; if (h) h.call(this, f, dt, press);
  }
  slide(f, dt, fr) { const k = Math.exp(-fr * dt); f.x += f.vx * dt; f.z += f.vz * dt; f.vx *= k; f.vz *= k; return this.bounds(f); }
  input(f) { let { x, z } = f.in; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } if (f.fx.conf > 0) { x = -x; z = -z; } return [x, z, Math.min(l, 1)]; }

  st_free(f, dt, press) {
    const ok = this.phase === 'fight' && f.alive, [ix, iz, il] = ok ? this.input(f) : [0, 0, 0];
    const run = f.in.run && il > 0.5 && f.sta > 4, sp = (run ? 4.5 : 1.95) * f.c.speed * (f.item ? 0.84 : 1) * (f.hp < f.max * 0.2 ? 0.9 : 1), k = 1 - Math.exp(-(run ? 6 : 11) * dt);
    f.vx += (ix * sp - f.vx) * k; f.vz += (iz * sp - f.vz) * k;
    const near = this.nearest(f, null, 2.7), v = Math.hypot(f.vx, f.vz); let want = null;
    if (near && !run) want = Math.atan2(near.x - f.x, near.z - f.z); else if (il > 0.15) want = Math.atan2(ix, iz);
    if (want !== null) f.yaw += clamp(angDiff(want, f.yaw), -(run ? 7 : 9) * dt, (run ? 7 : 9) * dt);
    f.x += f.vx * dt; f.z += f.vz * dt; const wall = this.bounds(f);
    if (wall && run && v > 3 && f.zone && f.vx * wall[0] + f.vz * wall[1] > 2.4) { this.rebound(f, wall, false); return; }
    if (v > 1.2 && f.fx.slip <= 0) for (const p of this.puddles) if (p.by !== f.i && p.zone === f.zone && Math.hypot(p.x - f.x, p.z - f.z) < p.r) { f.fx.slip = 3; this.hurt(this.f[p.by], f, 3); this.knock(f, Math.atan2(f.vx, f.vz) + Math.PI, -1.8, false); this.emit('slip', f.x, f.y, f.z); return; }
    if (!ok) return;
    if (f.in.block && !f.item) { this.set(f, 'block'); return; }
    for (const p of press) if (this.act(f, p, v)) break;
  }
  act(f, p, v) {
    const running = v > 3.1;
    if (p === 'a') {
      const down = this.nearest(f, (o) => LYING.has(o.st), 1.45), up = this.nearest(f, (o) => !LYING.has(o.st) && o.st !== 'fall', 1.6); let mv;
      if (f.item) mv = ITEMS[f.item.type].big ? 'wsmash' : 'wswing';
      else if (running) mv = f.c.speed >= 1 && this.rnd() < 0.55 ? 'dkick' : 'line';
      else if (down && (!up || this.dist(f, down) < this.dist(f, up))) mv = this.rnd() < 0.35 ? 'elbow' : 'stomp';
      else { mv = [['jab', 'hook', 'upper'], ['jab', 'hook', 'kick'], ['hook', 'kick', 'upper']][f.i % 3][f.combo % 3]; f.combo++; f.comboT = 1.0; }
      const t = down && ['stomp', 'elbow'].includes(mv) ? down : up || this.nearest(f, null, 2.4); if (t && (running ? this.facing(f, t, 60) : true)) this.look(f, t);
      f.sta = Math.max(0, f.sta - (mv === 'jab' ? 2 : 5)); this.set(f, 'strike', mv, STRIKES[mv].dur); this.emit('whoosh', f.x, f.y + 1.2, f.z, mv); return true;
    }
    if (p === 'g') {
      if (f.item) { this.set(f, 'throw', f.item.type, DUR.throw); return true; }
      const t = this.nearest(f, (o) => ['free', 'block', 'dizzy', 'hit', 'down', 'strike', 'greed', 'freeze'].includes(o.st) && o.inv <= 0 && o.p < 0, 1.5);
      if (t && this.facing(f, t, 75)) { this.grab(f, t); return true; }
      this.set(f, 'miss', '', DUR.miss); f.vx = Math.sin(f.yaw) * 2; f.vz = Math.cos(f.yaw) * 2; return true;
    }
    if (p === 's') { if (f.met < 100) { this.emit('deny', f.i); return false; } if (f.item) this.drop(f); f.met = 0; const t = this.nearest(f, null, 7); if (t) this.look(f, t); this.set(f, 'spc', f.char, SPECIALS[f.char].dur); this.emit('spc', f.i); return true; }
    if (p === 't') { this.set(f, 'taunt', '', DUR.taunt); f.vx = f.vz = 0; this.emit('taunt', f.i); return true; }
    if (p === 'u') return this.use(f);
    return false;
  }
  use(f) {
    const down = this.nearest(f, (o) => o.st === 'down' && o.p < 0, 1.5);
    if (down && f.zone && !f.item) { this.pin(f, down); return true; }
    if (!f.item) { let best = null, bd = 1.15; for (const it of this.items) if (it.st === 'rest' && it.zone === f.zone) { const d = Math.hypot(it.x - f.x, it.z - f.z); if (d < bd) { bd = d; best = it; } }
      if (best) { f.yaw = Math.atan2(best.x - f.x, best.z - f.z); best.st = 'held'; best.by = f.i; f.item = best; f.vx = f.vz = 0; this.set(f, 'pick', best.type, DUR.pick); this.emit('pick', f.x, f.y + 0.5, f.z); return true; } }
    const ax = Math.abs(f.x), az = Math.abs(f.z);
    if (f.zone && ax > ROPE - 0.75 && az > ROPE - 0.75 && !f.item) { // naik turnbuckle
      const sx = Math.sign(f.x), sz = Math.sign(f.z); f.from = [f.x, f.z]; f.to = [sx * (RING - 0.22), sz * (RING - 0.22)]; f.vx = f.vz = 0; f.yaw = Math.atan2(sx, sz); this.set(f, 'corner', 'up', DUR.corner); return true;
    }
    const edge = f.zone ? Math.max(ax, az) > ROPE - 0.45 : Math.max(ax, az) < OUT_IN + 0.7;
    if (edge) { // keluar / masuk ring lewat tali
      const sx = ax > az ? Math.sign(f.x) : 0, sz = ax > az ? 0 : Math.sign(f.z), lim = (v) => clamp(v, -ROPE + 0.5, ROPE - 0.5), goal = f.zone ? OUT_IN + 0.12 : ROPE - 0.25;
      f.from = [f.x, f.z]; f.to = [sx ? sx * goal : lim(f.x), sz ? sz * goal : lim(f.z)]; f.yaw = Math.atan2(f.to[0] - f.x, f.to[1] - f.z); f.vx = f.vz = 0;
      this.set(f, 'climb', f.zone ? 'out' : 'in', DUR.climb); return true;
    }
    if (f.item) { const it = f.item; f.item = null; it.by = -1; it.st = 'rest'; it.zone = f.zone; it.y = f.y; it.x = f.x + Math.sin(f.yaw) * 0.7; it.z = f.z + Math.cos(f.yaw) * 0.7; it.yaw = f.yaw; if (f.zone) { it.x = clamp(it.x, -ROPE, ROPE); it.z = clamp(it.z, -ROPE, ROPE); } this.set(f, 'pick', 'put', DUR.pick); this.emit('place', it.x, it.y, it.z, it.type); return true; }
    return false;
  }

  st_block(f, dt, press) {
    this.slide(f, dt, 8); const n = this.nearest(f, null, 3); if (n) f.yaw += clamp(angDiff(Math.atan2(n.x - f.x, n.z - f.z), f.yaw), -8 * dt, 8 * dt);
    if (!f.in.block || this.phase !== 'fight') this.set(f, 'free'); else if (press.includes('g')) { this.set(f, 'free'); this.act(f, 'g', 0); }
  }
  st_strike(f, dt) {
    const s = STRIKES[f.mv]; if (f.t < s.hit) { const c = Math.cos(f.yaw), n = Math.sin(f.yaw), t = this.nearest(f, (o) => !LYING.has(o.st), 1.0); const st = t && s.step < 3 ? 0 : s.step; f.vx = n * st; f.vz = c * st; }
    this.slide(f, dt, f.mv === 'dkick' ? 3 : 9);
    if (f.t >= s.hit && f.t < s.hit + 0.16) {
      for (const o of this.f) {
        if (!this.foe(f, o) || o.zone !== f.zone || f.done['h' + o.i]) continue; const down = LYING.has(o.st); if (down !== (s.r === 'down')) continue;
        if (this.dist(f, o) > s.range || !this.facing(f, o, s.r === 'down' ? 110 : 62)) continue;
        const w = f.item, dmg = w ? ITEMS[w.type].dmg * s.dmg : s.dmg; if (!this.strike(f, o, dmg, s.r, s.at)) continue; f.done['h' + o.i] = 1;
        if (w && this.once(f, 'w')) { this.emit('wep', o.x, o.y + 1.4, o.z, w.type); if (--w.uses <= 0) { w.x = o.x; w.y = o.y + 0.8; w.z = o.z; this.breakItem(w); } }
        if (!w && !down) break;
      }
      if (f.mv === 'elbow' && this.once(f, 'land')) this.emit('slam', f.x, f.y, f.z, 0.5);
    }
    if (f.mv === 'dkick' && f.t > 0.62 && this.once(f, 'land')) this.emit('slam', f.x, f.y, f.z, 0.45);
    if (f.t >= s.dur) this.set(f, 'free');
  }
  st_hit(f, dt) { const w = this.slide(f, dt, 6); if (f.t >= f.dur) { if (f.mv === 'freeze') f.inv = 0; this.set(f, 'free'); } return w; }
  st_miss(f, dt) { this.slide(f, dt, 6); if (f.t >= f.dur) this.set(f, 'free'); }
  st_greed(f, dt) { this.slide(f, dt, 8); if (f.t >= f.dur) this.set(f, 'free'); }
  st_freeze(f, dt) { f.vx = f.vz = 0; if (f.t >= f.dur) this.set(f, 'free'); }
  st_taunt(f, dt, press) { f.met = Math.min(100, f.met + 9 * dt); if (f.t >= f.dur || (f.t > 0.4 && (press.length || Math.hypot(f.in.x, f.in.z) > 0.5))) this.set(f, 'free'); }
  st_dizzy(f, dt) { this.slide(f, dt, 4); if (f.t >= f.dur) this.set(f, 'free'); }
  st_pick(f) { if (f.t >= f.dur) this.set(f, 'free'); }
  st_throw(f, dt) {
    this.slide(f, dt, 8);
    if (f.t > 0.22 && f.item && this.once(f, 't')) { const it = f.item; f.item = null; it.by = -1; it.own = f.i; it.st = 'air'; it.zone = f.zone; it.x = f.x + Math.sin(f.yaw) * 0.5; it.z = f.z + Math.cos(f.yaw) * 0.5; it.y = f.y + 1.4; it.vx = Math.sin(f.yaw) * 8.5; it.vz = Math.cos(f.yaw) * 8.5; it.vy = 1.6; it.t = 0; this.emit('whoosh', it.x, it.y, it.z, 'throw'); }
    if (f.t >= f.dur) this.set(f, 'free');
  }
  st_fall(f, dt) {
    const sp = Math.hypot(f.vx, f.vz), low = f.hp < f.max * 0.55, wall = this.slide(f, dt, f.t > 0.45 ? 7 : 1.4);
    if (wall && f.zone && sp > 3.4 && low && f.t < 0.45) { // terlempar melewati tali atas
      const lim = (v) => clamp(v, -ROPE + 0.4, ROPE - 0.4); f.from = [f.x, f.z]; f.to = [wall[0] ? wall[0] * (OUT_IN + 0.75) : lim(f.x), wall[1] ? wall[1] * (OUT_IN + 0.75) : lim(f.z)];
      f.yaw = Math.atan2(-wall[0], -wall[1]); f.face = 'u'; this.set(f, 'over', '', DUR.over); this.emit('over', f.i); return;
    }
    if (f.t > 0.4 && this.once(f, 'land')) this.emit('slam', f.x, f.y, f.z, 0.4);
    if (f.t >= f.dur) { if (f.alive) this.lay(f); else this.set(f, 'out'); }
  }
  st_over(f) { const t = clamp(f.t / f.dur, 0, 1); this.path(f, t); f.y = RING_H * (1 - t * t * t) + Math.sin(Math.PI * Math.min(1, t * 1.25)) * 0.55 * (t < 0.8 ? 1 : 0); if (t >= 1) { f.zone = 0; f.y = 0; this.hurt(this.f[f.by], f, 8); this.emit('slam', f.x, 0, f.z, 0.9); if (f.alive) this.lay(f, 0.6); else this.set(f, 'out'); } }
  path(f, t) { f.x = f.from[0] + (f.to[0] - f.from[0]) * t; f.z = f.from[1] + (f.to[1] - f.from[1]) * t; }
  st_climb(f) {
    const t = clamp(f.t / f.dur, 0, 1), out = f.mv === 'out'; this.path(f, t * t * (3 - 2 * t)); const k = out ? clamp((t - 0.55) / 0.35, 0, 1) : clamp(t / 0.45, 0, 1); f.y = out ? RING_H * (1 - k * k) : RING_H * (1 - (1 - k) ** 2);
    if (t >= 1) { f.zone = out ? 0 : 1; f.y = out ? 0 : RING_H; this.set(f, 'free'); }
  }
  st_corner(f, dt, press) {
    const top = RING_H + 1.12;
    if (f.mv === 'up') { const t = clamp(f.t / f.dur, 0, 1); this.path(f, clamp(t * 1.6, 0, 1)); f.y = RING_H + 1.12 * clamp((t - 0.25) / 0.75, 0, 1); if (t >= 1) { f.yaw = Math.atan2(-f.x, -f.z); this.set(f, 'corner', 'top'); } return; }
    f.y = top; const t = this.nearest(f, null, 5.2); if (t) f.yaw += clamp(angDiff(Math.atan2(t.x - f.x, t.z - f.z), f.yaw), -5 * dt, 5 * dt);
    if (press.includes('a') || press.includes('g') || press.includes('s')) {
      const d = t ? clamp(this.dist(f, t), 1.4, 4) : 2.5; f.from = [f.x, f.z]; f.to = [clamp(f.x + Math.sin(f.yaw) * d, -ROPE, ROPE), clamp(f.z + Math.cos(f.yaw) * d, -ROPE, ROPE)]; this.set(f, 'dive', '', DUR.dive); this.emit('dive', f.i); return;
    }
    if (press.includes('u') || f.t > 6) { const k = (RING - 0.8) / (RING - 0.22); f.x *= k; f.z *= k; f.y = RING_H; this.set(f, 'free'); }
  }
  st_dive(f) {
    const t = clamp(f.t / f.dur, 0, 1); this.path(f, t); f.y = RING_H + 1.12 * (1 - t) + Math.sin(Math.PI * t) * 0.85;
    if (t >= 1) { f.y = RING_H; let hit = 0; for (const o of this.f) if (this.foe(f, o) && o.zone === f.zone && this.dist(f, o) < 1.1) { const lying = LYING.has(o.st); if (this.strike(f, o, 16, lying ? 'down' : 'launch', 'gut')) { hit++; if (lying) o.dur += 0.8; } }
      this.emit('slam', f.x, f.y, f.z, 1); f.face = 'd'; if (!hit) this.hurt(null, f, 5); this.smashTable(f.x, f.z, f.zone, f); this.set(f, 'down', '', hit ? 0.5 : 1.4); }
  }
  st_down(f, dt, press) { this.slide(f, dt, 9); f.dur -= press.length * 0.09; if (f.t >= f.dur && this.phase !== 'end') this.set(f, 'getup', f.face, DUR.getup); }
  st_getup(f) { if (f.t >= f.dur) { f.inv = 0.45; this.set(f, 'free'); } }
  st_out(f, dt) { f.outT += dt; this.slide(f, dt, 9); if (f.outT > 3.5 && this.phase === 'fight') this.set(f, 'gone'); }
  st_kickout(f) { if (f.t >= f.dur) this.set(f, 'free'); }

  // ---------- cengkeraman
  grab(a, v) {
    if (v.st === 'block' && this.rnd() < 0.75) { this.emit('blocked', v.x, v.y + 1.2, v.z, 0); this.set(a, 'hit', 'gut', DUR.hit); return; }
    if (v.p >= 0) this.release(v); if (v.item) this.drop(v);
    const lift = LYING.has(v.st), behind = !lift && Math.abs(angDiff(a.yaw, v.yaw)) < 1.1; this.look(a, v); a.vx = a.vz = v.vx = v.vz = 0; a.p = v.i; v.p = a.i; a.lift = lift ? 0.45 : 0;
    if (behind) { this.pair(a, v, 'german'); return; }
    v.x = a.x + Math.sin(a.yaw) * LOCK_D; v.z = a.z + Math.cos(a.yaw) * LOCK_D; const ox = v.x, oz = v.z; this.bounds(v); a.x += v.x - ox; a.z += v.z - oz; v.yaw = a.yaw + Math.PI; if (lift) v.tp++;
    this.set(a, 'lock', 'a', 0); this.set(v, 'lock', 'v', 0); v.ctr = 1; this.emit('grab', v.x, v.y + 1.2, v.z);
  }
  st_lock(f, dt, press) {
    const o = this.f[f.p]; if (!o || o.st !== 'lock') { f.p = -1; this.set(f, 'free'); return; }
    if (f.mv === 'v') { if (press.includes('b') && f.ctr > 0 && f.t > 0.1) { f.ctr--; if (this.rnd() < (f.sta > o.sta ? 0.6 : 0.38)) { this.emit('reversal', f.i); f.met = Math.min(100, f.met + 10); this.set(f, 'lock', 'a'); this.set(o, 'lock', 'v'); o.ctr = 1; f.lift = 0; } } return; }
    if (f.t < (f.lift || 0.18)) { if (press.length) f.press.push(...press); return; }
    if (press.includes('a')) { f.knees = (f.knees || 0) + 1; f.t = 0.18; this.emit('whoosh', f.x, f.y + 1, f.z, 'knee'); this.emit('hit', o.x, o.y + 1.0, o.z, 'light', 'gut', Math.round(this.hurt(f, o, STRIKES.knee.dmg)), o.i, f.i); f.sq++; o.sq++; f.role = f.knees; if (f.knees >= 3) { f.knees = 0; this.release(f); this.set(f, 'free'); this.set(o, 'dizzy', '', 1.3); } return; }
    if (press.includes('g') || f.t > 2.2) {
      const [ix, iz, il] = this.input(f); f.knees = 0; let mv = f.c.moves[0];
      if (il > 0.4) { const d = angDiff(Math.atan2(ix, iz), f.yaw), ad = Math.abs(d); if (ad < 0.8) mv = f.c.moves[1]; else if (ad > 2.35) mv = f.c.moves[2]; else { this.whip(f, o, Math.atan2(ix, iz)); return; } }
      if (mv === 'german') { o.yaw = f.yaw; o.tp++; } this.pair(f, o, mv);
    }
  }
  whip(a, v, ang) { a.p = v.p = -1; a.yaw = ang; this.set(a, 'shove', '', DUR.shove); v.x = a.x + Math.sin(ang) * 0.6; v.z = a.z + Math.cos(ang) * 0.6; this.bounds(v); v.yaw = ang; v.n = 0; this.set(v, 'whip', '', 2.2); this.emit('whoosh', v.x, v.y + 1, v.z, 'throw'); }
  st_shove(f) { if (f.t >= f.dur) this.set(f, 'free'); }
  st_whip(f, dt) {
    f.vx = Math.sin(f.yaw) * 5; f.vz = Math.cos(f.yaw) * 5; f.x += f.vx * dt; f.z += f.vz * dt; const w = this.bounds(f);
    if (!f.zone && Math.max(Math.abs(f.x), Math.abs(f.z)) >= OUT_MAX - 0.02) { this.emit('wep', f.x, 0.9, f.z, 'kursi'); this.hurt(null, f, 8); this.knock(f, f.yaw + Math.PI, 1.5, false); return; }
    if (w && f.zone) { this.rebound(f, w, true); return; }
    if (f.t > (f.n ? 0.75 : 2)) this.set(f, 'free');
  }
  rebound(f, w, forced) { f.n = (f.n || 0) + 1; f.forced = forced; f.vx = f.vz = 0; f.out = w[0] ? Math.atan2(-w[0], clamp(-f.z * 0.12, -0.4, 0.4)) : Math.atan2(clamp(-f.x * 0.12, -0.4, 0.4), -w[1]); f.yaw = f.out; f.w = w; this.set(f, 'rebound', '', DUR.rebound); this.emit('rope', f.x, f.y, f.z, w[0], w[1]); }
  st_rebound(f) { if (f.t < f.dur) return; if (f.forced) this.set(f, 'whip', '', 1.2); else { this.set(f, 'free'); f.vx = Math.sin(f.out) * 4.8; f.vz = Math.cos(f.out) * 4.8; } }

  pair(a, v, mv) {
    const P = PAIRS[mv], d = P.back ? 0.48 : LOCK_D, off = P.back ? 0 : Math.PI; a.p = v.i; v.p = a.i; let yaw = a.yaw;
    const end = (e, y) => [a.x + Math.cos(y) * e.x + Math.sin(y) * e.z, a.z - Math.sin(y) * e.x + Math.cos(y) * e.z];
    for (let k = 0; k < 24; k++) { const y = a.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.262, ends = [P.v, P.a, { x: 0, z: d }].filter(Boolean); if (ends.every((e) => this.valid(...end(e, y), a.zone))) { yaw = y; break; } }
    a.yaw = yaw; v.x = a.x + Math.sin(yaw) * d; v.z = a.z + Math.cos(yaw) * d; v.yaw = yaw + off; a.sta = Math.max(0, a.sta - 9); a.vx = a.vz = v.vx = v.vz = 0;
    this.set(a, 'mva', mv, P.dur); this.set(v, 'mvv', mv, P.dur); this.emit('lift', a.i, v.i, mv);
  }
  st_mva(a) {
    const P = PAIRS[a.mv], v = this.f[a.p]; if (!v) { this.set(a, 'free'); return; }
    const at = (e) => [a.x + Math.cos(a.yaw) * e.x + Math.sin(a.yaw) * e.z, a.z - Math.sin(a.yaw) * e.x + Math.cos(a.yaw) * e.z];
    if (a.t >= P.hit && this.once(a, 'i')) {
      const [x, z] = at(P.v), koBefore = v.hp <= 0.5, tbl = this.smashTable(x, z, a.zone, v); const got = this.hurt(a, v, P.dmg * (tbl ? 1.6 : 1) * (a.zone ? 1 : 1.2)); this.emit('slam', x, a.y, z, 1); this.emit('hit', x, a.y + 0.3, z, 'slam', 'body', Math.round(got), v.i, a.i); if (koBefore && !this.endless) v.ko = a.i;
    }
    if (a.t >= P.dur) {
      const [vx, vz] = at(P.v), yaw = a.yaw; v.face = P.v.face; this.tele(v, vx, vz, yaw + P.v.yaw * D2R); a.p = v.p = -1; this.bounds(v); this.lay(v, 0.5);
      if (P.a) { const [ax, az] = at(P.a); a.face = P.a.face; this.tele(a, ax, az, yaw + P.a.yaw * D2R); this.bounds(a); this.set(a, 'down', '', 0.35); } else this.set(a, 'free');
      if (v.ko !== undefined) { const k = v.ko; delete v.ko; this.ko(v, this.f[k]); }
    }
  }
  st_mvv(f) { const o = this.f[f.p]; if (!o || (o.st !== 'mva' && f.t > 0.1)) { f.p = -1; this.set(f, 'free'); } }
  smashTable(x, z, zone, v) { for (const it of this.items) if (it.type === 'meja' && it.st === 'rest' && it.zone === zone && Math.hypot(it.x - x, it.z - z) < 1.05) { this.breakItem(it); this.emit('table', v.i); return true; } return false; }

  // ---------- pin
  pin(a, v) {
    a.p = v.i; v.p = a.i; const s = Math.cos(v.yaw) * (a.x - v.x) - Math.sin(v.yaw) * (a.z - v.z) > 0 ? 1 : -1, sd = v.face === 'd';
    if (sd) { v.yaw += Math.PI; v.face = 'u'; v.tp++; } const side = sd ? -s : s; // dibalik dulu supaya telentang
    a.x = v.x + Math.cos(v.yaw) * side * 0.42 - Math.sin(v.yaw) * 0.22; a.z = v.z - Math.sin(v.yaw) * side * 0.42 - Math.cos(v.yaw) * 0.22; a.yaw = v.yaw - (side * Math.PI) / 2; a.vx = a.vz = 0;
    v.kick = 0; v.need = 3 + (1 - v.hp / v.max) ** 1.4 * 17; v.cnt = 0; this.set(a, 'pin'); this.set(v, 'pinned'); this.emit('pin', a.i, v.i);
  }
  st_pin(a, dt, press) {
    const v = this.f[a.p]; if (!v || v.st !== 'pinned') { a.p = -1; this.set(a, 'free'); return; }
    if (a.t > 0.6 && press.includes('u')) { this.release(a); this.set(a, 'free'); return; }
    const n = Math.floor((a.t - 0.25) / 0.85); if (n > v.cnt && n <= 3) { v.cnt = n; this.emit('count', n, v.x, v.y, v.z, v.i); if (n === 3) this.pinned(a, v); }
  }
  st_pinned(v, dt, press) {
    v.kick += press.length; const a = this.f[v.p]; if (!a || a.st !== 'pin') { v.p = -1; this.lay(v, -0.6); return; }
    if (v.kick >= v.need && v.t > 0.5) { this.emit('kickout', v.i, v.cnt); v.p = a.p = -1; v.inv = 0.8; v.met = Math.min(100, v.met + 12); this.set(v, 'getup', 'u', DUR.getup); a.vx = -Math.sin(a.yaw) * 2; a.vz = -Math.cos(a.yaw) * 2; this.set(a, 'kickout', '', DUR.kickout); }
  }
  pinned(a, v) { a.stat.pins++; this.emit('pinwin', a.i, v.i); this.release(a); this.set(a, 'free'); if (this.endless) { v.hp = v.max; this.lay(v, 0.5); } else this.eliminate(v, a, 'PIN'); }

  // ---------- jurus spesial
  area(f, r, deg, fn) { for (const o of this.f) if (this.foe(f, o) && o.zone === f.zone && !SAFE.has(o.st) && this.dist(f, o) < r && this.facing(f, o, deg)) fn(o); }
  st_spc(f, dt) {
    const t = f.t, go = (v) => { f.vx = Math.sin(f.yaw) * v; f.vz = Math.cos(f.yaw) * v; f.x += f.vx * dt; f.z += f.vz * dt; return this.bounds(f); };
    const aim = (r) => { const o = this.nearest(f, (q) => !LYING.has(q.st), 7) || this.nearest(f, null, 7); if (o) f.yaw += clamp(angDiff(Math.atan2(o.x - f.x, o.z - f.z), f.yaw), -r * dt, r * dt); return o; };
    const ram = (r, dmg, p, all) => { let n = 0; this.area(f, r, 85, (o) => { if (f.done['o' + o.i]) return; f.done['o' + o.i] = 1; if (this.strike(f, o, dmg, LYING.has(o.st) ? 'down' : 'launch', 'gut', p)) n++; }); return n && !all; };
    switch (f.mv) {
      case 'polisi':
        if (t > 0.45 && this.once(f, 'w')) { this.emit('whistle', f.i); this.area(f, 5.5, 181, (o) => { if (!LYING.has(o.st) && o.st !== 'fall') { if (o.p >= 0) this.release(o); this.set(o, 'freeze', '', DUR.freeze); } }); }
        if (t > 0.45 && t < 1.0) aim(9); if (t > 1.0 && t < 1.75 && !f.done.hit) { go(6.4); if (ram(1.05, 22, 1.2)) { f.done.hit = 1; this.emit('belly', f.x, f.y + 1, f.z); } } break;
      case 'tentara': if (t < 0.45) aim(9); else if (t < 1.35 && !f.done.hit) { const w = go(7.6); if (ram(1.0, 25, 1.15)) f.done.hit = 1; if (w) f.done.hit = 1; } else this.slide(f, dt, 5); break;
      case 'dokter': if (t < 0.5) { const o = aim(9); if (o && this.dist(f, o) > 0.95) go(4.2); } if (t > 0.6 && this.once(f, 'j')) { let n = 0; this.area(f, 1.5, 70, (o) => { if (n++) return; this.strike(f, o, 10, 'light', 'gut'); o.fx.conf = 6; o.fx.pois = 6; this.emit('inject', o.i); if (o.st === 'hit' || o.st === 'free') this.set(o, 'dizzy', '', 1.9); }); } break;
      case 'koruptor': if (t < 0.45) aim(9); if (t > 0.5 && this.once(f, 'm')) { f.hp = Math.min(f.max, f.hp + 18); this.emit('money', f.i); this.area(f, 3.6, 80, (o) => { this.hurt(f, o, 5); if (LYING.has(o.st) || o.st === 'fall') return; if (o.p >= 0) this.release(o); if (o.item) this.drop(o); this.set(o, 'greed', '', DUR.greed); }); } break;
      case 'bakso': aim(6); for (const [k, at] of [0.4, 0.75, 1.1].entries()) if (t > at && this.once(f, 'b' + k)) { const o = this.nearest(f, null, 9); this.balls.push({ id: this.nid++, by: f.i, to: o ? o.i : -1, x: f.x + Math.sin(f.yaw) * 0.6, y: f.y + 1.3, z: f.z + Math.cos(f.yaw) * 0.6, yaw: f.yaw, t: 0, zone: f.zone, last: k === 2 }); this.emit('whoosh', f.x, f.y + 1.3, f.z, 'ball'); } break;
      case 'nasgor': if (t > 0.3 && t < 1.35) { if (this.once(f, 'f')) this.emit('fire', f.i); const o = aim(3); if (o && this.dist(f, o) > 0.8) go(1.7); this.area(f, 1.75, 181, (q) => { if (f.done['o' + q.i]) return; f.done['o' + q.i] = 1; if (this.strike(f, q, 17, LYING.has(q.st) ? 'down' : 'launch', 'side', 1)) q.fx.burn = 4; }); } break;
      case 'ketoprak': if (t < 0.35) { const o = aim(10); f.lp = o ? clamp(this.dist(f, o) - 0.75, 0, 3.2) : 1.8; } else if (t < 0.95) { go(f.lp / 0.6); f.y = (f.zone ? RING_H : 0) + Math.sin(Math.PI * clamp((t - 0.35) / 0.6, 0, 1)) * 1.15; } else { f.y = f.zone ? RING_H : 0; if (this.once(f, 'q')) { const x = f.x + Math.sin(f.yaw) * 0.7, z = f.z + Math.cos(f.yaw) * 0.7; this.emit('quake', x, f.y, z); this.smashTable(x, z, f.zone, f); for (const o of this.f) { const d = Math.hypot(o.x - x, o.z - z); if (this.foe(f, o) && o.zone === f.zone && d < 2.1) this.strike(f, o, 24 - d * 5, LYING.has(o.st) ? 'down' : 'launch', 'head', 1); } } } break;
      case 'gorengan': if (t < 0.45) aim(9); if (t > 0.5 && this.once(f, 'o')) { const x = f.x + Math.sin(f.yaw) * 1.5, z = f.z + Math.cos(f.yaw) * 1.5; this.puddles.push({ id: this.nid++, x: clamp(x, -OUT_MAX, OUT_MAX), z: clamp(z, -OUT_MAX, OUT_MAX), r: 1.15, t: 10, zone: f.zone, by: f.i }); this.emit('oil', f.i); this.area(f, 2.9, 52, (o) => { if (this.strike(f, o, 12, LYING.has(o.st) ? 'down' : 'heavy', 'head')) o.fx.burn = 4.5; }); } break;
      case 'gojek': if (t < 0.5) aim(9); else if (t < 2.15) { if (this.once(f, 'v')) this.emit('motor', f.i); const [ix, iz, il] = this.input(f); if (il > 0.3 && !f.bot) f.yaw += clamp(angDiff(Math.atan2(ix, iz), f.yaw), -3.2 * dt, 3.2 * dt); else aim(2.4); const w = go(6.8); if (w) { f.yaw = Math.atan2(-f.x, -f.z) + (this.rnd() - 0.5) * 0.6; for (const k in f.done) if (k[0] === 'o') delete f.done[k]; } ram(1.15, 17, 1.1, true); } else this.slide(f, dt, 5); break;
      case 'pegawai': { if (t < 0.45) { const o = aim(10); if (o && this.dist(f, o) > 0.95) go(6); } else if (t < 1.8) { aim(5); const k = Math.floor((t - 0.45) / 0.13); if (this.once(f, 'p' + k)) this.area(f, 1.4, 70, (o) => { this.strike(f, o, 2.1, LYING.has(o.st) ? 'down' : 'light', k % 2 ? 'head' : 'gut'); if (o.st === 'hit') { o.dur = 0.5; o.vx *= 0.3; o.vz *= 0.3; } o.stun = 0; }); } else if (t > 1.95 && this.once(f, 'u')) this.area(f, 1.6, 75, (o) => this.strike(f, o, 11, LYING.has(o.st) ? 'down' : 'launch', 'chin', 1.15)); break; }
    }
    if (f.t >= f.dur) { f.y = f.zone ? RING_H : 0; this.set(f, 'free'); }
  }

  // ---------- fisika sederhana
  separate() {
    const solid = (f) => ['free', 'block', 'strike', 'hit', 'dizzy', 'taunt', 'miss', 'pick', 'throw', 'greed', 'freeze', 'spc', 'whip', 'shove'].includes(f.st);
    for (let i = 0; i < this.f.length; i++) for (let j = i + 1; j < this.f.length; j++) {
      const a = this.f[i], b = this.f[j]; if (!solid(a) || !solid(b) || a.zone !== b.zone) continue; const d = this.dist(a, b) || 0.01, m = RADIUS * 2 - d; if (m <= 0) continue;
      const nx = (b.x - a.x) / d, nz = (b.z - a.z) / d; a.x -= nx * m * 0.5; a.z -= nz * m * 0.5; b.x += nx * m * 0.5; b.z += nz * m * 0.5; this.bounds(a); this.bounds(b);
    }
  }
  stairs() { // tangga besi di dua sudut luar ring tidak bisa ditembus
    for (const f of this.f) { if (f.zone || f.p >= 0 || f.st === 'climb' || f.st === 'gone') continue; for (const s of [-1, 1]) { const dx = f.x - s * 3.95, dz = f.z + s * 3.95, d = Math.hypot(dx, dz) || 0.01; if (d < 0.95) { f.x += (dx / d) * (0.95 - d); f.z += (dz / d) * (0.95 - d); this.bounds(f); } } }
  }
  tickItems(dt) {
    for (const it of this.items) {
      it.t += dt;
      if (it.st === 'held') { const f = this.f[it.by]; it.x = f.x; it.y = f.y; it.z = f.z; it.zone = f.zone; }
      else if (it.st === 'gone') { if (it.t > 16) { const inR = this.rnd() < 0.4, a = this.rnd() * 6.28, r = inR ? 1.8 : 5.2, T = ['kursi', 'kursi', 'meja', 'gas', 'panci', 'bambu', 'tv']; it.type = T[Math.floor(this.rnd() * T.length)]; it.uses = ITEMS[it.type].uses; it.x = clamp(Math.cos(a) * r * 1.3, -r, r); it.z = clamp(Math.sin(a) * r * 1.3, -r, r); it.zone = inR ? 1 : 0; it.y = it.zone + 4; it.vx = it.vz = 0; it.vy = 0; it.own = -1; it.st = 'air'; it.t = 0; } }
      else if (it.st === 'air') {
        it.vy -= 13 * dt; it.x += it.vx * dt; it.z += it.vz * dt; it.y += it.vy * dt; const L = it.zone ? RING + 0.05 : BARRIER - 0.4;
        if (it.zone && it.y < RING_H + 1.3 && Math.max(Math.abs(it.x), Math.abs(it.z)) > L) { if (Math.hypot(it.vx, it.vz) > 4) it.zone = 0; else { it.x = clamp(it.x, -L, L); it.z = clamp(it.z, -L, L); } }
        if (!it.zone) { it.x = clamp(it.x, -BARRIER + 0.4, BARRIER - 0.4); it.z = clamp(it.z, -BARRIER + 0.4, BARRIER - 0.4); if (Math.max(Math.abs(it.x), Math.abs(it.z)) < APRON + 0.3 && it.y < 1) { if (Math.abs(it.x) > Math.abs(it.z)) it.x = Math.sign(it.x) * (APRON + 0.35); else it.z = Math.sign(it.z) * (APRON + 0.35); } }
        if (it.own >= 0) for (const o of this.f) if (this.foe(this.f[it.own], o) && Math.hypot(o.x - it.x, o.z - it.z) < 0.6 && it.y > o.y && it.y < o.y + 2 && !LYING.has(o.st)) { if (this.strike(this.f[it.own], o, ITEMS[it.type].dmg * 0.85, 'heavy', 'head')) { this.emit('wep', it.x, it.y, it.z, it.type); it.own = -1; it.vx *= -0.2; it.vz *= -0.2; it.vy = 2; if (--it.uses <= 0) this.breakItem(it); break; } }
        const fl = it.zone ? RING_H : 0; if (it.st === 'air' && it.y <= fl) { it.y = fl; if (it.vy < -2.5) { it.vy *= -0.3; it.vx *= 0.5; it.vz *= 0.5; this.emit('clank', it.x, it.y, it.z, it.type); } else { it.st = 'rest'; it.vx = it.vy = it.vz = 0; it.own = -1; } }
      }
    }
  }
  tickBalls(dt) {
    for (const b of this.balls) {
      b.t += dt; const o = this.f[b.to]; if (o && o.alive && b.t < 0.8) b.yaw += clamp(angDiff(Math.atan2(o.x - b.x, o.z - b.z), b.yaw), -3 * dt, 3 * dt);
      b.x += Math.sin(b.yaw) * 7.5 * dt; b.z += Math.cos(b.yaw) * 7.5 * dt; const base = o && LYING.has(o.st) ? 0.4 : 1.15, ty = (o && o.zone !== b.zone ? o.y : b.zone * RING_H) + base; b.y += (ty - b.y) * 4 * dt;
      for (const q of this.f) if (this.foe(this.f[b.by], q) && Math.hypot(q.x - b.x, q.z - b.z) < 0.62 && Math.abs(q.y + 0.9 - b.y) < 1.3 && this.strike(this.f[b.by], q, 10, LYING.has(q.st) ? 'down' : b.last ? 'launch' : 'heavy', 'gut')) { b.t = 99; this.emit('splat', b.x, b.y, b.z); break; }
      if (b.t < 90 && (b.t > 2 || Math.max(Math.abs(b.x), Math.abs(b.z)) > BARRIER)) { b.t = 99; this.emit('splat', b.x, b.y, b.z); }
    }
    this.balls = this.balls.filter((b) => b.t < 90);
  }

  snapshot() {
    const r = (v) => Math.round(v * 1000) / 1000;
    return { T: r(this.clock), t: r(this.time), ph: this.phase, pt: r(this.pt), ix: this.idx,
      f: this.f.map((f) => [r(f.x), r(f.y), r(f.z), r(f.yaw), r(f.vx), r(f.vz), f.st, r(f.t), f.mv, f.p, f.sq, f.tp, r(Math.max(0, f.hp)), Math.round(f.sta), Math.round(f.met), f.item ? f.item.id : 0, f.face, f.zone, (f.fx.burn > 0 ? 1 : 0) | (f.fx.conf > 0 ? 2 : 0) | (f.alive ? 4 : 0) | (f.inv > 0 ? 8 : 0), f.st === 'pinned' ? r(Math.min(1, f.kick / f.need)) : 0, r(f.stat.dmg), f.stat.pins, f.stat.kos]),
      it: this.items.filter((i) => i.st !== 'gone').map((i) => [i.id, i.type, r(i.x), r(i.y), r(i.z), r(i.yaw), i.st === 'held' ? i.by : -1, i.st === 'air' ? 1 : 0]),
      b: this.balls.map((b) => [b.id, r(b.x), r(b.y), r(b.z)]), p: this.puddles.map((p) => [p.id, r(p.x), p.zone, r(p.z), p.r, r(p.t)]), e: this.ev.map((e) => e.map((v) => (typeof v === 'number' ? r(v) : v))) };
  }
}
