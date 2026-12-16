// Aturan & data gerakan. Dipakai server (simulasi) dan client (animasi), jadi waktunya selalu sama.
export const TICK = 30;
export const RING = 3.0;      // jarak tali dari tengah ring
export const APRON = 3.5;     // tepi panggung ring
export const RING_H = 1.0;    // tinggi kanvas
export const BARRIER = 6.6;   // pagar penonton
export const RAMP_W = 1.6;
export const RADIUS = 0.33;
export const LOCK_D = 0.74;   // jarak saat saling cengkeram

// dur = lama, hit = saat kena, range = jangkauan, r = reaksi lawan (light | heavy | launch), at = bagian yang kena
export const STRIKES = {
  jab: { dur: 0.4, hit: 0.14, range: 1.12, dmg: 3, r: 'light', at: 'head', step: 0.9 },
  hook: { dur: 0.48, hit: 0.18, range: 1.12, dmg: 4, r: 'light', at: 'side', step: 1.1 },
  upper: { dur: 0.72, hit: 0.27, range: 1.12, dmg: 7, r: 'heavy', at: 'chin', step: 1.4 },
  kick: { dur: 0.66, hit: 0.28, range: 1.3, dmg: 6, r: 'light', at: 'gut', step: 0.8 },
  line: { dur: 0.75, hit: 0.2, range: 1.3, dmg: 9, r: 'launch', at: 'head', step: 4.2 },
  dkick: { dur: 1.35, hit: 0.32, range: 1.5, dmg: 11, r: 'launch', at: 'head', step: 4.4 },
  stomp: { dur: 0.6, hit: 0.28, range: 1.2, dmg: 4, r: 'down', at: 'gut', step: 0.4 },
  elbow: { dur: 1.35, hit: 0.62, range: 1.35, dmg: 10, r: 'down', at: 'gut', step: 1.2 },
  wswing: { dur: 0.78, hit: 0.34, range: 1.55, dmg: 1, r: 'heavy', at: 'side', step: 1.0 },
  wsmash: { dur: 0.9, hit: 0.42, range: 1.5, dmg: 1.25, r: 'launch', at: 'head', step: 1.2 },
  knee: { dur: 0.42, hit: 0.18, range: 9, dmg: 4, r: 'hold', at: 'gut', step: 0 },
  katana: { dur: 0.7, hit: 0.3, range: 1.8, dmg: 12, r: 'heavy', at: 'side', step: 1.1 },
};

// Bantingan berpasangan. a/v: posisi akhir relatif penyerang (x kanan, z depan, yaw derajat), face 'u' telentang / 'd' tengkurap
export const PAIRS = {
  slam: { name: 'Body Slam', dur: 1.75, hit: 1.2, dmg: 13, v: { x: 0, z: 0.95, yaw: 270, face: 'u' } },
  choke: { name: 'Chokeslam', dur: 1.8, hit: 1.25, dmg: 15, v: { x: 0, z: 1.1, yaw: 180, face: 'u' } },
  suplex: { name: 'Suplex', dur: 1.85, hit: 1.45, dmg: 15, a: { x: 0, z: -0.5, yaw: 0, face: 'u' }, v: { x: 0, z: -1.95, yaw: 180, face: 'u' } },
  ddt: { name: 'DDT', dur: 1.3, hit: 0.88, dmg: 13, a: { x: 0, z: -0.45, yaw: 0, face: 'u' }, v: { x: 0.28, z: 0.2, yaw: 180, face: 'd' } },
  pile: { name: 'Piledriver', dur: 2.15, hit: 1.35, dmg: 17, v: { x: 0, z: 1.05, yaw: 180, face: 'd' } },
  cutter: { name: 'Cutter', dur: 1.25, hit: 0.8, dmg: 13, a: { x: 0, z: -0.2, yaw: 180, face: 'u' }, v: { x: 0.12, z: 1.15, yaw: 180, face: 'd' } },
  german: { name: 'German Suplex', dur: 1.6, hit: 1.15, dmg: 16, back: true, a: { x: 0, z: -0.35, yaw: 0, face: 'u' }, v: { x: 0, z: -1.95, yaw: 0, face: 'd' } },
};

export const SPECIALS = {
  polisi: { dur: 2.2 }, tentara: { dur: 1.9 }, dokter: { dur: 1.6 }, koruptor: { dur: 1.5 }, bakso: { dur: 1.8 },
  nasgor: { dur: 1.85 }, ketoprak: { dur: 1.75 }, gorengan: { dur: 1.4 }, gojek: { dur: 2.6 }, pegawai: { dur: 2.5 },
  preman: { dur: 2.2 }, parkir: { dur: 2.3 }, kost: { dur: 1.9 }, petani: { dur: 1.9 }, sultan: { dur: 2.6 },
  laba: { dur: 1.8 }, kalong: { dur: 1.8 }, ijo: { dur: 1.75 }, besi: { dur: 1.9 }, cakar: { dur: 2.5 },
};

// Senjata rahasia dari kotak kayu. shot = ditembakkan dengan tombol Pukul (dur = lama gerakan, at = saat keluar, cd = jeda tembak)
// fist = pukulan biasa jadi lebih sakit (mul), melee = sabetan senjata tajam
export const SECRET = {
  ak47: { name: 'AK-47', shot: { dur: 0.5, at: [0.06, 0.17, 0.28], cd: 0.15 } },
  bazoka: { name: 'Bazoka', shot: { dur: 0.9, at: [0.35], cd: 1.1 } },
  katana: { name: 'Katana', melee: 1 },
  tbesi: { name: 'Topeng Om Besi', shot: { dur: 0.7, at: [0.25], cd: 0.5 }, skill: 'Laser mata' },
  tlaba: { name: 'Topeng Laba-Laba', shot: { dur: 0.55, at: [0.2], cd: 0.7 }, skill: 'Tembak jaring' },
  gijo: { name: 'Sarung Tangan Si Ijo', fist: { mul: 2.1, up: 1 }, skill: 'Tangan raksasa' },
  gcakar: { name: 'Sarung Tangan Mas Cakar', fist: { mul: 1.7, bleed: 2.5 }, skill: 'Cakar panjang' },
  tkalong: { name: 'Topeng Bang Kalong', shot: { dur: 0.6, at: [0.22], cd: 0.5 }, skill: 'Lempar pisau rahasia' },
};
// Arena: ring sama persis, yang beda hanya latar & penonton. 'acak' diundi server saat mulai.
export const ARENAS = [['gedung', 'Gedung', 'Gedung KW'], ['pasar', 'Pasar', 'Pasar Tradisional'], ['mall', 'Mall', 'Dalam Mall'], ['gunung', 'Gunung', 'Pegunungan Sejuk']]; // [id, label menu, nama lengkap]
export const SW_TIME = 60;     // lama pakai senjata rahasia (detik)
export const CRATE_EVERY = 60; // kotak kayu jatuh tiap ... detik

// big = dipukul dari atas dua tangan; uses = tahan berapa pukulan
export const ITEMS = {
  kursi: { name: 'Kursi Lipat', dmg: 11, uses: 4, big: true, snd: 'besi' },
  meja: { name: 'Meja', dmg: 15, uses: 2, big: true, snd: 'kayu' },
  gas: { name: 'Gas Melon 3 Kg', dmg: 16, uses: 5, big: true, snd: 'gong' },
  panci: { name: 'Panci', dmg: 9, uses: 5, big: false, snd: 'besi' },
  bambu: { name: 'Pikulan Bambu', dmg: 10, uses: 4, big: false, snd: 'kayu' },
  tv: { name: 'TV Tabung', dmg: 17, uses: 1, big: true, snd: 'kaca' },
};

// lama state yang waktunya tetap
export const DUR = { hit: 0.42, heavy: 0.62, fall: 0.78, getup: 0.95, climb: 1.0, over: 0.95, corner: 1.0, dive: 0.8, pick: 0.45, throw: 0.5, taunt: 2.0, rebound: 0.32, miss: 0.5, kickout: 0.6, shove: 0.5, greed: 2.5, freeze: 1.7 };
export const ENTR = { walk: 3.5, dur: 7.2 };
