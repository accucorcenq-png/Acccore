// Trade-Screenshots. POST {type, data(base64)} -> {id}; GET ?id=... -> Bild.
import crypto from 'node:crypto';
import { configError, redis, isAuthed, isSameOriginJson, send, readJson } from './_lib.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default async function handler(req, res) {
  const cfg = configError();
  if (cfg) return send(res, 500, { error: cfg });
  if (!isAuthed(req)) return send(res, 401, { error: 'Nicht angemeldet' });

  if (req.method === 'GET') {
    const id = String(req.query?.id || new URL(req.url, 'http://x').searchParams.get('id') || '');
    if (!/^[a-z0-9]{8,40}$/.test(id)) return send(res, 400, { error: 'Ungültige ID' });
    const [v] = await redis(['GET', 'shot:' + id]);
    if (!v) return send(res, 404, { error: 'Nicht gefunden' });
    const { type, data } = JSON.parse(v);
    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES.includes(type) ? type : 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.end(Buffer.from(data, 'base64'));
  }

  if (req.method === 'POST') {
    if (!isSameOriginJson(req)) return send(res, 400, { error: 'Ungültige Anfrage' });
    let body;
    try { body = await readJson(req, 4 * 1024 * 1024); } catch (e) { return send(res, 400, { error: e.message }); }
    if (!TYPES.includes(body.type) || typeof body.data !== 'string') return send(res, 400, { error: 'Nur JPEG, PNG oder WebP' });
    const id = crypto.randomBytes(12).toString('hex');
    await redis(['SET', 'shot:' + id, JSON.stringify({ type: body.type, data: body.data })]);
    return send(res, 200, { id });
  }

  return send(res, 405, { error: 'Methode nicht erlaubt' });
}
