// Room: lobby 6 slot + menjalankan simulasi pertandingan.
import { Sim } from '../shared/sim.js';
import { botThink } from '../shared/bot.js';
import { PICK, CHAR } from '../shared/characters.js';
import { TICK, ARENAS } from '../shared/moves.js';
import * as db from './db.js';

export const SLOTS = 6;
const rooms = new Map(), ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BOTS = ['Ucok', 'Tejo', 'Bejo', 'Paijo', 'Asep', 'Udin', 'Joko', 'Kirun', 'Mamat', 'Slamet'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const getRoom = (code) => rooms.get(String(code || '').toUpperCase());
export const roomCount = () => rooms.size;

export class Room {
  constructor() {
    do { this.code = Array.from({ length: 4 }, () => pick(ABC)).join(''); } while (rooms.has(this.code)); rooms.set(this.code, this);
    this.slots = Array(SLOTS).fill(null); this.cfg = { mode: 'rumble', endless: false, time: 300, level: 1, size: 4, arena: 'gedung' }; this.host = null; this.sim = null; this.timer = null; this.skip = new Set();
  }
  humans() { return this.slots.filter((s) => s && s.c).map((s) => s.c); }
  send(o) { const m = JSON.stringify(o); for (const c of this.humans()) if (c.ws.readyState === 1) c.ws.send(m); }
  freeChar() { const used = new Set(this.slots.filter(Boolean).map((s) => s.char)); return pick(PICK.filter((c) => !used.has(c.id))).id; }
  add(c, char) {
    if (this.sim) return 'Pertandingan sedang berlangsung. Tunggu selesai, lalu coba lagi.';
    let i = this.slots.findIndex((s) => !s); if (i < 0) i = this.slots.findIndex((s) => s.bot); if (i < 0) return `Room sudah penuh (${SLOTS} pemain).`;
    const ok = (id) => CHAR[id] && !CHAR[id].secret; this.slots[i] = { c, name: c.name, char: ok(char) ? char : ok(c.char) ? c.char : this.freeChar() }; c.room = this; this.host ??= c; this.sync(); return null;
  }
  talk(c, on) { if (c.talk === on) return; c.talk = on; this.send({ t: 'bicara', id: c.id, name: c.name, on }); }
  remove(c) {
    if (c.talk) this.talk(c, false);
    const i = this.slots.findIndex((s) => s?.c === c); if (i < 0) return; c.room = null; const s = this.slots[i];
    if (this.sim) { const f = this.sim.f[s.fi]; f.bot = true; f.level = this.cfg.level; f.name = s.name + ' (bot)'; this.slots[i] = { bot: true, name: s.name, char: s.char, fi: s.fi }; this.send({ t: 'left', i: s.fi, name: s.name }); } else this.slots[i] = null;
    const h = this.humans(); if (!h.length) return this.destroy(); if (this.host === c) this.host = h[0]; this.sync(); this.trySkip();
  }
  destroy() { clearInterval(this.timer); this.sim = null; rooms.delete(this.code); }
  sync() {
    const base = { t: 'room', code: this.code, cfg: this.cfg, play: !!this.sim, slots: this.slots.map((s) => s && { name: s.name, char: s.char, bot: !!s.bot, host: s.c === this.host && !!s.c, id: s.c?.id ?? null, v: !!s.c?.voice }) };
    for (const c of this.humans()) if (c.ws.readyState === 1) c.ws.send(JSON.stringify({ ...base, you: this.slots.findIndex((s) => s?.c === c), host: c === this.host }));
  }
  setBot(i, on) { if (this.sim || !(i >= 0 && i < SLOTS)) return; const s = this.slots[i]; if (s?.c) return; if (on) { const used = new Set(this.slots.filter(Boolean).map((q) => q.name)); this.slots[i] = { bot: true, name: pick(BOTS.filter((n) => !used.has(n))), char: this.freeChar() }; } else this.slots[i] = null; this.sync(); }
  fill(n = SLOTS) { // isi slot kosong dengan bot; Tag dibagi rata ke dua tim (slot 0-2 merah, 3-5 biru)
    const want = this.cfg.mode === 'tag' ? [0, 1, 2, 3, 4, 5].filter((i) => i % 3 < Math.ceil(n / 2)) : [0, 1, 2, 3, 4, 5].slice(0, n);
    for (const i of want) if (!this.slots[i]) this.setBot(i, true);
  }
  balance() { // Tag: kedua tim minimal 2 orang dan sama banyak
    const k = Math.max(2, ...[0, 3].map((b) => this.slots.slice(b, b + 3).filter(Boolean).length)); this.fill(k * 2);
  }
  config(p) {
    if (this.sim) return; const c = this.cfg;
    if (['rumble', 'tag', 'survival'].includes(p.mode)) c.mode = p.mode; if (typeof p.endless === 'boolean') c.endless = p.endless; if ([120, 180, 300, 600].includes(p.time)) c.time = p.time; if ([0, 1, 2].includes(p.level)) c.level = p.level; if (p.arena === 'acak' || ARENAS.some(([id]) => id === p.arena)) c.arena = p.arena;
    if (p.size >= 1 && p.size <= SLOTS) c.size = p.size | 0; c.size = c.mode === 'tag' ? (c.size > 4 ? 6 : 4) : c.mode === 'rumble' ? Math.max(2, c.size) : c.size; this.sync();
  }
  move(c, to) { const i = this.slots.findIndex((s) => s?.c === c); if (this.sim || !(to >= 0 && to < SLOTS) || i < 0 || this.slots[to]?.c) return; [this.slots[i], this.slots[to]] = [this.slots[to], this.slots[i]]; this.sync(); }

  start() {
    if (this.sim) return null; const sv = this.cfg.mode === 'survival'; if (this.cfg.mode === 'tag') this.balance(); const act = this.slots.map((s, i) => ({ s, i })).filter((q) => q.s);
    if (act.length < (sv ? 1 : 2)) return 'Minimal 2 petarung. Tambahkan bot atau ajak teman.';
    this.sim = new Sim({ ...this.cfg, players: act.map(({ s, i }) => ({ char: s.char, name: s.name, bot: !!s.bot, level: this.cfg.level, team: i < 3 ? 0 : 1 })) }); act.forEach(({ s }, k) => { s.fi = k; }); this.skip.clear(); this.saved = false; this.rv = this.sim.rv;
    const cfg = { ...this.cfg, arena: this.cfg.arena === 'acak' ? pick(ARENAS)[0] : this.cfg.arena }; // acak diundi sekali, sama untuk semua pemain
    for (const s of this.slots) if (s?.c?.ws.readyState === 1) s.c.ws.send(JSON.stringify({ t: 'go', cfg, me: s.fi, players: this.sim.roster() }));
    this.sync(); let last = performance.now(), acc = 0; const dt = 1 / TICK;
    this.timer = setInterval(() => {
      const now = performance.now(); acc = Math.min(acc + (now - last) / 1000, 0.25); last = now; let n = 0, ev = [];
      try { while (acc >= dt) { acc -= dt; for (const f of this.sim.f) if (f.bot && this.sim.phase === 'fight') botThink(this.sim, f, dt); this.sim.step(dt); ev.push(...this.sim.ev); n++; } } catch (e) { console.error('[sim]', e); this.stop(); return; }
      if (n) { this.sim.ev = ev; const s = this.sim.snapshot(); this.sim.ev = []; if (this.sim.rv !== this.rv) { this.rv = this.sim.rv; s.ro = this.sim.roster(); } this.send({ ...s, t: 's' }); if (this.sim.phase === 'end' && this.sim.pt > 5.5) this.stop(); }
    }, 1000 / TICK / 2);
    return null;
  }
  input(c, m) {
    const s = this.slots.find((q) => q?.c === c), f = this.sim?.f[s?.fi]; if (!f) return; const n = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    f.in.x = n(m.x); f.in.z = n(m.z); f.in.run = !!m.r; f.in.block = !!m.b; if (Array.isArray(m.p)) for (const p of m.p.slice(0, 6)) if ('agbust'.includes(p) && p.length === 1 && f.press.length < 8) f.press.push(p);
  }
  trySkip(c) { if (c) this.skip.add(c); const s = this.sim; if (!s || s.phase !== 'entrance') return; const h = this.humans(); if (h.length && h.every((q) => this.skip.has(q))) { s.pt = 99; s.idx = 99; } else if (c) this.send({ t: 'skip', n: h.filter((q) => this.skip.has(q)).length, of: h.length }); }
  stop() {
    const s = this.sim; if (!s) return; clearInterval(this.timer); this.sim = null; const win = s.result?.winners ?? [];
    const rows = s.f.filter((f) => !f.enemy).map((f) => { const sl = this.slots.find((q) => q && q.fi === f.i), own = sl?.c; return { slot: f.i, pid: own?.pid ?? null, name: f.name.slice(0, 16), bot: !own, char: f.char, team: f.team, place: f.stat.place, won: s.result && !s.sv ? win.includes(f.i) : null, dmg: f.stat.dmg, pins: f.stat.pins, kos: f.stat.kos }; });
    if (s.time > 10 && (s.result || s.endless)) db.saveMatch({ mode: s.mode, endless: s.endless, how: s.sv ? `WAVE ${s.wave}` : s.result?.how, duration: s.time, wave: s.sv ? s.wave : 0 }, rows);
    this.send({ t: 'end', how: s.result?.how ?? null, winners: win, endless: s.endless, mode: s.mode, wave: s.wave, kills: s.kills, rows: rows.map(({ pid, ...r }) => r) }); this.sync();
  }
}
