// Lokaler Testserver ohne Vercel: node dev/server.js  (Redis wird im Speicher simuliert)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +process.env.PORT || 3000;

// Mini-Redis (nur die genutzten Befehle) über die Upstash-REST-Schnittstelle
const db = new Map();
const hash = (k) => (db.has(k) ? db.get(k) : db.set(k, new Map()).get(k));
function run([cmd, ...a]) {
  switch (cmd.toUpperCase()) {
    case 'GET': return db.get(a[0]) ?? null;
    case 'SET': db.set(a[0], a[1]); return 'OK';
    case 'DEL': return +db.delete(a[0]);
    case 'INCR': { const v = (+db.get(a[0]) || 0) + 1; db.set(a[0], String(v)); return v; }
    case 'EXPIRE': return 1;
    case 'HSET': { const h = hash(a[0]); for (let i = 1; i < a.length; i += 2) h.set(a[i], a[i + 1]); return 1; }
    case 'HDEL': return +hash(a[0]).delete(a[1]);
    case 'HGETALL': return [...hash(a[0])].flat();
    case 'HMGET': return a.slice(1).map((f) => hash(a[0]).get(f) ?? null);
    default: return { error: 'unknown ' + cmd };
  }
}
const redisSrv = http.createServer(async (req, res) => {
  let b = ''; for await (const c of req) b += c;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(JSON.parse(b).map((c) => { const r = run(c); return r && r.error ? r : { result: r }; })));
});
await new Promise((r) => redisSrv.listen(0, r));
process.env.KV_REST_API_URL = 'http://127.0.0.1:' + redisSrv.address().port;
process.env.KV_REST_API_TOKEN = 'dev';
process.env.DASHBOARD_PASSWORD ??= 'test';
process.env.HEALTH_TOKEN ??= 'health-test';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    const file = path.join(root, u.pathname + '.js');
    if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
    req.query = Object.fromEntries(u.searchParams);
    // Vercel setzt Secure-Cookies auch lokal; für http:// Secure entfernen
    const set = res.setHeader.bind(res);
    res.setHeader = (k, v) => set(k, k.toLowerCase() === 'set-cookie' ? String(v).replace('; Secure', '') : v);
    try { await (await import(file)).default(req, res); } catch (e) { console.error(e); res.statusCode = 500; res.end(String(e)); }
    return;
  }
  let p = path.join(root, 'public', u.pathname === '/' ? 'index.html' : u.pathname);
  if (!p.startsWith(path.join(root, 'public')) || !fs.existsSync(p)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log('Dashboard läuft auf http://localhost:' + PORT + '  (Passwort: ' + process.env.DASHBOARD_PASSWORD + ')'));
