# KW - Konoha Wrestling

Game gulat 3D multiplayer (maks. 6 pemain, slot kosong bisa diisi bot). Babylon.js di browser, Node.js + WebSocket di server, MySQL untuk statistik.

## Mode

- **Rumble**: semua lawan semua. **Tag-Team**: 3 lawan 3.
- **Survival**: semua pemain satu tim melawan gelombang (wave) musuh acak, maksimal 6 musuh per wave dan makin sulit. Sesekali muncul karakter rahasia (Manusia Laba-Laba, Bang Kalong, Si Ijo Ngamuk, Om Besi, Mas Cakar). Tanpa endless, wave berlanjut sampai semua pemain tumbang; skornya wave yang dicapai. Dengan endless, pemain tidak bisa mati.
- **Arena**: Gedung, Pasar Tradisional, Dalam Mall, Pegunungan Sejuk, atau Acak. Dipilih di pengaturan Lawan Bot, atau oleh host di room. Yang berubah hanya latar dan penonton; ring tetap sama.
- **Kotak rahasia** (semua mode): tiap 1 menit kotak kayu jatuh di tengah ring. Tekan E di dekatnya untuk senjata rahasia acak (AK47, bazoka, katana, topeng laser, topeng jaring, sarung tangan raksasa, cakar, pisau rahasia) yang berlaku 1 menit. J untuk menembak/menyerang.

## Obrolan suara (tekan-untuk-bicara)

Default mati; nyalakan di menu atau lobby room lalu izinkan mikrofon. Suara hanya terkirim selama V (atau tombol 🎤 di layar sentuh) ditahan, dan hanya ke pemain satu room yang juga menyalakannya. Selama aktif musik entrance mati; efek suara, penonton, dan komentator diredam ke 40% saat ada yang bicara. Tiap pemain bisa dibisukan (tombol 🔊 di lobby atau ketuk namanya saat bicara). Suara dikirim langsung antar pemain (WebRTC, `client/voice.js`, sama dengan KR); server hanya meneruskan sinyal. Butuh HTTPS (atau localhost). Bila sebagian pemain di jaringan seluler/kantor tidak saling dengar, isi `TURN_URL`, `TURN_USER`, `TURN_PASS` di `.env` dengan server TURN. Bila WebRTC ke seorang pemain tetap gagal dalam 8 detik (mis. port UDP diblokir), suara ke pemain itu otomatis dialihkan lewat WebSocket game (audio 16 kHz µ-law, ~16 KB/detik per pembicara, hanya selama tombol bicara ditahan), jadi tetap terdengar walau tanpa TURN.

## Menjalankan

1. Nyalakan **MySQL** di XAMPP Control Panel. Database `kw_game` dan tabelnya dibuat otomatis. Tanpa MySQL game tetap jalan, hanya statistik yang tidak tersimpan.
2. Klik dua kali `mulai.bat`, atau jalankan `npm install` lalu `npm start`.
3. Buka `http://localhost:3000`. Alamat untuk HP di WiFi yang sama tercetak di jendela server.

Port dan akun MySQL diatur lewat file `.env` (contoh: `.env.example`).

## Struktur

| Folder | Isi |
| --- | --- |
| `shared/` | Aturan main: simulasi, bot, data karakter, jurus, barang |
| `server/` | HTTP, room WebSocket, MySQL |
| `client/` | Tampilan: animasi, arena, kamera, suara, menu |
| `tools/` | Pembuat model karakter, bundler, uji simulasi |
| `public/` | Hasil jadi yang dikirim ke browser |

## Mengubah sesuatu

- Keseimbangan karakter: `shared/characters.js`. Damage dan barang: `shared/moves.js`.
- Latar arena: `client/arena.js` (`THEME` dan fungsi `pasar()`, `mall()`, `gunung()`); daftar arena di `ARENAS` (`shared/moves.js`).
- Satu karakter saja setelah mengubah bentuknya: `node tools/bake.js <id>` (mis. `node tools/bake.js kost`).
- Setelah mengubah `client/` atau `shared/`: `npm run build:js`, lalu jalankan ulang server.
- Setelah mengubah bentuk karakter (`tools/models.js`): `npm run build` (sekitar 1 menit).
- Uji otomatis ratusan pertandingan bot: `npm test`.

## Memasang di VPS

Salin folder ini, jalankan `npm install && npm start` (pakai pm2 atau systemd supaya tetap hidup), isi `.env`, lalu arahkan domain lewat Nginx dengan header `Upgrade` aktif untuk `/ws`. Pakai HTTPS supaya layar penuh dan tombol Bagikan berfungsi di semua HP. Buat akun MySQL khusus, jangan `root` tanpa password.

## Memasang di cPanel (shared hosting)

Butuh menu **Setup Node.js App** (Node 20.12 ke atas) dan WebSocket. `npm run cpanel` membuat `kw-cpanel.zip`. Ekstrak ke folder aplikasi di luar document root subdomain, pakai `app.cjs` sebagai startup file, isi `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME` sebagai environment variable, lalu klik Run NPM Install dan Restart.
