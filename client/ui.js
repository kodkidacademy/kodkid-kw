// Menu, lobby, HUD, dan dialog (DOM biasa di atas kanvas).
import { PICK as CHARS, CHAR } from '../shared/characters.js';
import { SECRET, ARENAS } from '../shared/moves.js';

export const $ = (q, r = document) => r.querySelector(q);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const IC = {
  on: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 19V5L7.500 9.500zM15.500 8.500a5 5 0 010 7M18 6a9 9 0 010 12"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>', small: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>',
};
const TIM = ['#e2312d', '#1d5fd0'];

export class UI {
  constructor(o) {
    Object.assign(this, o); this.sel = CHAR[localStorage.kwChar] && !CHAR[localStorage.kwChar].secret ? localStorage.kwChar : CHARS[Math.floor(Math.random() * CHARS.length)].id; this.q = { mode: 'rumble', endless: false, time: 300, level: 1, size: 4, arena: 'gedung', ...JSON.parse(localStorage.kwQuick || '{}') }; this.pops = []; this.pan = $('#panel'); this.dlg = $('#dlg');
    $('#jejer').innerHTML = CHARS.map((c) => `<button role="option" data-c="${c.id}" style="--w:${c.color}">${c.name}</button>`).join(''); $('#jejer').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) this.choose(b.dataset.c); };
    document.querySelectorAll('[data-nav]').forEach((b) => { b.onclick = () => { const i = CHARS.findIndex((c) => c.id === this.sel); this.choose(CHARS[(i + +b.dataset.nav + CHARS.length) % CHARS.length].id); }; });
    const fs = $('#bPenuh'), draw = () => { fs.innerHTML = document.fullscreenElement || document.webkitFullscreenElement ? IC.small : IC.full; }; draw(); document.addEventListener('fullscreenchange', draw); document.addEventListener('webkitfullscreenchange', draw); fs.onclick = () => this.fullscreen();
    const sd = $('#bSuara'); sd.innerHTML = this.audio.vol > 0 ? IC.on : IC.off; sd.onclick = () => { this.audio.setVol(this.audio.vol > 0 ? 0 : 0.8); sd.innerHTML = this.audio.vol > 0 ? IC.on : IC.off; if (!this.audio.vol) window.speechSynthesis?.cancel(); };
    $('#bKeluar').onclick = () => this.confirmLeave(); this.dlg.addEventListener('click', (e) => { if (e.target === this.dlg || e.target.closest('[data-tutup]')) this.dlg.close(); }); $('#pilih').hidden = false; this.plate();
    addEventListener('click', (e) => { if (e.target.closest('button')) this.audio.click(); });
  }
  async fullscreen() {
    const d = document, e = d.documentElement; try {
      if (d.fullscreenElement || d.webkitFullscreenElement) await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else { const f = e.requestFullscreen || e.webkitRequestFullscreen; if (!f) return this.toast('Di iPhone: ketuk Bagikan, lalu Tambah ke Layar Utama untuk layar penuh.'); await f.call(e, { navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape').catch(() => {}); }
    } catch { this.toast('Browser ini menolak layar penuh.'); }
  }
  toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), 3200); }
  err() { this.wait = null; }
  online(v) { this.net = v; const e = $('#net'); if (e) e.hidden = v; }
  me(m) { const s = $('#rekor'); if (s) s.textContent = this.rekor(m); if (this.wait) { const f = this.wait; this.wait = null; f(); } }
  rekor(m) { return m?.stats ? `${m.stats.wins} menang, ${m.stats.losses} kalah, ${m.stats.pins} pin` : ''; }

  // ---------- pilih karakter
  choose(id) { this.sel = id; localStorage.kwChar = id; this.plate(); this.preview(id); if (this.G.room) this.send({ t: 'char', id }); }
  plate() {
    const c = CHAR[this.sel], v = (x, a, b) => Math.round(((x - a) / (b - a)) * 80 + 20) + '%'; const p = $('#plat'); p.style.setProperty('--w', c.color); p.innerHTML = `<h2>${c.name}</h2><div class="peran">${c.role}</div><p><b>${c.special}:</b> ${c.desc}</p><div class="stat"><span>Tenaga<i style="--v:${v(c.power, 0.95, 1.15)}"></i></span><span>Gesit<i style="--v:${v(c.speed, 0.84, 1.16)}"></i></span><span>Tahan<i style="--v:${v(c.hp, 88, 125)}"></i></span></div>`;
    document.querySelectorAll('#jejer button').forEach((b) => { const on = b.dataset.c === this.sel; b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  }
  seg(k, opts, v, dis) { return `<div class="seg" data-k="${k}">${opts.map(([x, t, s]) => `<button data-v="${x}" aria-pressed="${String(x) === String(v)}" ${dis ? 'disabled' : ''}>${t}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`; }
  settings(c, dis, quick) {
    const sv = c.mode === 'survival', tag = c.mode === 'tag', sizes = tag ? [[4, '2 vs 2'], [6, '3 vs 3']] : (sv ? [1, 2, 3, 4, 5, 6] : [2, 3, 4, 5, 6]).map((n) => [n, sv && n === 1 ? 'Sendiri' : String(n)]);
    return `<div class="atur"><div><b>Mode</b>${this.seg('mode', [['rumble', 'Rumble', 'semua lawan semua'], ['tag', 'Tag-Team', 'tim lawan tim'], ['survival', 'Survival', 'lawan gelombang']], c.mode, dis)}</div>
    ${quick ? `<div><b>${sv ? 'Jumlah anggota timmu (sisanya bot)' : 'Jumlah petarung'}</b>${this.seg('size', sizes, c.size, dis)}</div>` : ''}
    <button class="saklar" role="switch" data-endless aria-checked="${c.endless}" ${dis ? 'disabled' : ''}><i></i><span><b>Endless</b><small>${sv ? 'Pemain tidak bisa mati. Gelombang musuh tidak ada habisnya.' : 'Tanpa waktu dan tanpa nyawa. Tidak ada menang atau kalah.'}</small></span></button>
    ${c.endless || sv ? '' : `<div><b>Batas waktu</b>${this.seg('time', [[120, '2 mnt'], [180, '3 mnt'], [300, '5 mnt'], [600, '10 mnt']], c.time, dis)}</div>`}<div><b>${sv ? 'Bot teman' : 'Bot'}</b>${this.seg('level', [[0, 'Santai'], [1, 'Normal'], [2, 'Ganas']], c.level, dis)}</div>
    <div><b>Arena</b>${this.seg('arena', [...ARENAS.map(([id, n]) => [id, n]), ['acak', 'Acak']], c.arena ?? 'gedung', dis)}</div></div>`;
  }
  fixSize(c) { c.size = c.mode === 'tag' ? (c.size > 4 ? 6 : 4) : c.mode === 'rumble' ? Math.max(2, c.size || 4) : c.size || 1; }
  bindSettings(root, fn) { root.querySelectorAll('.seg button').forEach((b) => { b.onclick = () => { const k = b.closest('.seg').dataset.k; fn({ [k]: k === 'mode' || k === 'arena' ? b.dataset.v : +b.dataset.v }); }; }); const e = $('[data-endless]', root); if (e) e.onclick = () => fn({ endless: e.getAttribute('aria-checked') !== 'true' }); }

  // ---------- beranda
  login(then) { const n = $('#nama')?.value.trim() ?? localStorage.kwName; if (!n || n.length < 2) { this.toast('Isi nama dulu, minimal 2 huruf.'); $('#nama')?.focus(); return; } localStorage.kwName = n; if (this.G.me?.name === n) return then(); this.wait = then; this.send({ t: 'hello', name: n, token: this.token }); }
  home() {
    const code = new URLSearchParams(location.search).get('room') || ''; this.pan.innerHTML = `<h1 class="judul"><span>Konoha</span><span>Wrestling</span></h1><p>Polisi, koruptor, sampai abang gorengan. Semua naik ring.</p>
      <p id="net" style="color:var(--merah);font-weight:700" ${this.net !== false ? 'hidden' : ''}>Belum tersambung ke server. Mencoba lagi…</p>
      <label class="isi">Nama di ring<input type="text" id="nama" maxlength="12" placeholder="contoh: Ucok" autocomplete="off" value="${esc(localStorage.kwName || '')}"></label><small id="rekor" style="font-weight:700;color:var(--redup)">${this.rekor(this.G.me)}</small>
      <button class="btn m" id="cepat">Lawan Bot</button><button class="btn" id="buat">Buat Room Online</button>
      <div class="baris"><input type="text" id="kode" maxlength="4" placeholder="Kode room" autocapitalize="characters" autocomplete="off" aria-label="Kode room" value="${esc(code)}"><button class="btn h" id="gabung">Gabung</button></div>
      <div class="tautan"><button id="cara">Cara main</button><button id="skor">Papan skor</button><button id="grafis">Grafis: ${this.low ? 'Ringan' : 'Bagus'}</button>${this.vbtn()}</div>`;
    $('#cepat').onclick = () => this.login(() => this.quick()); $('#buat').onclick = () => this.login(() => this.send({ t: 'create', char: this.sel })); const join = () => { const k = $('#kode').value.trim().toUpperCase(); if (k.length !== 4) return this.toast('Kode room terdiri dari 4 karakter.'); this.login(() => this.send({ t: 'join', code: k, char: this.sel })); }; $('#gabung').onclick = join; $('#kode').onkeydown = (e) => { if (e.key === 'Enter') join(); }; $('#cara').onclick = () => this.help(); $('#skor').onclick = () => this.board(); $('#grafis').onclick = () => { localStorage.kwGrafis = this.low ? 'bagus' : 'ringan'; location.reload(); }; this.vbind(() => this.home()); this.pan.scrollTop = 0;
  }
  quick() {
    const draw = () => { this.fixSize(this.q); this.stage?.(this.q.arena); this.pan.innerHTML = `<h2>Lawan Bot</h2><p>${this.q.mode === 'survival' ? 'Kamu dan tim bot melawan gelombang musuh. Kadang muncul musuh rahasia!' : 'Pilih karakter di kanan, atur pertandingan, lalu naik ring.'}</p>${this.settings(this.q, false, true)}<div class="kaki baris"><button class="btn p" id="balik" style="flex:.5">Kembali</button><button class="btn m" id="gas">Naik Ring</button></div>`; this.bindSettings(this.pan, (p) => { Object.assign(this.q, p); localStorage.kwQuick = JSON.stringify(this.q); draw(); }); $('#balik').onclick = () => this.home(); $('#gas').onclick = () => this.send({ t: 'quick', char: this.sel, ...this.q }); }; draw();
  }
  // ---------- lobby
  room(r) {
    const tag = r.cfg.mode === 'tag', sv = r.cfg.mode === 'survival', me = r.slots[r.you]; if (me && me.char !== this.sel) { this.sel = me.char; this.plate(); this.preview(me.char); } const st = this.pan.scrollTop, n = r.slots.filter(Boolean).length; this.stage?.(r.cfg.arena);
    const slot = (s, i) => { const w = tag ? TIM[i < 3 ? 0 : 1] : s ? CHAR[s.char].color : '#b9bdcc'; const act = s ? (s.bot && r.host ? `<button class="btn p" data-off="${i}">Hapus</button>` : s.host ? '<small>Tuan rumah</small>' : '') : `<span class="baris">${r.host ? `<button class="btn" data-on="${i}">+ Bot</button>` : ''}</span>`; const pindah = tag && i !== r.you && (!s || s.bot) ? `<button class="btn p" data-ke="${i}">Pindah</button>` : ''; const mic = s?.v ? '<span class="mic" title="Obrolan suara aktif">🎤</span>' : '', bisu = s?.v && i !== r.you && this.voice?.on ? `<button class="btn" data-bisu="${esc(s.name)}" aria-label="Bisukan ${esc(s.name)}">${this.voice.muted.has(s.name) ? '🔇' : '🔊'}</button>` : ''; return `<div class="slot ${i === r.you ? 'aku' : ''}" ${s && !s.bot ? `data-nama="${esc(s.name)}"` : ''} style="--w:${w}"><div style="min-width:0"><b>${s ? esc(s.name) : 'Kosong'}${mic}</b><small>${s ? CHAR[s.char].role + (s.bot ? ', bot' : '') : 'menunggu pemain'}</small></div><span class="baris">${bisu}${pindah}${act}</span></div>`; };
    const S = r.slots.map(slot); this.pan.innerHTML = `<div><b>Kode room</b><div class="kode"><output>${r.code}</output><button class="btn p" id="salin">Bagikan</button></div></div>
      <div class="slots">${tag ? `<div class="tim" style="color:${TIM[0]}">Tim Merah</div>${S.slice(0, 3).join('')}<div class="tim" style="color:${TIM[1]}">Tim Biru</div>${S.slice(3).join('')}` : `${sv ? '<div class="tim">Satu tim melawan gelombang musuh</div>' : ''}${S.join('')}`}</div>${this.voice?.ok ? `<div class="tautan" style="margin-top:0">${this.vbtn()}</div>` : ''}${this.settings(r.cfg, !r.host)}
      <div class="kaki baris"><button class="btn p" id="keluar" style="flex:.5">Keluar</button>${r.host ? `<button class="btn m" id="mulai" ${n < 2 && !tag && !sv ? 'disabled' : ''}>Mulai</button>` : '<b style="flex:1;text-align:center">Menunggu tuan rumah memulai</b>'}</div>`; this.pan.scrollTop = st;
    if (r.host) this.bindSettings(this.pan, (p) => this.send({ t: 'cfg', ...p })); this.pan.querySelectorAll('[data-on]').forEach((b) => { b.onclick = () => this.send({ t: 'bot', i: +b.dataset.on, on: true }); }); this.pan.querySelectorAll('[data-off]').forEach((b) => { b.onclick = () => this.send({ t: 'bot', i: +b.dataset.off, on: false }); }); this.pan.querySelectorAll('[data-ke]').forEach((b) => { b.onclick = () => this.send({ t: 'slot', to: +b.dataset.ke }); });
    this.pan.querySelectorAll('[data-bisu]').forEach((b) => { b.onclick = () => this.voice.mute(b.dataset.bisu); }); this.vbind(() => this.G.room && this.room(this.G.room)); this.voice?.paint();
    $('#keluar').onclick = () => this.send({ t: 'leave' }); if ($('#mulai')) $('#mulai').onclick = () => this.send({ t: 'start' }); $('#salin').onclick = async () => { const u = `${location.origin}${location.pathname}?room=${r.code}`; try { if (navigator.share) await navigator.share({ title: 'KW - Konoha Wrestling', text: `Naik ring! Kode room: ${r.code}`, url: u }); else { await navigator.clipboard.writeText(u); this.toast('Tautan room disalin.'); } } catch (e) { if (e.name !== 'AbortError') this.toast(`Kirim kode ini ke teman: ${r.code}`); } };
  }

  vbtn() { return this.voice?.ok ? `<button id="vc">Obrolan suara: ${this.voice.on ? 'Nyala' : 'Mati'}</button>` : ''; }
  vbind(re) { const b = $('#vc'); if (b) b.onclick = async () => { b.disabled = true; await this.voice.enable(!this.voice.on); re(); }; }

  // ---------- dialog
  open(h) { this.dlg.innerHTML = h; if (!this.dlg.open) this.dlg.showModal(); this.dlg.scrollTop = 0; }
  help() {
    const t = (k, d) => `<div><kbd>${k}</kbd><span>${d}</span></div>`; this.open(`<h2>Cara main</h2><div class="tuts">${t('W A S D', 'Gerak. Panah atau joystick juga bisa.')}${t('Shift', 'Lari. Di HP: dorong joystick sampai mentok.')}${t('J', '<b>Pukul.</b> Tekan beruntun untuk kombo, sambil lari untuk clothesline atau dropkick.')}${t('K', '<b>Banting.</b> Cengkeram lawan, lalu tekan lagi. Tambah arah depan, belakang, atau samping untuk bantingan lain. Dari belakang: german suplex.')}${t('L', '<b>Tangkis.</b> Tepat waktu membuat lawan goyah. Saat dicengkeram: membalik kuncian.')}${t('E', '<b>Aksi.</b> Pin lawan terkapar, ambil atau taruh barang, keluar masuk ring di dekat tali, panjat sudut ring.')}${t('Spasi', '<b>Jurus spesial</b> saat bar kuning penuh.')}${t('T', '<b>Gaya.</b> Mengisi bar kuning.')}${t('V', '<b>Bicara</b> (tahan) saat obrolan suara nyala.')}</div>
      <h3>Menang</h3><p>Pin lawan sampai hitungan ketiga, atau KO saat darahnya habis dengan serangan keras. Saat di-pin, hentak tombol apa saja secepatnya. Waktu habis: sisa darah terbanyak menang. Di Tag-Team, satu pin atau KO memenangkan tim.</p><h3>Barang</h3><p>Kursi, meja, gas melon, panci, pikulan, dan TV bisa dipukulkan (J) atau dilempar (K). Banting lawan ke atas meja supaya hancur dan darahnya berkurang lebih banyak.</p>
      <h3>Kotak rahasia</h3><p>Setiap 1 menit, kotak kayu berparasut jatuh di tengah ring. Dekati lalu tekan Aksi (E) untuk membukanya. Isinya senjata rahasia acak yang bisa dipakai selama 1 menit dengan tombol Pukul (J): ${Object.values(SECRET).map((w) => w.name).join(', ')}.</p>
      <h3>Survival</h3><p>Semua pemain satu tim melawan gelombang musuh. Tiap gelombang, jumlah dan kekuatan musuh berbeda. Sesekali muncul musuh rahasia yang jauh lebih kuat. Tim kalah jika semua anggotanya tersingkir; skornya adalah gelombang terjauh. Di mode Endless, pemain tidak bisa mati.</p>
      <h3>Obrolan suara</h3><p>Nyalakan <b>Obrolan suara</b> di menu atau di lobby room, lalu izinkan mikrofon. Suaramu hanya terkirim selama kamu <b>menahan V</b> (atau tombol 🎤 di layar sentuh), dan hanya terdengar oleh pemain di room yang sama yang juga menyalakan obrolan suara. Selama obrolan suara nyala, musik entrance dimatikan; efek suara dan penonton dikecilkan saat ada yang bicara. Ketuk nama pemain (atau tombol 🔊 di lobby) untuk membisukannya. Pakai headset supaya suara game tidak ikut terdengar teman. Butuh alamat HTTPS.</p><button class="btn" data-tutup>Paham</button>`);
  }
  async board() { this.open('<h2>Papan skor</h2><p>Memuat…</p>'); let r; try { r = await (await fetch('api/leaderboard')).json(); } catch { r = null; } const me = this.G.me?.name?.toLowerCase(); this.open(`<h2>Papan skor</h2>${r === null ? '<p>Database MySQL belum tersambung, jadi skor belum bisa ditampilkan. Nyalakan MySQL di XAMPP; server akan menyambung sendiri.</p>' : r.length ? `<table><tr><th>Nama</th><th>Menang</th><th>Kalah</th><th>Pin</th><th>KO</th><th>Wave</th></tr>${r.map((p, i) => `<tr class="${p.nickname.toLowerCase() === me ? 'aku' : ''}"><td>${i + 1}. ${esc(p.nickname)}</td><td>${p.wins}</td><td>${p.losses}</td><td>${p.pins}</td><td>${p.kos}</td><td>${p.best_wave ?? 0}</td></tr>`).join('')}</table>` : '<p>Belum ada pertandingan tercatat. Jadilah yang pertama.</p>'}<button class="btn" data-tutup>Tutup</button>`); }
  confirmLeave() { const e = this.G.match?.cfg.endless && this.G.room?.host; this.open(`<h2>${e ? 'Akhiri sesi endless?' : 'Keluar dari pertandingan?'}</h2><p>${e ? 'Semua pemain kembali ke room.' : 'Bot akan menggantikanmu sampai pertandingan selesai.'}</p><div class="baris"><button class="btn p" data-tutup>Lanjut Main</button><button class="btn m" id="ya">${e ? 'Akhiri' : 'Keluar'}</button></div>`); $('#ya').onclick = () => { this.dlg.close(); this.leave(); }; }
  result(m, pl, me) {
    const sv = m.mode === 'survival', w = m.winners, win = w.includes(me), names = w.map((i) => esc(pl[i].name)).join(' & '), rows = [...m.rows].sort((a, b) => (m.endless || sv ? b.dmg - a.dmg : (a.place || 9) - (b.place || 9) || b.dmg - a.dmg));
    const head = sv ? `<div class="menang">${m.endless ? 'Sesi selesai' : 'Tim tumbang'}</div><p><b>Bertahan sampai wave ${m.wave}, ${m.kills} musuh dikalahkan.</b></p>` : `<div class="menang">${m.endless ? 'Sesi selesai' : win ? 'Kamu menang!' : names + ' menang'}</div>${m.how ? `<p><b>${{ PIN: 'Lewat pin tiga hitungan', KO: 'Lewat KO', 'WAKTU HABIS': 'Waktu habis, darah terbanyak menang' }[m.how] ?? ''}</b></p>` : ''}`;
    this.open(`${head}
      <table><tr><th>Petarung</th><th>Kerusakan</th><th>Pin</th><th>KO</th></tr>${rows.map((r) => `<tr class="${r.slot === me ? 'aku' : ''}"><td>${w.includes(r.slot) ? '★ ' : ''}${esc(r.name)} <small>${CHAR[r.char].role}</small></td><td>${Math.round(r.dmg)}</td><td>${r.pins}</td><td>${r.kos}</td></tr>`).join('')}</table><button class="btn m" data-tutup style="width:100%">Kembali ke Room</button>`);
  }

  // ---------- HUD
  startMatch(m) {
    this.dlg.close(); $('#menu').hidden = true; $('#hud').hidden = false; $('#bKeluar').hidden = false; document.body.classList.add('main'); $('#besar').innerHTML = ''; $('#tags').innerHTML = ''; this.pops = []; $('#mash').hidden = true; $('#jam').textContent = ''; $('#skip').textContent = 'Lewati'; $('#kartu').hidden = true; $('#kontrol').style.visibility = 'hidden';
    const tag = m.cfg.mode === 'tag', list = m.players.map((p, i) => ({ p, i })).filter((q) => !q.p.enemy), half = Math.ceil(list.length / 2), K = $('#kartu');
    K.style.gridTemplateColumns = `repeat(${half}, minmax(0, 1fr)) 96px repeat(${half}, minmax(0, 1fr))`;
    K.innerHTML = list.map(({ p, i }, k) => `<div class="krt ${i === m.me ? 'aku' : ''}" style="--w:${tag ? TIM[p.team] : CHAR[p.char].color};grid-column:${k < half ? k + 1 : k + 2}"><header><b>${esc(p.name)}</b><small></small></header><div class="bar"><u></u><i></i></div><div class="met"><i></i></div></div>`).join('');
    this.kr = []; [...K.querySelectorAll('.krt')].forEach((e, k) => { this.kr[list[k].i] = { e, hp: $('.bar i', e), gh: $('.bar u', e), mt: $('.met i', e), sm: $('small', e) }; });
    this.tg = m.players.map((p, i) => { const d = document.createElement('div'); $('#tags').append(d); return d; }); this.roster(m); $('#senjata').hidden = true;
  }
  roster(m) { // nama di atas kepala; musuh survival berganti tiap wave
    const tag = m.cfg.mode === 'tag'; this.tg?.forEach((d, i) => { const p = m.players[i]; d.textContent = p.name; d.className = i === m.me ? 'aku' : p.enemy ? (CHAR[p.char].secret ? 'musuh rahasia' : 'musuh') : ''; d.style.color = tag ? (p.team ? '#8fc0ff' : '#ff9b94') : ''; });
  }
  endMatch() { $('#menu').hidden = false; $('#hud').hidden = true; $('#bKeluar').hidden = true; document.body.classList.remove('main'); $('#tags').innerHTML = ''; this.tg = null; this.pops = []; if (!this.G.room) this.home(); }
  entrance(p, c) { const e = $('#masuk'); e.hidden = true; $('#kartu').hidden = !!p; $('#kontrol').style.visibility = p ? 'hidden' : ''; if (!p) return; void e.offsetWidth; e.hidden = false; e.style.setProperty('--w', c.color); $('h2', e).textContent = c.name; $('p', e).textContent = `${c.role}, dimainkan ${p.name}`; }
  hud(s, m) {
    s.f.forEach((r, i) => { const k = this.kr[i]; if (!k) return; const max = m.players[i].max, h = r[12] / max, al = r[18] & 4; k.hp.style.transform = k.gh.style.transform = `scaleX(${h})`; k.mt.style.transform = `scaleX(${r[14] / 100})`; const t = m.cfg.endless ? `${Math.round(r[20])}` : al ? '' : 'KELUAR'; if (k.sm.textContent !== t) k.sm.textContent = t; k.e.classList.toggle('low', al && h < 0.25 && !m.cfg.endless); k.e.classList.toggle('penuh', r[14] >= 100); k.e.classList.toggle('mati', !al); });
    const t = Math.ceil(s.T), foes = s.f.filter((r, i) => m.players[i].enemy && r[18] & 4).length, j = m.cfg.mode === 'survival' ? `WAVE ${s.wv || 1}<small>${m.cfg.endless ? 'ENDLESS · ' : ''}${s.wv ? foes + ' musuh' : 'bersiap'}</small>` : m.cfg.endless ? '∞<small>ENDLESS</small>' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; if (this.jt !== j) { this.jt = j; $('#jam').innerHTML = j; } const r = s.f[m.me], pn = r[6] === 'pinned'; $('#mash').hidden = !pn; if (pn) $('#mash i').style.transform = `scaleX(${r[19]})`; const bs = $('.k-s'); bs.style.setProperty('--m', r[14] / 100); bs.classList.toggle('penuh', r[14] >= 100);
    // petunjuk sesuai keadaan
    const sw = r[23] && SECRET[r[23]], swe = $('#senjata'); swe.hidden = !sw; if (sw) { const h = `${esc(sw.name)} <b>0:${String(r[24]).padStart(2, '0')}</b>`; if (swe.innerHTML !== h) swe.innerHTML = h; swe.classList.toggle('habis', r[24] <= 10); }
    const ba = $('.k-a'), bt = sw?.shot ? 'Tembak' : 'Pukul'; if (ba.textContent !== bt) ba.textContent = bt;
    const st = r[6], near = (f) => s.f.some((o, i) => i !== m.me && o[17] === r[17] && (m.cfg.mode === 'rumble' || m.players[i].team !== m.players[m.me].team) && f(o) && Math.hypot(o[0] - r[0], o[2] - r[2]) < 1.5); let u = 'Aksi', hint = ''; const mx = Math.max(Math.abs(r[0]), Math.abs(r[2])), mn = Math.min(Math.abs(r[0]), Math.abs(r[2]));
    if (s.ph !== 'fight') hint = ''; else if (st === 'free') { if (!r[15] && r[17] && near((o) => o[6] === 'down')) u = 'Pin'; else if (s.cr && !s.cr[4] && r[17] && Math.hypot(s.cr[1] - r[0], s.cr[3] - r[2]) < 1.25) u = 'Buka'; else if (!r[15] && !r[23] && s.it.some((i) => i[6] < 0 && !i[7] && Math.abs(i[3] - r[1]) < 0.5 && Math.hypot(i[2] - r[0], i[4] - r[2]) < 1.15)) u = 'Ambil'; else if (r[17] && mn > 1.95 && !r[15]) u = 'Panjat'; else if (r[17] && mx > 2.25) u = 'Keluar'; else if (!r[17] && mx < 4.6) u = 'Masuk'; else if (r[15]) u = 'Taruh'; if (u !== 'Aksi') hint = `<kbd>E</kbd>${{ Pin: 'Pin lawan', Buka: 'Buka kotak rahasia', Ambil: 'Ambil barang', Panjat: 'Panjat sudut', Keluar: 'Keluar ring', Masuk: 'Masuk ring', Taruh: 'Taruh barang' }[u]}`; if (r[14] >= 100) hint += `<kbd>Spasi</kbd>${CHAR[m.players[m.me].char].special}`; if (r[15]) hint += '<kbd>J</kbd>Pukulkan<kbd>K</kbd>Lempar'; else if (sw?.shot) hint += '<kbd>J</kbd>Tembak'; }
    else if (st === 'lock') hint = r[8] === 'a' ? '<kbd>K</kbd>Banting (+ arah)<kbd>J</kbd>Lutut' : '<kbd>L</kbd>Balik kuncian'; else if (st === 'corner') hint = '<kbd>J</kbd>Terjun'; else if (st === 'down') hint = '<kbd>J</kbd>Cepat bangun';
    const bu = $('.k-u'); if (bu.textContent !== u) bu.textContent = u; if (this.ht !== hint) { this.ht = hint; $('#hint').innerHTML = hint; }
  }
  big(t, d = 1.1, cls = '') { const e = document.createElement('div'); e.className = cls; e.style.setProperty('--d', d + 's'); e.textContent = t; const b = $('#besar'); if (!cls.includes('kecil')) b.innerHTML = ''; b.append(e); setTimeout(() => e.remove(), d * 1000); }
  move(n, t) { const b = $('#besar'); b.querySelectorAll('.kecil').forEach((x) => x.remove()); this.big(n ? `${n}: ${t}` : t, 1.5, 'kecil'); }
  dmg(x, y, z, v, big) { if (this.pops.length > 14) this.pops.shift().e.remove(); const e = document.createElement('span'); e.textContent = v; if (big || v >= 8) e.className = 'besar'; $('#tags').append(e); this.pops.push({ e, x: x + (Math.random() - 0.5) * 0.3, y, z, t: 0 }); }
  frame(G, dt) {
    if (!this.tg) return; const show = G.snap && G.snap.ph !== 'entrance'; G.f.forEach((f, i) => { const d = this.tg[i]; if (!d) return; if (!show || !f.visible || !f.row || !(f.row[18] & 4)) { d.style.display = 'none'; return; } const h = f.body.sol.wp[4], [x, y, z] = this.project(f.mesh.position.x, f.mesh.position.y + Math.max(0.5, h[1]) + 0.42, f.mesh.position.z); d.style.display = z > 0 && z < 1 ? '' : 'none'; d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; });
    this.pops = this.pops.filter((p) => { p.t += dt; if (p.t > 0.8) { p.e.remove(); return false; } const [x, y] = this.project(p.x, p.y + p.t * 0.7, p.z); p.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.15 - p.t) * 5})`; p.e.style.opacity = p.t > 0.5 ? (0.8 - p.t) / 0.3 : 1; return true; });
  }
}
