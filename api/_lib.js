// Gemeinsame Helfer: Redis (Upstash REST), Login-Cookie, JSON-Antworten.
import crypto from 'node:crypto';

export const COLLECTIONS = ['trades', 'tx', 'todos', 'health', 'wo'];

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export function configError() {
  if (!REDIS_URL || !REDIS_TOKEN) return 'Datenbank fehlt: Upstash Redis in Vercel verbinden (Storage → Upstash for Redis).';
  if (!process.env.DASHBOARD_PASSWORD) return 'Umgebungsvariable DASHBOARD_PASSWORD fehlt.';
  return null;
}

// Mehrere Redis-Befehle in einem Request.
export async function redis(...commands) {
  const r = await fetch(REDIS_URL.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + REDIS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error('Redis ' + r.status + ': ' + (await r.text()).slice(0, 200));
  const out = await r.json();
  for (const x of out) if (x.error) throw new Error('Redis: ' + x.error);
  return out.map((x) => x.result);
}

const colKey = (c) => 'col:' + c;
export { colKey };

// ---------- Login ----------
const COOKIE = 'dash_sess';
const MAX_AGE = 180 * 24 * 3600; // 180 Tage

function secret() {
  // Eigenes Secret optional; sonst aus dem Passwort abgeleitet (Passwort ändern = alle abmelden).
  return process.env.SESSION_SECRET || crypto.createHash('sha256').update('dash-session:' + process.env.DASHBOARD_PASSWORD).digest('hex');
}
const sign = (v) => crypto.createHmac('sha256', secret()).update(v).digest('base64url');

export function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

export function sessionCookie() {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return `${COOKIE}=${exp}.${sign(exp)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export function isAuthed(req) {
  const raw = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (!raw) return false;
  const [exp, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!exp || !sig || +exp < Date.now() / 1000) return false;
  return safeEqual(sig, sign(exp));
}

// Schreibende Requests nur als JSON vom eigenen Origin (Schutz gegen CSRF).
export function isSameOriginJson(req) {
  if (!/application\/json/.test(req.headers['content-type'] || '')) return false;
  const origin = req.headers.origin;
  return !origin || origin === 'https://' + req.headers.host || origin === 'http://' + req.headers.host;
}

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export async function readJson(req, limit = 8 * 1024 * 1024) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > limit) throw new Error('Request zu groß');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
