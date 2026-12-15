// File pembuka untuk cPanel ("Setup Node.js App"), yang memuat aplikasi dengan require().
// Di laptop atau VPS cukup: npm start
import('./server/index.js').catch((e) => { console.error(e); process.exit(1); });
