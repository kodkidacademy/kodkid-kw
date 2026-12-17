// Server KW: file statis + WebSocket di satu port.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PUB = path.join(ROOT, 'public');
if (fs.existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));
const db = await import('./db.js'), { Room, getRoom, roomCount } = await import('./rooms.js');
const PORT = +(process.env.PORT || 3000);
if (!fs.existsSync(path.join(PUB, 'game.js'))) { console.error('public/game.js belum ada. Jalankan: npm install && npm run build'); process.exit(1); }

const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream', '.png': 'image/png' };
const cache = new Map();
function file(p) { // cache di memori, dibaca ulang bila file berubah
  const st = fs.statSync(p), c = cache.get(p); if (c && c.m === st.mtimeMs) return c; const raw = fs.readFileSync(p), ext = path.extname(p), o = { m: st.mtimeMs, raw, gz: ext === '.woff2' || ext === '.png' ? null : zlib.gzipSync(raw, { level: 7 }), type: TYPE[ext] || 'application/octet-stream', tag: `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"` }; cache.set(p, o); return o;
}
const server = http.createServer(async (q, a) => {
  try {
    const url = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (url === '/api/leaderboard') { const r = await db.leaderboard(); a.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return a.end(JSON.stringify(r)); }
    if (q.method !== 'GET' && q.method !== 'HEAD') { a.writeHead(405); return a.end(); }
    const p = path.normalize(path.join(PUB, url === '/' ? 'index.html' : url)); if (!p.startsWith(PUB + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { a.writeHead(404); return a.end('404'); }
    const f = file(p), h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }; if (q.headers['if-none-match'] === f.tag) { a.writeHead(304, h); return a.end(); }
    const gz = f.gz && /gzip/.test(q.headers['accept-encoding'] || ''); if (gz) h['content-encoding'] = 'gzip'; const body = gz ? f.gz : f.raw; h['content-length'] = body.length; a.writeHead(200, h); a.end(q.method === 'HEAD' ? undefined : body);
  } catch { a.writeHead(400); a.end(); }
});

const online = new Map(); let seq = 0; // nickname -> client; seq = id klien untuk obrolan suara
// Obrolan suara: WebRTC antar pemain satu room; server hanya meneruskan sinyal. TURN opsional lewat .env.
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, ...(process.env.TURN_URL ? [{ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER || '', credential: process.env.TURN_PASS || '' }] : [])];
// Suara cadangan saat WebRTC gagal: [jumlah tujuan][id tujuan uint32 LE ...][audio µ-law] diteruskan sebagai [id pengirim uint32 LE][audio],
// hanya ke tujuan satu room yang suaranya aktif, dan hanya selama pengirim menahan tombol bicara.
function relayVoice(c, d) {
  const r = c.room, n = d[0], h = 1 + 4 * n; if (!r || !c.voice || !c.talk || !n || n > 8 || d.length <= h || d.length > h + 4000) return;
  const to = new Set(); for (let i = 0; i < n; i++) to.add(d.readUInt32LE(1 + 4 * i));
  const out = Buffer.allocUnsafe(4 + d.length - h); out.writeUInt32LE(c.id, 0); d.copy(out, 4, h);
  for (const q of r.humans()) if (q !== c && q.voice && to.has(q.id) && q.ws.readyState === 1 && q.ws.bufferedAmount < 65536) q.ws.send(out);
}
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16384 }); // SDP obrolan suara bisa beberapa KB
wss.on('connection', (ws) => {
  ws._socket?.setNoDelay(true); const c = { id: ++seq, voice: false, ws, name: null, pid: null, room: null, char: null, n: 0 }; ws.alive = true; const say = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o)), err = (msg) => msg && say({ t: 'err', msg });
  const rate = setInterval(() => { c.n = 0; }, 1000);
  ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
  ws.on('close', () => { clearInterval(rate); c.room?.remove(c); if (c.name && online.get(c.name.toLowerCase()) === c) online.delete(c.name.toLowerCase()); });
  ws.on('message', async (d, bin) => {
    if (++c.n > 150) return; if (bin) return relayVoice(c, d); let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; const r = c.room;
    if (m.t === 'i') return r?.input(c, m);
    if (m.t === 'vc') { c.voice = !!m.on; if (!c.voice) r?.talk(c, false); return r?.sync(); }
    if (m.t === 'rtc') { const to = r?.humans().find((q) => q.id === m.to); if (to && c.voice && to.voice && to.ws.readyState === 1 && m.d && typeof m.d === 'object') to.ws.send(JSON.stringify({ t: 'rtc', from: c.id, d: m.d })); return; }
    if (m.t === 'bicara') return c.voice && r?.talk(c, !!m.on);
    if (m.t === 'ping') return say({ t: 'pong', k: m.k });
    if (m.t === 'hello') {
      const name = String(m.name || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12); if (name.length < 2) return err('Nama minimal 2 huruf.'); const key = name.toLowerCase(), old = online.get(key);
      if (old && old !== c) { if (old.token && old.token === m.token) { old.ws.close(4001, 'ganti'); old.room?.remove(old); } else return err('Nama itu sedang dipakai pemain lain yang online. Pilih nama lain.'); }
      if (c.name) online.delete(c.name.toLowerCase()); c.name = name; c.token = String(m.token || '').slice(0, 40); online.set(key, c); c.pid = null; const p = await db.login(name); c.pid = p?.id ?? null; return say({ t: 'me', id: c.id, ice: ICE, name, stats: p && { wins: p.wins, losses: p.losses, pins: p.pins, kos: p.kos } });
    }
    if (!c.name) return err('Isi nama dulu.');
    switch (m.t) {
      case 'create': r?.remove(c); new Room().add(c, m.char); break;
      case 'quick': { r?.remove(c); const q = new Room(); q.config(m); q.add(c, m.char); q.fill(q.cfg.size); err(q.start()); break; }
      case 'join': { const q = getRoom(m.code); if (!q) return err('Room tidak ditemukan. Cek lagi kodenya.'); if (q === r) return; const e = q.sim ? 'Pertandingan sedang berlangsung. Tunggu selesai, lalu coba lagi.' : null; if (e) return err(e); r?.remove(c); err(q.add(c, m.char)); break; }
      case 'leave': r?.remove(c); say({ t: 'out' }); break;
      case 'char': { c.char = String(m.id); const s = r && !r.sim && r.slots.find((q) => q?.c === c); if (s && /^\w+$/.test(m.id)) { const { CHAR } = await import('../shared/characters.js'); if (Object.hasOwn(CHAR, m.id) && !CHAR[m.id].secret) { s.char = m.id; r.sync(); } } break; }
      case 'botchar': { const s = r && !r.sim && r.host === c && r.slots[m.i]; if (s?.bot) { s.char = r.freeChar(); r.sync(); } break; }
      case 'slot': r?.move(c, m.to | 0); break;
      case 'cfg': if (r?.host === c) r.config(m); break;
      case 'bot': if (r?.host === c) r.setBot(m.i | 0, !!m.on); break;
      case 'start': if (r?.host === c) err(r.start()); break;
      case 'skip': r?.trySkip(c); break;
      case 'stop': if (r?.host === c && r.sim?.endless) r.stop(); break;
    }
  });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 10000).unref();

await db.connect();
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} sudah dipakai. Ubah PORT di file .env lalu jalankan lagi.` : e); process.exit(1); });
server.listen(PORT, () => {
  console.log(`\n  KW - KONOHA WRESTLING\n  Di PC ini  : http://localhost:${PORT}`);
  try { for (const [n, l] of Object.entries(os.networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal) console.log(`  Satu WiFi  : http://${i.address}:${PORT}   (${n})`); } catch { /* sebagian hosting menutup daftar jaringan */ } console.log('');
});
export { roomCount };
