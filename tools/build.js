// Bundel client (Babylon.js di-tree-shake) ke public/game.js dan salin font.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = (pkg, file, as) => { fs.mkdirSync(path.join(root, 'public/assets/fonts'), { recursive: true }); fs.copyFileSync(path.join(root, 'node_modules/@fontsource', pkg, 'files', file), path.join(root, 'public/assets/fonts', as)); };
font('lilita-one', 'lilita-one-latin-400-normal.woff2', 'lilita.woff2');
for (const w of [500, 700, 800]) font('barlow-condensed', `barlow-condensed-latin-${w}-normal.woff2`, `barlow-${w}.woff2`);

const r = await build({
  entryPoints: [path.join(root, 'client/main.js')], outfile: path.join(root, 'public/game.js'),
  bundle: true, minify: !process.argv.includes('--dev'), sourcemap: process.argv.includes('--dev') ? 'inline' : false,
  format: 'esm', target: 'es2022', logLevel: 'warning', metafile: true,
});
console.log('public/game.js', (Object.values(r.metafile.outputs)[0].bytes / 1024) | 0, 'KB');
