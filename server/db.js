// MySQL: membuat database & tabel otomatis. Bila MySQL mati, game tetap jalan tanpa statistik dan mencoba lagi berkala.
import mysql from 'mysql2/promise';

const CFG = { host: process.env.DB_HOST || '127.0.0.1', port: +(process.env.DB_PORT || 3306), user: process.env.DB_USER || 'root', password: process.env.DB_PASS || '' };
const NAME = (process.env.DB_NAME || 'kw_game').replace(/[^\w]/g, '');
let pool = null, busy = false, warned = false;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS players (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, nickname VARCHAR(16) NOT NULL UNIQUE,
    wins INT UNSIGNED NOT NULL DEFAULT 0, losses INT UNSIGNED NOT NULL DEFAULT 0, pins INT UNSIGNED NOT NULL DEFAULT 0, kos INT UNSIGNED NOT NULL DEFAULT 0,
    damage INT UNSIGNED NOT NULL DEFAULT 0, play_seconds INT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS matches (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, mode ENUM('rumble','tag','survival') NOT NULL, endless TINYINT(1) NOT NULL DEFAULT 0,
    finish VARCHAR(20) NULL, duration INT UNSIGNED NOT NULL DEFAULT 0, played_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, KEY (played_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS match_players (
    match_id INT UNSIGNED NOT NULL, slot TINYINT UNSIGNED NOT NULL, player_id INT UNSIGNED NULL, name VARCHAR(16) NOT NULL, is_bot TINYINT(1) NOT NULL DEFAULT 0,
    fighter VARCHAR(16) NOT NULL, team TINYINT UNSIGNED NOT NULL, place TINYINT UNSIGNED NULL, won TINYINT(1) NULL, damage INT UNSIGNED NOT NULL DEFAULT 0, pins INT UNSIGNED NOT NULL DEFAULT 0, kos INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (match_id, slot), KEY (player_id),
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE, FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  // pembaruan untuk database lama
  `ALTER TABLE matches MODIFY mode ENUM('rumble','tag','survival') NOT NULL`,
];
const COLUMNS = [`ALTER TABLE players ADD COLUMN best_wave SMALLINT UNSIGNED NOT NULL DEFAULT 0`];

export async function connect() {
  if (pool || busy) return !!pool; busy = true;
  try {
    const c = await mysql.createConnection({ ...CFG, connectTimeout: 4000 });
    await c.query(`CREATE DATABASE IF NOT EXISTS \`${NAME}\` CHARACTER SET utf8mb4`).catch((e) => { if (!/ACCESS_DENIED/.test(e.code)) throw e; }); await c.end(); // di hosting, database dibuat lewat panel
    const p = mysql.createPool({ ...CFG, database: NAME, connectionLimit: 5 }); for (const t of TABLES) await p.query(t);
    for (const t of COLUMNS) await p.query(t).catch((e) => { if (e.code !== 'ER_DUP_FIELDNAME') throw e; });
    pool = p; warned = false; console.log(`[db] MySQL tersambung: ${NAME}@${CFG.host}:${CFG.port}`);
  } catch (e) { if (!warned) { warned = true; console.warn(`[db] MySQL belum bisa dipakai (${e.code || e.message}). Game tetap jalan tanpa statistik; dicoba lagi tiap 15 detik.`); } }
  busy = false; return !!pool;
}
setInterval(connect, 15000).unref();

async function run(fn, fallback) {
  if (!pool) return fallback;
  try { return await fn(pool); } catch (e) { console.warn('[db]', e.code || e.message); if (['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ECONNRESET'].includes(e.code)) { pool.end().catch(() => {}); pool = null; } return fallback; }
}

export const login = (name) => run(async (db) => {
  await db.execute('INSERT INTO players (nickname) VALUES (?) ON DUPLICATE KEY UPDATE last_seen = CURRENT_TIMESTAMP', [name]);
  const [[r]] = await db.execute('SELECT id, wins, losses, pins, kos FROM players WHERE nickname = ?', [name]); return r;
}, null);

export const leaderboard = () => run(async (db) => {
  const [r] = await db.query('SELECT nickname, wins, losses, pins, kos, damage, best_wave FROM players WHERE wins + losses > 0 OR best_wave > 0 ORDER BY wins DESC, best_wave DESC, pins + kos DESC, damage DESC LIMIT 20'); return r;
}, null);

// rows: [{slot, pid, name, bot, char, team, place, won (null = endless), dmg, pins, kos}]
export const saveMatch = (m, rows) => run(async (db) => {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.execute('INSERT INTO matches (mode, endless, finish, duration) VALUES (?,?,?,?)', [m.mode, m.endless ? 1 : 0, m.how ?? null, Math.round(m.duration)]);
    for (const p of rows) {
      const won = p.won === null ? null : p.won ? 1 : 0;
      await c.execute('INSERT INTO match_players (match_id, slot, player_id, name, is_bot, fighter, team, place, won, damage, pins, kos) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [r.insertId, p.slot, p.pid ?? null, p.name, p.bot ? 1 : 0, p.char, p.team, p.place || null, won, Math.round(p.dmg), p.pins, p.kos]);
      if (p.pid) await c.execute('UPDATE players SET wins = wins + ?, losses = losses + ?, pins = pins + ?, kos = kos + ?, damage = damage + ?, play_seconds = play_seconds + ?, best_wave = GREATEST(best_wave, ?) WHERE id = ?', [won === 1 ? 1 : 0, won === 0 ? 1 : 0, p.pins, p.kos, Math.round(p.dmg), Math.round(m.duration), m.wave || 0, p.pid]);
    }
    await c.commit(); return true;
  } catch (e) { await c.rollback().catch(() => {}); throw e; } finally { c.release(); }
}, false);
