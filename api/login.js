import { configError, redis, safeEqual, sessionCookie, clearCookie, send, readJson, clientIp, isSameOriginJson } from './_lib.js';

const LIMIT = 10; // Fehlversuche pro IP in 15 Minuten

export default async function handler(req, res) {
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', clearCookie());
    return send(res, 200, { ok: true });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Methode nicht erlaubt' });
  const cfg = configError();
  if (cfg) return send(res, 500, { error: cfg });
  if (!isSameOriginJson(req)) return send(res, 400, { error: 'Ungültige Anfrage' });

  const key = 'rl:login:' + clientIp(req);
  const [tries] = await redis(['GET', key]);
  if (+tries >= LIMIT) return send(res, 429, { error: 'Zu viele Versuche. Bitte 15 Minuten warten.' });

  let body;
  try { body = await readJson(req, 10_000); } catch { return send(res, 400, { error: 'Ungültige Anfrage' }); }
  if (!safeEqual(body.password || '', process.env.DASHBOARD_PASSWORD)) {
    await redis(['INCR', key], ['EXPIRE', key, 900]);
    await new Promise((r) => setTimeout(r, 600));
    return send(res, 401, { error: 'Passwort falsch' });
  }
  await redis(['DEL', key]);
  res.setHeader('Set-Cookie', sessionCookie());
  return send(res, 200, { ok: true });
}
