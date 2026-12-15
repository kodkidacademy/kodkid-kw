# KW - Konoha Wrestling

Game gulat 3D multiplayer (maks. 4 pemain, slot kosong bisa diisi bot). Babylon.js di browser, Node.js + WebSocket di server, MySQL untuk statistik.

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
- Setelah mengubah `client/` atau `shared/`: `npm run build:js`, lalu jalankan ulang server.
- Setelah mengubah bentuk karakter (`tools/models.js`): `npm run build` (sekitar 1 menit).
- Uji otomatis ratusan pertandingan bot: `npm test`.

## Memasang di VPS

Salin folder ini, jalankan `npm install && npm start` (pakai pm2 atau systemd supaya tetap hidup), isi `.env`, lalu arahkan domain lewat Nginx dengan header `Upgrade` aktif untuk `/ws`. Pakai HTTPS supaya layar penuh dan tombol Bagikan berfungsi di semua HP. Buat akun MySQL khusus, jangan `root` tanpa password.

## Memasang di cPanel (shared hosting)

Butuh menu **Setup Node.js App** (Node 20.12 ke atas) dan WebSocket. `npm run cpanel` membuat `kw-cpanel.zip`. Ekstrak ke folder aplikasi di luar document root subdomain, pakai `app.cjs` sebagai startup file, isi `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME` sebagai environment variable, lalu klik Run NPM Install dan Restart.
