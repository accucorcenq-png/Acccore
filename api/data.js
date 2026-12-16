// GET: alle Daten laden. POST {ops:[{op:'put'|'del', col, id, doc}]}: Änderungen speichern.
import { COLLECTIONS, colKey, configError, redis, isAuthed, isSameOriginJson, send, readJson } from './_lib.js';

export default async function handler(req, res) {
  const cfg = configError();
  if (cfg) return send(res, 500, { error: cfg });
  if (!isAuthed(req)) return send(res, 401, { error: 'Nicht angemeldet' });

  if (req.method === 'GET') {
    const out = await redis(...COLLECTIONS.map((c) => ['HGETALL', colKey(c)]), ['GET', 'meta:healthSync']);
    const data = {};
    COLLECTIONS.forEach((c, i) => {
      const flat = out[i] || [];
      const list = [];
      for (let j = 1; j < flat.length; j += 2) {
        try { list.push(JSON.parse(flat[j])); } catch {}
      }
      data[c] = list;
    });
    return send(res, 200, { data, healthSync: out[COLLECTIONS.length] ? +out[COLLECTIONS.length] : null });
  }

  if (req.method === 'POST') {
    if (!isSameOriginJson(req)) return send(res, 400, { error: 'Ungültige Anfrage' });
    let body;
    try { body = await readJson(req); } catch (e) { return send(res, 400, { error: e.message }); }
    const ops = Array.isArray(body.ops) ? body.ops : [];
    if (!ops.length) return send(res, 200, { ok: true, n: 0 });
    if (ops.length > 2000) return send(res, 400, { error: 'Zu viele Änderungen auf einmal' });
    const cmds = [];
    for (const o of ops) {
      if (!COLLECTIONS.includes(o.col) || typeof o.id !== 'string' || !o.id || o.id.length > 120) {
        return send(res, 400, { error: 'Ungültige Änderung' });
      }
      if (o.op === 'put') {
        if (!o.doc || typeof o.doc !== 'object') return send(res, 400, { error: 'Ungültiges Dokument' });
        cmds.push(['HSET', colKey(o.col), o.id, JSON.stringify({ ...o.doc, id: o.id })]);
      } else if (o.op === 'del') {
        cmds.push(['HDEL', colKey(o.col), o.id]);
      } else return send(res, 400, { error: 'Unbekannte Operation' });
    }
    await redis(...cmds);
    return send(res, 200, { ok: true, n: cmds.length });
  }

  return send(res, 405, { error: 'Methode nicht erlaubt' });
}
