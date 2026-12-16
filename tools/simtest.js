// Uji simulasi tanpa grafis: ratusan pertandingan bot, cek pertandingan selesai & state tetap waras.
import { Sim } from '../shared/sim.js';
import { botThink } from '../shared/bot.js';
import { PICK } from '../shared/characters.js';

const N = +(process.argv[2] || 60), stat = {}, how = {}, moves = {}, dur = [], waves = []; let bad = 0;
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
for (let g = 0; g < N; g++) {
  const rnd = rng(g + 1), mode = ['rumble', 'tag', 'survival'][g % 3], endless = g % 10 === 9, n = mode === 'tag' ? (g % 2 ? 6 : 4) : mode === 'survival' ? 1 + (g % 4) : 2 + (g % 5);
  const s = new Sim({ mode, endless, time: 300, rnd, players: Array.from({ length: n }, (_, i) => ({ char: PICK[Math.floor(rnd() * PICK.length)].id, name: 'B' + i, bot: true, level: (g + i) % 3, team: i < n / 2 ? 0 : 1 })) });
  s.phase = 'ready'; s.f.forEach((f) => { if (!f.enemy) s.set(f, 'free'); }); let t = 0; const max = endless ? 120 : mode === 'survival' ? 900 : 330;
  while (t < max && !(s.phase === 'end' && s.pt > 4)) {
    for (const f of s.f) botThink(s, f, 1 / 30); s.step(1 / 30); t += 1 / 30;
    for (const e of s.ev) if (['lift', 'spc', 'over', 'table', 'dive', 'kickout', 'slip', 'reversal', 'pin', 'break', 'deny', 'crate', 'shot', 'boom', 'web', 'stab', 'slash', 'wave'].includes(e[0])) { const k = e[0] === 'lift' ? 'lift:' + e[3] : e[0] === 'crate' ? 'crate:' + e[2] : e[0] === 'wave' && e[3] ? 'secret:' + e[3] : e[0]; moves[k] = (moves[k] || 0) + 1; }
    for (const f of s.f) {
      stat[f.st] = (stat[f.st] || 0) + 1;
      if (![f.x, f.y, f.z, f.yaw, f.hp, f.vx].every(Number.isFinite)) { console.log('NaN', g, f.st, f.mv); bad++; t = 1e9; break; }
      if (f.t > 9 && !['free', 'out', 'gone', 'win', 'block'].includes(f.st) && !(f.st === 'corner' && f.mv === 'top')) { console.log('macet', g, f.st, f.mv, f.t.toFixed(1)); bad++; f.t = 0; }
      if (['pin', 'lock', 'mva', 'mvv', 'pinned'].includes(f.st) && s.f[f.p]?.p !== f.i) { console.log('pasangan rusak', g, f.st, s.f[f.p]?.st); bad++; }
      if (f.st === 'free' && Math.abs(f.y - f.zone) > 0.01) { console.log('melayang', g, f.y, f.zone); bad++; f.y = f.zone; }
    }
  }
  if (mode === 'survival') waves.push(s.wave);
  if (!endless && s.phase !== 'end' && mode !== 'survival') { bad++; console.log('tidak selesai', g); } if (endless && s.phase === 'end') { bad++; console.log('endless berakhir!', g); }
  if (s.result) { how[s.result.how] = (how[s.result.how] || 0) + 1; dur.push(s.time - 4); }
}
const tot = Object.values(stat).reduce((a, b) => a + b, 0);
console.log('masalah:', bad, '| durasi rata2:', (dur.reduce((a, b) => a + b, 0) / dur.length).toFixed(0) + 's', '| min/max', Math.min(...dur).toFixed(0), Math.max(...dur).toFixed(0), how);
console.log(Object.entries(stat).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + ((v / tot) * 100).toFixed(1) + '%').join(', '));
console.log(moves);
if (waves.length) console.log('survival: wave tercapai', waves.join(' '));
process.exit(bad ? 1 : 0);
