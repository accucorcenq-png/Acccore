// Empfängt Daten aus der iPhone-App "Health Auto Export" (REST-API-Automation, Format JSON).
// Authentifizierung: Header "Authorization: Bearer <HEALTH_TOKEN>" oder "x-api-key: <HEALTH_TOKEN>".
import { colKey, configError, redis, safeEqual, send, readJson } from '../_lib.js';

function metricKey(n) {
  n = String(n).toLowerCase();
  if (/in bed|im bett|awake|wach|rem|deep|tief|core|kern/.test(n) && !/total|asleep|schlaf\b/.test(n)) return null;
  if (/step|schritt/.test(n)) return 'steps';
  if (/active.?energy|aktive.?energie/.test(n)) return 'kcal';
  if (/resting.?heart|ruhepuls|ruheherz/.test(n)) return 'rhr';
  if (/variability|hrv|herzfrequenzvariab/.test(n)) return 'hrv';
  if (/sleep|schlaf/.test(n)) return 'sleep';
  return null;
}
const AVG = { rhr: 1, hrv: 1 };
const dayOf = (s) => {
  const m = String(s || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
};

export function parseHealthPayload(j) {
  const ms = (j && j.data && j.data.metrics) || (j && j.metrics) || [];
  const acc = {};
  for (const m of ms) {
    const k = metricKey(m.name);
    if (!k) continue;
    const kj = /kj/i.test(m.units || '');
    for (const p of m.data || []) {
      let v = k === 'sleep' ? (p.totalSleep ?? p.asleep ?? p.qty) : (p.qty ?? p.Avg ?? p.avg);
      if (v == null || isNaN(+v)) continue;
      v = +v;
      if (kj) v /= 4.184;
      if (k === 'sleep' && /min/i.test(m.units || '')) v /= 60;
      const d = dayOf(p.date || p.sleepEnd || p.sleepStart);
      if (!d) continue;
      const o = acc[d] || (acc[d] = {});
      const a = o[k] || (o[k] = { s: 0, n: 0 });
      a.s += v;
      a.n++;
    }
  }
  return Object.entries(acc).map(([d, o]) => {
    const x = { id: d, date: d };
    for (const k in o) x[k] = +(AVG[k] ? o[k].s / o[k].n : o[k].s).toFixed(2);
    return x;
  });
}

export default async function handler(req, res) {
  const cfg = configError();
  if (cfg) return send(res, 500, { error: cfg });
  const token = process.env.HEALTH_TOKEN;
  if (!token) return send(res, 500, { error: 'Umgebungsvariable HEALTH_TOKEN fehlt.' });
  if (req.method !== 'POST') return send(res, 405, { error: 'Nur POST' });

  const given = String(req.headers['x-api-key'] || '').trim() || String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!given || !safeEqual(given, token)) return send(res, 401, { error: 'Token falsch' });

  let body;
  try { body = await readJson(req, 20 * 1024 * 1024); } catch (e) { return send(res, 400, { error: 'Kein gültiges JSON' }); }
  const days = parseHealthPayload(body).sort((a, b) => a.date.localeCompare(b.date)).slice(-400);
  if (!days.length) {
    await redis(['SET', 'meta:healthSync', String(Date.now())]);
    return send(res, 200, { ok: true, days: 0, note: 'Keine bekannten Metriken (Schritte, aktive Energie, Ruhepuls, HRV, Schlaf) gefunden.' });
  }
  // Pro Tag: neue Werte ersetzen alte, andere Metriken bleiben erhalten.
  const [old] = await redis(['HMGET', colKey('health'), ...days.map((d) => d.id)]);
  const cmds = days.map((d, i) => {
    let prev = {};
    try { prev = old && old[i] ? JSON.parse(old[i]) : {}; } catch {}
    return ['HSET', colKey('health'), d.id, JSON.stringify({ ...prev, ...d })];
  });
  cmds.push(['SET', 'meta:healthSync', String(Date.now())]);
  await redis(...cmds);
  return send(res, 200, { ok: true, days: days.length, from: days[0].date, to: days[days.length - 1].date });
}
