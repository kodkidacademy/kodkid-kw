// Membuat kw-cpanel.zip: hanya berkas yang dibutuhkan server, siap diunggah ke cPanel. Jalankan: npm run cpanel
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'kw-cpanel.zip');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kw-'));
try {
  for (const f of ['app.cjs', 'server', 'shared', 'public']) fs.cpSync(path.join(ROOT, f), path.join(tmp, f), { recursive: true });
  const { name, version, type, dependencies } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name, version, private: true, type, main: 'app.cjs', scripts: { start: 'node app.cjs' }, dependencies }, null, 2));
  fs.copyFileSync(path.join(ROOT, 'package-lock.json'), path.join(tmp, 'package-lock.json'));
  execSync('npm install --package-lock-only --no-audit --no-fund', { cwd: tmp, stdio: 'ignore' });
  fs.rmSync(OUT, { force: true });
  const win = process.platform === 'win32', list = fs.readdirSync(tmp);
  if (win) execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', OUT, '-C', tmp, ...list]); else execFileSync('zip', ['-qr', OUT, ...list], { cwd: tmp });
  console.log(`Jadi: ${OUT} (${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB)`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
