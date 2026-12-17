// Obrolan suara tekan-untuk-bicara: WebRTC langsung antar pemain satu room, sinyal lewat WebSocket game.
// Bila WebRTC ke seorang pemain gagal tersambung (jaringan memblokir), suara ke pemain itu dialihkan lewat WebSocket game:
// audio 16 kHz µ-law, paket 100 ms (~16 KB/detik, hanya selama tombol bicara ditahan).
// Default mati. Saat aktif: musik mati; efek suara diredam selama ada yang bicara (lihat Audio.duck).
const RATE = 16000, FRAME = 1600, WAIT = 8000; // WAIT: batas tunggu WebRTC tersambung sebelum pindah ke jalur server
const DEC = new Float32Array(256).map((_, u) => { u = ~u & 0xff; const t = (((u & 0x0f) << 3) + 0x84) << ((u >> 4) & 7); return (u & 0x80 ? 0x84 - t : t - 0x84) / 32768; });
const enc = (f) => { let s = Math.round(Math.max(-1, Math.min(1, f)) * 32635); const sg = s < 0 ? 0x80 : 0; s = Math.min(32635, Math.abs(s)) + 0x84; let e = 7; for (let m = 0x4000; !(s & m) && e > 0; m >>= 1) e--; return ~(sg | (e << 4) | ((s >> (e + 3)) & 0x0f)) & 0xff; };
const $ = (q) => document.querySelector(q), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class Voice {
  constructor({ send, sendBin, audio, toast }) {
    Object.assign(this, { send, sendBin, audio, toast }); this.relay = new Set(); this.at = new Map(); this.buf = new Uint8Array(FRAME); this.k = 0; this.on = false; this.tx = false; this.me = null; this.ice = [{ urls: 'stun:stun.l.google.com:19302' }];
    this.pcs = new Map(); this.names = new Map(); this.talking = new Map(); this.muted = new Set();
    addEventListener('keydown', (e) => { if (e.code !== 'KeyV' || e.repeat || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !this.on) return; e.preventDefault(); this.ptt(true); });
    addEventListener('keyup', (e) => { if (e.code === 'KeyV') this.ptt(false); }); addEventListener('blur', () => this.ptt(false));
    const b = $('#ptt'); if (b) { b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); this.ptt(true); }); for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => this.ptt(false)); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
    $('#suara')?.addEventListener('click', (e) => { const n = e.target.closest('[data-nama]')?.dataset.nama; if (n) this.mute(n); });
  }
  get ok() { return !!(navigator.mediaDevices?.getUserMedia && window.RTCPeerConnection); }
  hello(m) { this.me = m.id; if (m.ice?.length) this.ice = m.ice; if (this.on) this.send({ t: 'vc', on: true }); }
  async enable(v) {
    if (v === this.on) return true;
    if (v) {
      if (!window.isSecureContext) { this.toast('Obrolan suara butuh alamat HTTPS (atau localhost).'); return false; }
      if (!this.ok) { this.toast('Browser ini tidak mendukung obrolan suara.'); return false; }
      const C = window.AudioContext || window.webkitAudioContext; this.ctx = C ? new C() : null; // dibuat selagi masih dalam ketukan pengguna (syarat iOS)
      try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch { this.ctx?.close(); this.ctx = null; this.toast('Izin mikrofon ditolak. Izinkan mikrofon di pengaturan browser lalu coba lagi.'); return false; }
      this.tap(); this.track = this.stream.getAudioTracks()[0]; this.track.enabled = false; this.on = true; this.audio.setVoice(true); this.send({ t: 'vc', on: true });
      this.toast(matchMedia('(pointer: coarse)').matches ? 'Obrolan suara nyala. Tahan tombol 🎤 untuk bicara.' : 'Obrolan suara nyala. Tahan V untuk bicara.');
    } else {
      this.ptt(false); this.on = false; for (const id of [...this.pcs.keys()]) this.drop(id); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = this.track = null;
      this.proc?.disconnect(); this.ctx?.close(); this.ctx = this.proc = null; this.relay.clear(); this.at.clear();
      this.talking.clear(); this.audio.setVoice(false); this.send({ t: 'vc', on: false });
    }
    document.body.classList.toggle('suara', this.on); this.paint(); return true;
  }
  // daftar pemain room berubah: sambung ke pemain lain yang suaranya aktif, putus dari yang tidak
  room(r) {
    const want = new Map(); for (const s of r?.slots ?? []) if (s && !s.bot && s.id && s.id !== this.me) { this.names.set(s.id, s.name); if (s.v && this.on) want.set(s.id, s.name); }
    document.body.classList.toggle('diroom', !!r);
    for (const id of [...this.pcs.keys()]) if (!want.has(id)) this.drop(id);
    for (const id of [...this.relay]) if (!want.has(id)) { this.relay.delete(id); this.at.delete(id); }
    for (const id of want.keys()) if (!this.pcs.has(id) && !this.relay.has(id) && this.me < id) this.call(id);
    for (const id of [...this.talking.keys()]) if (id !== this.me && !want.has(id)) this.talking.delete(id);
    this.paint();
  }
  peer(id) {
    let p = this.pcs.get(id); if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: this.ice }); p = { pc, q: [], el: null }; this.pcs.set(id, p);
    p.timer = setTimeout(() => { if (this.pcs.get(id) === p && pc.connectionState !== 'connected') this.useRelay(id); }, WAIT);
    if (this.track) pc.addTrack(this.track, this.stream);
    pc.onicecandidate = (e) => { if (e.candidate) this.send({ t: 'rtc', to: id, d: { c: e.candidate.toJSON() } }); };
    pc.ontrack = (e) => { const el = (p.el ??= document.createElement('audio')); el.autoplay = true; el.playsInline = true; el.hidden = true; el.srcObject = e.streams[0] ?? new MediaStream([e.track]); el.muted = this.muted.has(this.names.get(id)); document.body.append(el); el.play().catch(() => {}); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') clearTimeout(p.timer); else if (pc.connectionState === 'failed' && this.pcs.get(id) === p) this.useRelay(id); };
    return p;
  }
  async call(id) { const { pc } = this.peer(id); try { await pc.setLocalDescription(await pc.createOffer()); this.send({ t: 'rtc', to: id, d: { sdp: pc.localDescription.toJSON() } }); } catch { this.drop(id); } }
  async signal({ from, d }) {
    if (!this.on || !d) return; if (d.relay) return this.useRelay(from, false); if (this.relay.has(from)) return; const p = this.peer(from), { pc } = p;
    try {
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp); for (const c of p.q.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        if (d.sdp.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); this.send({ t: 'rtc', to: from, d: { sdp: pc.localDescription.toJSON() } }); }
      } else if (d.c) { if (pc.remoteDescription) await pc.addIceCandidate(d.c).catch(() => {}); else p.q.push(d.c); }
    } catch { /* sinyal usang dari sambungan sebelumnya */ }
  }
  drop(id) { const p = this.pcs.get(id); if (!p) return; this.pcs.delete(id); clearTimeout(p.timer); p.pc.close(); if (p.el) { p.el.srcObject = null; p.el.remove(); } }
  // WebRTC ke pemain ini gagal: kirim/terima suaranya lewat server. tell: beri tahu pihak lain agar ikut pindah.
  useRelay(id, tell = true) {
    if (this.relay.has(id) || !this.on) return; this.relay.add(id); this.drop(id); if (tell) this.send({ t: 'rtc', to: id, d: { relay: 1 } });
    this.toast(`Suara ke ${this.names.get(id) || 'pemain lain'} dialihkan lewat server.`);
  }
  // rekam mikrofon untuk jalur server: turunkan ke 16 kHz (rata-rata), ubah ke µ-law, kirim per 100 ms
  tap() {
    const c = this.ctx; if (!c?.createScriptProcessor) return; const src = c.createMediaStreamSource(this.stream), pr = (this.proc = c.createScriptProcessor(2048, 1, 1)), z = c.createGain(); z.gain.value = 0;
    let ph = 0, sum = 0, n = 0;
    pr.onaudioprocess = (e) => {
      if (!this.tx || !this.relay.size) { ph = sum = n = 0; return; } const x = e.inputBuffer.getChannelData(0), sr = c.sampleRate;
      for (let i = 0; i < x.length; i++) { sum += x[i]; n++; ph += RATE; if (ph >= sr) { ph -= sr; this.buf[this.k++] = enc(sum / n); sum = n = 0; if (this.k === FRAME) this.flush(); } }
    };
    src.connect(pr).connect(z).connect(c.destination);
  }
  // paket: [jumlah tujuan][id tujuan uint32 LE ...][audio µ-law]
  flush() {
    const to = [...this.relay].filter((id) => this.names.has(id)), k = this.k; this.k = 0; if (!to.length || !k) return;
    const b = new Uint8Array(1 + 4 * to.length + k), dv = new DataView(b.buffer); b[0] = to.length; to.forEach((id, i) => dv.setUint32(1 + 4 * i, id, true)); b.set(this.buf.subarray(0, k), 1 + 4 * to.length); this.sendBin(b);
  }
  // paket dari server: [id pengirim uint32 LE][audio µ-law]; diputar berurutan dengan penyangga kecil
  pcm(ab) {
    const c = this.ctx; if (!this.on || !c || ab.byteLength <= 4) return; if (c.state === 'suspended') c.resume(); const from = new DataView(ab).getUint32(0, true);
    if (!this.relay.has(from) && this.names.has(from)) this.useRelay(from, false); if (this.muted.has(this.names.get(from))) return;
    const u = new Uint8Array(ab, 4), b = c.createBuffer(1, u.length, RATE), d = b.getChannelData(0); for (let i = 0; i < u.length; i++) d[i] = DEC[u[i]];
    const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); const t = c.currentTime; let at = this.at.get(from) ?? 0; if (at < t + 0.03 || at > t + 1) at = t + 0.15;
    s.start(at); this.at.set(from, at + b.duration);
  }
  ptt(v) { if (!this.on) v = false; if (this.tx === v) return; this.tx = v; if (v) this.ctx?.resume(); else this.flush(); if (this.track) this.track.enabled = v; this.send({ t: 'bicara', on: v }); this.talk({ id: this.me, name: 'Kamu', on: v }); }
  talk({ id, name, on }) { if (id === this.me) name = 'Kamu'; else if (!this.on) return; if (on) this.talking.set(id, name); else this.talking.delete(id); this.paint(); }
  mute(name) { if (name === 'Kamu') return; if (this.muted.has(name)) this.muted.delete(name); else this.muted.add(name); for (const [id, p] of this.pcs) if (p.el) p.el.muted = this.muted.has(this.names.get(id)); this.paint(); }
  paint() {
    const live = [...this.talking.values()].filter((n) => !this.muted.has(n));
    this.audio.duck(this.on && live.length > 0); $('#ptt')?.classList.toggle('on', this.tx);
    const box = $('#suara'); if (box) box.innerHTML = this.on ? [...this.talking.values()].map((n) => `<button data-nama="${esc(n)}" class="${this.muted.has(n) ? 'bisu' : ''}" title="${n === 'Kamu' ? '' : 'Ketuk untuk bisukan/nyalakan'}">${this.muted.has(n) ? '🔇' : '🎤'} ${esc(n)}</button>`).join('') : '';
    document.querySelectorAll('.slot[data-nama]').forEach((e) => { const n = e.dataset.nama; e.classList.toggle('bicara', this.on && [...this.talking.entries()].some(([id, q]) => q === n || (id === this.me && e.classList.contains('aku')))); const b = e.querySelector('[data-bisu]'); if (b) b.textContent = this.muted.has(n) ? '🔇' : '🔊'; });
  }
}
