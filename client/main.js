// Titik masuk client: koneksi, render loop, kamera, efek dari event, HUD.
import { Engine, Scene, FreeCamera, Vector3, DefaultRenderingPipeline, Matrix, Viewport } from './bjs.js';
import { Arena } from './arena.js';
import { Props } from './props.js';
import { Fx } from './fx.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Fighter } from './fighter.js';
import { loadGeom } from './body.js';
import { SHOW, ENTR_WALK } from './clips.js';
import { UI, $, esc } from './ui.js';
import { Voice } from './voice.js';
import { CHAR, PICK, SECRETS } from '../shared/characters.js';
import { ITEMS, PAIRS, ENTR, RING, SECRET } from '../shared/moves.js';
import { clamp, lerp, smooth } from '../shared/m3.js';

const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1, low = localStorage.kwGrafis ? localStorage.kwGrafis === 'ringan' : touch;
document.body.classList.toggle('sentuh', touch);
await Promise.race([Promise.all(['400 40px Lilita', '700 18px Barlow'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]);
const canvas = $('#c'), engine = new Engine(canvas, !low, { stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }, false), scene = new Scene(engine);
scene.skipPointerMovePicking = true; scene.autoClear = true; scene.blockMaterialDirtyMechanism = false;
let scale = low ? Math.max(1, 1 / Math.min(devicePixelRatio, 1.6)) : 1 / Math.min(devicePixelRatio, 1.5); engine.setHardwareScalingLevel(scale);
const cam = new FreeCamera('kam', new Vector3(0, 3, -8), scene); cam.minZ = 0.1; cam.maxZ = 70; cam.fov = 0.8; cam.inputs.clear();
if (!low) { const p = new DefaultRenderingPipeline('pl', false, scene, [cam]); p.samples = 4; p.fxaaEnabled = false; p.bloomEnabled = true; p.bloomThreshold = 0.82; p.bloomWeight = 0.28; p.bloomKernel = 48; p.bloomScale = 0.5; p.imageProcessing.toneMappingEnabled = true; p.imageProcessing.toneMappingType = 1; p.imageProcessing.exposure = 1.12; p.imageProcessing.contrast = 1.16; p.imageProcessing.vignetteEnabled = true; p.imageProcessing.vignetteWeight = 1.6; }
else { const i = scene.imageProcessingConfiguration; i.toneMappingEnabled = true; i.toneMappingType = 1; i.exposure = 1.12; i.contrast = 1.14; }
const arena = new Arena(scene, low), props = new Props(scene, (m) => { arena.cast(m); }), fx = new Fx(scene, low), audio = new Audio();

const G = { me: null, room: null, match: null, f: [], items: new Map(), snap: null, snapAt: 0, shake: 0, zoom: 0, slow: 0, look: new Vector3(0, 2, 0), eye: new Vector3(0, 3, -8), prev: null, prevId: null, load: 0, ent: -1, focus: null, focusT: 0, time: 0, crate: null };

// ---------- koneksi
let ws, tries = 0; const token = (localStorage.kwToken ??= crypto.getRandomValues(new Uint32Array(4)).join('-'));
export const send = (o) => { if (ws?.readyState === 1) { ws.send(JSON.stringify(o)); return true; } ui.toast('Koneksi ke server terputus. Menyambung lagi…'); return false; };
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); ws.binaryType = 'arraybuffer';
  ws.onopen = () => { tries = 0; ui.online(true); if (localStorage.kwName) send({ t: 'hello', name: localStorage.kwName, token }); };
  ws.onclose = (e) => { ui.online(false); voice.room(null); if (G.match) endMatch(); if (G.room) { G.room = null; ui.home(); } G.me = null; if (e.code === 4001) { ui.toast('Nama ini dibuka di tab lain.'); return; } setTimeout(connect, Math.min(6000, 600 * 2 ** tries++)); };
  ws.onmessage = (e) => { if (typeof e.data !== 'string') return voice.pcm(e.data); const m = JSON.parse(e.data); ({ s: onSnap, me: (q) => { G.me = q; voice.hello(q); ui.me(q); }, rtc: (q) => voice.signal(q), bicara: (q) => voice.talk(q), room: (q) => { G.room = q; voice.room(q); if (!G.match) ui.room(q); }, out: () => { G.room = null; voice.room(null); ui.home(); }, go: startMatch, end: onEnd, err: (q) => { ui.toast(q.msg); ui.err(q.msg); }, left: (q) => ui.toast(`${q.name} keluar. Bot menggantikannya.`), skip: (q) => { $('#skip').textContent = `Menunggu ${q.n}/${q.of}`; } })[m.t]?.(m); };
}

// ---------- menu: pratinjau karakter di tengah ring
async function preview(id) {
  if (G.prevId === id) return; G.prevId = id; const k = ++G.load, g = await loadGeom(id); if (k !== G.load || G.match) return; G.prev?.dispose(); const f = (G.prev = new Fighter(scene, id, g, props)); arena.cast(f.mesh); f.mesh.receiveShadows = true; f.n = 0; showRow(f, 'show'); arena.tron(CHAR[id].name.toUpperCase(), CHAR[id].role.toUpperCase(), CHAR[id].color);
}
function showRow(f, st) { f.feed([0, 1, 0, Math.PI - 0.25, 0, 0, st, 0, '', -1, ++f.n, 0, f.c.hp, 100, 0, 0, 'u', 1, 4, 0, 0, 0, 0], 0); f.pt = 0; }
const ui = new UI({ send, audio, preview: (id) => { preview(id); }, stage: (id) => { if (id !== 'acak') arena.theme(id); }, G, low, leave: () => { send({ t: G.match && G.room?.host && G.match.cfg.endless ? 'stop' : 'leave' }); if (!(G.room?.host && G.match?.cfg.endless)) endMatch(); }, token });
const voice = (ui.voice = new Voice({ send: (o) => ws?.readyState === 1 && ws.send(JSON.stringify(o)), sendBin: (b) => ws?.readyState === 1 && ws.bufferedAmount < 65536 && ws.send(b), audio, toast: (t) => ui.toast(t) }));
const input = new Input(document.body, () => { if (G.match && G.snap?.ph === 'entrance') return; });
addEventListener('pointerdown', () => audio.init(), { capture: true }); addEventListener('keydown', (e) => { audio.init(); if (G.match && G.snap?.ph === 'entrance' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); send({ t: 'skip' }); } }, { capture: true });
$('#skip').onclick = () => send({ t: 'skip' });

// ---------- pertandingan
async function startMatch(m) {
  audio.init(); G.match = m; G.snap = null; G.ent = -1; G.load++; G.prev?.dispose(); G.prev = null; G.prevId = null; clearMatch(); arena.theme(m.cfg.arena); ui.startMatch(m); input.enable(true); const key = m; const geo = await Promise.all(m.players.map((p) => loadGeom(p.char))); if (G.match !== key) return;
  G.f = m.players.map((p, i) => fighter(p, i, geo[i]));
  if (m.cfg.mode === 'survival') for (const c of SECRETS) loadGeom(c.id).catch(() => {});
}
function fighter(p, i, g) { const f = new Fighter(scene, p.char, g, props); f.idx = i; f.info = p; arena.cast(f.mesh); f.mesh.receiveShadows = true; f.setVisible(false); return f; }
async function roster(ro) { // Survival: musuh wave baru menempati slot lama
  const m = G.match; m.players = ro; ui.roster(m);
  for (const [i, p] of ro.entries()) {
    const f = G.f[i]; if (!f) continue; if (f.id === p.char) { f.info = p; continue; }
    const g = await loadGeom(p.char).catch(() => null); if (!g || G.match !== m || m.players !== ro || G.f[i] !== f) continue;
    f.dispose(); G.f[i] = fighter(p, i, g); if (G.snap) { const r = G.snap.f[i]; G.f[i].setVisible(r[6] !== 'gone'); G.f[i].feed(r, 0); }
  }
}
function clearMatch() { for (const f of G.f) f.dispose(); G.f = []; for (const i of G.items.values()) i.dispose(); G.items.clear(); fx.clear(); G.crate?.m.dispose(); G.crate = null; }
function endMatch() { G.match = null; G.snap = null; clearMatch(); audio.stopMusic(); audio.hush = false; input.enable(false); ui.endMatch(); G.prevId = null; preview(ui.sel); }
function onEnd(m) { const players = G.match?.players, me = G.match?.me; endMatch(); if (players) ui.result(m, players, me); if (G.room) ui.room({ ...G.room, play: false }); }
function onSnap(s) {
  if (!G.match) return; G.snap = s; G.snapAt = performance.now(); if (!G.f.length) return;
  for (const it of s.it) { let m = G.items.get(it[0]); if (!m || m.type !== it[1]) { m?.dispose(); m = props.item(it[1]); m.x = it[2]; m.y = it[3]; m.z = it[4]; G.items.set(it[0], m); } m.row = it; } const ids = new Set(s.it.map((i) => i[0])); for (const [id, m] of G.items) if (!ids.has(id)) { m.dispose(); G.items.delete(id); }
  if (s.ro) roster(s.ro);
  if (s.cr) { if (G.crate?.id !== s.cr[0]) { G.crate?.m.dispose(); G.crate = { id: s.cr[0], m: props.make('kotak'), y: s.cr[2] }; } G.crate.row = s.cr; } else if (G.crate) { fx.emit('chip', G.crate.row[1], G.crate.row[2] + 0.4, G.crate.row[3], 20); G.crate.m.dispose(); G.crate = null; }
  fx.sync(s.b, s.p, props); if (s.ph === 'entrance') { entrance(s); return; } if (G.ent !== 99) { G.ent = 99; audio.stopMusic(); audio.hush = false; ui.entrance(null); arena.tron('KW', 'KONOHA WRESTLING', '#e2312d'); for (const f of G.f) { f.ext = null; f.extProp = null; f.row = null; f.setVisible(true); } if (s.ph === 'ready') { ui.big('SIAP?', 1.6); audio.say('Siap!', { now: true }); } }
  s.f.forEach((r, i) => { const f = G.f[i]; if (f.id !== G.match.players[i].char) { f.setVisible(false); return; } f.setVisible(r[6] !== 'gone'); f.feed(r, 0); }); for (const e of s.e) event(e); ui.hud(s, G.match);
}
function entrance(s) {
  const i = s.ix, f = G.f[i]; if (!f) return; const t = s.pt, w = ENTR_WALK[f.id], z0 = 15.8, z1 = 5.7, u = clamp(t / ENTR.walk, 0, 1), c = f.c;
  if (G.ent !== i) { G.ent = i; G.f.forEach((o, k) => { if (k !== i) { o.ext = null; o.extProp = null; o.setVisible(k < i); } }); f.setVisible(true); f.row = null; f.n = 0; f.ph = ''; audio.music(f.id); audio.hush = false; audio.react('cheer', 0.8); arena.hype = 0.9; arena.tron(c.name.toUpperCase(), c.role.toUpperCase(), c.color); ui.entrance(f.info, c); audio.say(`Inilah, ${c.role}! ${c.name}!`, { now: true, rate: 0.95, pitch: 0.6 }); for (const x of [-1.9, 1.9]) fx.emit('spark', x, 0.6, 14, 30); }
  const walk = t < ENTR.walk, ride = w.ride && walk, ph = walk ? 'walk' : 'show', sp = walk ? (z0 - z1) / ENTR.walk : 0; if (f.ph !== ph) { f.ph = ph; f.n++; f.t0 = t; if (!walk) { fx.emit('conf', 0, 2.4, z1 - 0.4, 40); audio.react('cheer', 1); } }
  f.ext = walk ? { ov: w, march: w.march } : null; f.extProp = walk ? w.prop : null; const y = 0.06;
  f.feed([0, y, lerp(z0, z1, u), Math.PI, 0, -sp, ride ? 'spc' : walk ? 'free' : 'show', ride ? 1 : t - f.t0, ride ? f.id : '', -1, f.n, 0, f.c.hp, 100, 0, 0, 'u', 0, 4, 0, 0, 0, 0], 0); if (ride) f.ct = 1;
  G.f.forEach((o, k) => { if (k < i) o.feed(s.f[k], 0); });
}

// ---------- event dari simulasi -> suara, partikel, guncangan, teks
const near = (x, z) => { const m = G.f[G.match.me]; return m ? clamp(1.2 - Math.hypot(m.x - x, m.z - z) / 14, 0.35, 1) : 1; };
function event(e) {
  const [k, a, b, c, d, g, h, i, j] = e, F = G.f, me = G.match.me;
  switch (k) {
    case 'hit': { const v = F[i], at = F[j], p = clamp(h / 10, 0.1, 1); if (v && at) { const l = Math.hypot(v.x - at.x, v.z - at.z) || 1; v.jolt((v.x - at.x) / l, (v.z - at.z) / l, p); if (v.st === 'lock') { v.kn = at.kn = 0.42; v.kt = at.kt = 0; } } if (d !== 'slam') audio.hit(p * near(a, c)); if (p > 0.35 || Math.random() < 0.4) audio.grunt(v?.id === 'dokter' ? 190 : 125); fx.emit('sweat', a, b, c, 5 + p * 10); if (p > 0.4) fx.emit('spark', a, b, c, 6); if (h > 0) ui.dmg(a, b + 0.35, c, h); arena.hype += p * 0.16; G.shake = Math.max(G.shake, p * (i === me || j === me ? 0.1 : 0.04)); if (p > 0.55) audio.react(Math.random() < 0.5 ? 'ooh' : 'cheer', 0.6); if (i === me && navigator.vibrate && touch) navigator.vibrate(18 + p * 30); break; }
    case 'slam': audio.slam(d * near(a, c)); arena.dent(a, c, b > 0.5 ? d : 0); fx.emit('dust', a, b + 0.08, c, 8 + d * 14); G.shake = Math.max(G.shake, d * 0.17 * near(a, c)); if (d > 0.8) { audio.react('ooh', 0.9); arena.hype += 0.35; } break;
    case 'whoosh': audio.whoosh(['upper', 'line', 'dkick', 'wswing', 'wsmash', 'throw'].includes(d)); break;
    case 'blocked': audio.nz({ f: 900, f2: 300, g: 0.35, d: 0.08 }); fx.emit('spark', a, b, c, 10); if (d) { ui.dmg(a, b + 0.4, c, 'TANGKIS!', 1); audio.react('ooh', 0.6); } break;
    case 'wep': audio.wep(ITEMS[d]?.snd); fx.emit('spark', a, b, c, 18); G.shake = Math.max(G.shake, 0.12); audio.react('ooh', 1); arena.hype += 0.3; break;
    case 'break': audio.wep(ITEMS[d]?.snd); audio.crack(); fx.emit('chip', a, b, c, 34); audio.react('cheer', 1); arena.hype += 0.4; break;
    case 'table': ui.big('HANCUR!', 1.1, 'merah'); G.shake = 0.3; G.slow = 0.35; break;
    case 'clank': audio.nz({ f: 1900, g: 0.25, d: 0.08, rev: true }); break;
    case 'place': case 'pick': audio.nz({ f: 1300, g: 0.18, d: 0.06 }); break;
    case 'rope': arena.hitRope(d, g, a, c); audio.tone({ f: 140, f2: 85, type: 'triangle', g: 0.3, d: 0.25 }); break;
    case 'lift': ui.move(F[a]?.info.name, PAIRS[c].name); audio.grunt(105); focus(a, 1.4); arena.hype += 0.2; break;
    case 'reversal': ui.move(F[a]?.info.name, 'MEMBALIK KUNCIAN'); audio.react('ooh', 0.8); break;
    case 'grab': audio.nz({ f: 600, g: 0.22, d: 0.07 }); break;
    case 'bell': audio.bell(a); if (a === 1) { ui.big('MULAI!', 1.2); audio.react('cheer', 1); arena.hype = 1; } break;
    case 'pin': ui.move(F[a]?.info.name, 'PIN'); focus(b, 2.6); arena.hype += 0.4; break;
    case 'count': audio.slam(0.5); ui.big(String(a), 0.8, a === 3 ? 'merah' : ''); audio.say(['', 'Satu!', 'Dua!', 'Tiga!'][a], { now: true, rate: 1.3 }); arena.dent(b, d, 0.6); if (a === 2) audio.react('ooh', 1); break;
    case 'kickout': ui.big('LOLOS!', 1.1); audio.react('cheer', 1); arena.hype = 1; break;
    case 'pinwin': audio.react('cheer', 1); if (G.match.cfg.endless) ui.big('PIN!', 1.2, 'merah'); break;
    case 'ko': ui.big('KO!', 1.5, 'merah'); G.slow = 0.6; focus(a, 1.5); break;
    case 'elim': if (G.match.cfg.mode !== 'tag' && G.snap.ph !== 'end') ui.move(F[a]?.info.name, F[a]?.info.enemy ? 'KALAH' : 'TERSINGKIR'); audio.react('cheer', 1); arena.hype = 1; break;
    case 'over': audio.react('ooh', 1); ui.move(F[a]?.info.name, 'TERLEMPAR KELUAR RING'); G.slow = 0.3; arena.hype += 0.5; break;
    case 'win': { const w = e.slice(1), n = w.map((q) => F[q]?.info.name).join(' & '); setTimeout(() => { if (!G.match) return; ui.big(w.includes(me) ? 'MENANG!' : n, 3.6, w.includes(me) ? '' : 'merah'); if (!w.includes(me)) ui.big('menang', 3.6, 'kecil'); audio.say(`Pemenangnya, ${n}!`, { now: true }); }, 900); focus(w[0], 9); audio.react('cheer', 1); arena.hype = 1.4; if (F[w[0]]) { audio.music(F[w[0]].id); const q = F[w[0]]; for (let z = 0; z < 5; z++) setTimeout(() => G.match && fx.emit('conf', q.x, q.y + 2.8, q.z, 40), 700 + z * 600); } break; }
    case 'spc': { const f = F[a]; ui.move(f?.info.name, f?.c.special.toUpperCase(), 1); focus(a, 1.6); G.slow = 0.25; audio.react('cheer', 0.9); arena.hype += 0.4; if (f?.id === 'dokter') audio.laugh(); break; }
    case 'taunt': audio.react(Math.random() < 0.6 ? 'cheer' : 'boo', 0.8); if (['polisi', 'parkir'].includes(F[a]?.id)) setTimeout(() => audio.whistle(), 650); if (F[a]?.id === 'dokter') setTimeout(() => audio.laugh(), 1400); if (F[a]?.id === 'bakso') for (let q = 0; q < 4; q++) setTimeout(() => audio.ting(), 500 + q * 300); break;
    case 'whistle': audio.whistle(); if (F[a]) fx.ring(F[a].x, F[a].y + 1.4, F[a].z, 9); break;
    case 'belly': fx.ring(a, b - 0.3, c, 4); audio.slam(0.8); break;
    case 'inject': { const v = F[a]; if (v) fx.emit('green', v.x, v.y + 1.1, v.z, 26); audio.nz({ f: 2600, f2: 900, g: 0.4, d: 0.3 }); break; }
    case 'money': { const v = F[a]; audio.coin(); if (v) for (let q = 0; q < 3; q++) setTimeout(() => fx.emit('money', v.x + Math.sin(v.yaw) * (0.8 + q), v.y + 1.7, v.z + Math.cos(v.yaw) * (0.8 + q), 26), q * 90); break; }
    case 'fire': audio.fire(1.1); break;
    case 'quake': audio.slam(1.2); audio.crack(); fx.ring(a, b, c, d ? 8 : 5.5); fx.emit('dust', a, b + 0.1, c, d ? 60 : 34); arena.dent(a, c, d ? 3 : 2.2); G.shake = d ? 0.6 : 0.42; break;
    case 'oil': { const v = F[a]; audio.sizzle(); if (v) for (let q = 1; q < 4; q++) fx.emit('oil', v.x + Math.sin(v.yaw) * q * 0.7, v.y + 1.2 - q * 0.2, v.z + Math.cos(v.yaw) * q * 0.7, 22); break; }
    case 'motor': audio.motor(1.7, b); break;
    // ---------- jurus karakter rakyat
    case 'slap': audio.slap(); fx.emit('sweat', a, b, c, 8); break;
    case 'palak': { const v = F[a], p = F[b]; audio.coin(); if (v && p) for (let q = 0; q < 3; q++) setTimeout(() => G.match && fx.emit('money', lerp(v.x, p.x, q / 3), v.y + 1.6, lerp(v.z, p.z, q / 3), 18), q * 110); if (c > 0) ui.move(p?.info.name, `RAMPAS ${c} JURUS`); break; }
    case 'priit': { const f = F[a]; audio.whistle(); setTimeout(() => audio.whistle(), 380); if (f) fx.ring(f.x, f.y + 1.4, f.z, 10); audio.say('Terus, terus, terus!', { rate: 1.3, pitch: 1.1 }); break; }
    case 'brak': audio.crack(); audio.slam(0.9 * near(a, c)); fx.emit('dust', a, b - 0.6, c, 20); ui.dmg(a, b + 0.3, c, 'BRAK!', 1); G.shake = Math.max(G.shake, 0.25 * near(a, c)); audio.react('ooh', 0.9); arena.hype += 0.3; break;
    case 'cucian': { const v = F[a]; audio.whoosh(1); audio.nz({ f: 260, f2: 120, g: 0.4, d: 0.4 }); if (v) for (let q = 1; q < 4; q++) { const x = v.x + Math.sin(v.yaw) * q * 0.8, z = v.z + Math.cos(v.yaw) * q * 0.8; fx.emit('kain', x, v.y + 1.3, z, 16); fx.emit('green', x, v.y + 1.2, z, 10); } break; }
    case 'mie': { const v = F[a]; audio.slurp(); if (v) { fx.emit('dust', v.x, v.y + 1.5, v.z, 6); ui.dmg(v.x, v.y + 2, v.z, 'NYAM!', 1); } break; }
    case 'cangkul': audio.slam(1.1); audio.crack(); fx.ring(a, b, c, 4.5); fx.emit('dust', a, b + 0.1, c, 30); fx.emit('brown', a, b + 0.1, c, 26); arena.dent(a, c, 2); G.shake = Math.max(G.shake, 0.38); break;
    case 'lumpur': fx.emit('brown', a, b + 0.15, c, 12); fx.emit('dust', a, b + 0.1, c, 5); arena.dent(a, c, 0.9); audio.slam(0.3 * near(a, c)); break;
    case 'splat': audio.splat(); fx.emit('brown', a, b, c, 24); break;
    case 'slip': audio.whoosh(1); audio.react('ooh', 0.6); break;
    case 'deny': if (a === me) ui.move('', 'JURUS BELUM PENUH'); break;
    // ---------- senjata rahasia & survival
    case 'shot': fx.beam(a, b, c, d, g, h, i); if (i === 'ak47') { audio.nz({ f: 2400, f2: 500, q: 0.7, g: 0.55 * near(a, c), d: 0.07 }); audio.tone({ f: 170, f2: 60, g: 0.3, d: 0.07 }); } else if (i === 'laser') audio.tone({ f: 1500, f2: 300, type: 'sawtooth', g: 0.16, d: 0.3 }); else audio.tone({ f: 700, f2: 1500, type: 'square', g: 0.05, d: 0.1 }); break;
    case 'boom': fx.boom(a, b, c); audio.slam(1.25); audio.crack(); arena.dent(a, c, 1.5); G.shake = Math.max(G.shake, 0.45 * near(a, c)); audio.react('ooh', 1); arena.hype += 0.5; break;
    case 'web': { const v = F[a]; if (v) fx.emit('web', v.x, v.y + 1.1, v.z, 34); audio.nz({ f: 3200, f2: 800, g: 0.3, d: 0.25 }); ui.move(v?.info.name, 'TERJERAT JARING'); break; }
    case 'stab': audio.nz({ f: 2600, q: 2, g: 0.45, d: 0.06 }); fx.emit('spark', a, b, c, 8); break;
    case 'slash': audio.nz({ f: 4200, f2: 1500, q: 1.4, g: 0.32, d: 0.12 }); fx.emit('spark', a, b, c, d === 'gijo' ? 4 : 12); if (d === 'gijo') { fx.emit('dust', a, b, c, 6); G.shake = Math.max(G.shake, 0.12); } break;
    case 'poof': fx.emit(d === 'jaring' ? 'web' : 'dust', a, b, c, 8); break;
    case 'cratedrop': ui.big('KOTAK RAHASIA!', 1.6); audio.say('Kotak rahasia jatuh!', { now: true }); audio.bell(1); audio.react('cheer', 0.8); break;
    case 'crateland': audio.slam(0.8); fx.emit('dust', a, b + 0.05, c, 26); arena.dent(a, c, 0.8); G.shake = Math.max(G.shake, 0.15); break;
    case 'crate': { fx.emit('chip', c, d + 0.4, g, 40); audio.wep('kayu'); audio.crack(); ui.move(F[a]?.info.name, 'DAPAT ' + SECRET[b].name.toUpperCase()); if (a === me) { ui.big(SECRET[b].name.toUpperCase(), 1.8); ui.toast(`${SECRET[b].name}: ${SECRET[b].skill ?? 'senjata'} selama 1 menit. Tekan Pukul untuk memakai.`); } audio.react('cheer', 1); arena.hype += 0.5; break; }
    case 'swoff': if (a === me) ui.move('', 'SENJATA RAHASIA HABIS'); break;
    case 'wave': { const sc = d && CHAR[d]; ui.big(`WAVE ${a}`, 1.8); audio.bell(2); audio.say(sc ? `Gelombang ${a}! Awas, ${sc.name} datang!` : `Gelombang ${a}!`, { now: true }); if (sc) setTimeout(() => G.match && ui.big(sc.name.toUpperCase() + ' DATANG!', 2.2, 'merah'), 1400); audio.react('cheer', 1); arena.hype = 1.2; break; }
    case 'spawn': fx.emit('dust', a, b + 0.1, c, 22); break;
    case 'gameover': setTimeout(() => { if (!G.match) return; ui.big('TUMBANG!', 3.6, 'merah'); ui.big(`bertahan sampai wave ${a}`, 3.6, 'kecil'); audio.say(`Tim tumbang di gelombang ${a}!`, { now: true }); }, 800); audio.react('boo', 1); break;
  }
}
const focus = (i, t) => { if (G.f[i]) { G.focus = i; G.focusT = t; } };

// ---------- kamera siaran
const ty = new Vector3(), te = new Vector3();
function camera(dt) {
  const asp = engine.getAspectRatio(cam), s = G.snap; let k = 4;
  if (!G.match) { const p = asp < 1; if (p) { te.set(0, 1.9, -2.85); ty.set(0, 0.86, 0); } else { const o = clamp((asp - 1) * 0.62, 0.15, 0.72); te.set(-o * 0.9 + Math.sin(G.time * 0.25) * 0.14, 2.15, -2.8); ty.set(-o, 1.8, 0); } cam.fov = p ? 1.2 : 0.98; k = 5; }
  else if (!s || s.ph === 'entrance') {
    const f = G.f[s?.ix ?? 0], t = s?.pt ?? 0; cam.fov = 0.72; if (!f) { te.set(0, 2, 6); ty.set(0, 2.6, 16); }
    else if (t < 1.5) { te.set(1.35, 0.75, f.z - 4.2); ty.set(-0.2, 1.7, f.z); k = t < 0.1 ? 60 : 6; } else if (t < ENTR.walk) { te.set(-1.7, 1.45, f.z - 3.1); ty.set(0, 1.15, f.z); k = t < 1.6 ? 60 : 8; } else { const u = (t - ENTR.walk) / (ENTR.dur - ENTR.walk), a = -0.5 + u * 1.0; te.set(Math.sin(a) * (3.0 - u * 0.5), 1.35 + u * 0.15, f.z - Math.cos(a) * (3.0 - u * 0.5)); ty.set(0, 1.18, f.z); k = u < 0.03 ? 60 : 7; }
  } else {
    const me = G.f[G.match.me], fs = s.f, alive = G.f.filter((f, i) => fs[i][18] & 4 && fs[i][6] !== 'gone'), own = fs[G.match.me][18] & 4; G.focusT -= dt; const foc = G.focusT > 0 && G.focus !== null ? G.f[G.focus] : null;
    let x = 0, z = 0, w = 0, y = 0, spread = 0, zmin = 99; for (const f of alive) { const d = own ? Math.hypot(f.x - me.x, f.z - me.z) : 0, q = f === me ? 2.6 : own ? clamp(1.2 - d / 8, 0.12, 1) : 1; x += f.x * q; z += f.z * q; y += f.y * q; w += q; } if (w) { x /= w; z /= w; y /= w; } for (const f of alive) { const d = Math.hypot((f.x - x) * (1 / Math.max(asp, 1)) * 1.5, (f.z - z) * 0.8); if (!own || f === me || Math.hypot(f.x - me.x, f.z - me.z) < 5.5) spread = Math.max(spread, d); zmin = Math.min(zmin, f.z); }
    if (foc) { x = lerp(x, foc.x, 0.45); z = lerp(z, foc.z, 0.45); } const ended = s.ph === 'end' && foc; if (ended) { x = foc.x; z = foc.z; y = foc.y; spread = 0; }
    const dist = ended ? 3.6 : clamp(3.5 + spread * 1.5, 4.3, 9.2) * (foc ? 0.86 : 1) * (asp < 1.2 ? 1.35 : 1); let ez = Math.min(z - dist * 0.94, ended ? 99 : zmin - 2.4); const h = y + (ended ? 1.5 : 1.35 + dist * 0.3); // jangan menembus pagar/penonton dekat
    te.set(x * 0.82 + (ended ? Math.sin(G.time * 0.4) : 0), Math.max(h, ez < -6.2 ? 2.4 : 0), Math.max(ez, -10.4)); ty.set(x, y + (ended ? 1.15 : 0.95), z + 0.1); cam.fov = 0.82; k = foc ? 5 : 3.4;
  }
  const q = 1 - Math.exp(-k * dt); Vector3.LerpToRef(G.eye, te, q, G.eye); Vector3.LerpToRef(G.look, ty, q, G.look); G.shake *= Math.exp(-7 * dt); const r = G.shake, n = G.time * 38; cam.position.set(G.eye.x + Math.sin(n) * r * 0.5, G.eye.y + Math.sin(n * 1.31 + 1) * r * 0.6, G.eye.z); cam.setTarget(ty.set(G.look.x + Math.sin(n * 0.87 + 2) * r * 0.25, G.look.y + Math.cos(n * 1.13) * r * 0.25, G.look.z));
}

// ---------- loop
const W = { near: (f) => { let b = null, bd = 3.1; for (const o of G.f) if (o !== f && o.visible && o.row && !['gone', 'out', 'down'].includes(o.st) && (G.match?.cfg.mode === 'rumble' || o.info.team !== f.info.team) && Math.abs(o.y - f.y) < 0.6) { const d = Math.hypot(o.x - f.x, o.z - f.z); if (d < bd) { bd = d; b = o; } } return b; }, byIndex: (i) => G.f[i], item: (id) => G.items.get(id), itemType: (id) => G.items.get(id)?.type };
let sent = '', sentAt = 0, slowN = 0, vp = new Viewport(0, 0, 1, 1);
export const project = (x, y, z) => { const w = engine.getRenderWidth(), h = engine.getRenderHeight(), s = canvas.clientWidth / w; const p = Vector3.Project(ty.set(x, y, z), Matrix.IdentityReadOnly, scene.getTransformMatrix(), vp.toGlobal(w, h)); return [p.x * s, p.y * s, p.z]; };
ui.project = project;
engine.runRenderLoop(() => {
  let dt = Math.min(engine.getDeltaTime() / 1000, 0.05); G.time += dt; const now = performance.now();
  if (G.match && G.snap && G.snap.ph !== 'entrance') { const i = input.read(), key = `${i.x},${i.z},${i.r},${i.b}`; if (i.p.length || key !== sent || now - sentAt > 250) { if (now - sentAt > 15 || i.p.length) { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'i', ...i })); sent = key; sentAt = now; } } }
  if (G.prev) { const f = G.prev; f.pt += dt; if (f.st === 'show' && f.pt > 4.2) showRow(f, 'free'); else if (f.st === 'free' && f.pt > 5) showRow(f, 'show'); f.update(dt, { near: () => null }); if (f.st === 'show' && f.id === 'nasgor') flame(f); }
  for (const f of G.f) { f.update(dt, W); const r = f.row; if (!r || !f.visible) continue; if (r[18] & 1) fx.emit('fire', f.x, f.y + 0.9 + Math.random() * 0.6, f.z, 1); if (r[18] & 2 && Math.random() < 0.15) fx.emit('green', f.x, f.y + 1.7, f.z, 2); if ((f.st === 'spc' && f.mv === 'nasgor' && f.ct > 0.2 && f.ct < 1.5) || ((f.st === 'show' || f.st === 'win') && f.id === 'nasgor')) flame(f); if (f.st === 'spc' && (f.mv === 'gojek' || f.mv === 'sultan') && f.ct > 0.5 && f.ct < 2.1) fx.emit('dust', f.x, f.y + 0.1, f.z, f.mv === 'sultan' ? 2 : 1); }
  for (const m of G.items.values()) { const r = m.row; m.mode(r[6] >= 0); if (r[6] < 0) { const k = 1 - Math.exp(-20 * dt); m.x += (r[2] - m.x) * k; m.y += (r[3] - m.y) * k; m.z += (r[4] - m.z) * k; m.mesh.position.set(m.x, m.y, m.z); if (r[7]) { m.sp = (m.sp || 0) + dt * 7; } else m.sp = (m.sp || 0) * Math.exp(-14 * dt); const a = r[5] / 2, c = Math.cos(m.sp / 2), s = Math.sin(m.sp / 2); m.mesh.rotationQuaternion.set(Math.cos(a) * s, Math.sin(a) * c, -Math.sin(a) * s, Math.cos(a) * c); } else { m.x = m.mesh.position.x; m.y = m.mesh.position.y; m.z = m.mesh.position.z; } }
  const cr = G.crate; if (cr) { const r = cr.row, m = cr.m; cr.y += (r[2] - cr.y) * (1 - Math.exp(-20 * dt)); m.position.set(r[1], cr.y, r[3]); const a = r[4] ? G.time * 0.6 : 0; m.rotationQuaternion.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)); m.metadata.air(!!r[4]); }
  camera(dt); arena.update(dt); fx.update(dt); audio.crowd(arena.hype * (G.match ? 1 : 0.55)); scene.render(); ui.frame(G, dt);
  // turunkan resolusi otomatis bila perangkat kewalahan
  if (document.visibilityState === 'visible' && G.time > 4) { slowN = engine.getDeltaTime() > 30 ? slowN + 1 : Math.max(0, slowN - 0.4); if (slowN > 60 && scale < 1.8) { scale = Math.min(1.8, scale * 1.2); engine.setHardwareScalingLevel(scale); slowN = 0; if (scale > 1.5) arena.shadow.getShadowMap().refreshRate = 2; } }
});
const flame = (f) => { const h = f.handFrame('R'), q = h.q, v = [0, 0, 0.46], t = [2 * (q[1] * v[2]), -2 * (q[0] * v[2]), 0]; fx.emit('fire', h.p[0] + q[3] * t[0] - q[2] * t[1], h.p[1] + q[3] * t[1] + q[2] * t[0], h.p[2] + v[2] + q[0] * t[1] - q[1] * t[0], 2); };
addEventListener('resize', () => engine.resize());
ui.home(); connect(); await preview(ui.sel).catch((e) => { console.error(e); ui.toast('Model karakter gagal dimuat. Muat ulang halaman.'); }); $('#muat').classList.add('off'); setTimeout(() => $('#muat').remove(), 600);
for (const c of PICK) loadGeom(c.id).catch(() => {}); // muat sisanya di latar
if (location.hash === '#uji') window.KW = { G, engine, scene, cam, ui, send, arena, fx, SHOW, RING, esc, smooth, audio };
