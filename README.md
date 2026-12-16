# Mein Dashboard

Persönliches Dashboard mit Gesundheit, Fitness, Trading, Finanzen und Aufgaben. Läuft auf Vercel, ist per Passwort geschützt, lässt sich auf dem iPhone als App installieren und bekommt Apple-Health-Daten automatisch über die App **Health Auto Export**.

## Aufbau

| Teil | Datei |
| --- | --- |
| Oberfläche (eine Seite, kein Build) | `public/index.html` |
| Installierbare App (PWA) | `public/manifest.webmanifest`, `public/sw.js`, `public/icons/` |
| Login (Passwort → Cookie, 180 Tage) | `api/login.js` |
| Daten laden/speichern | `api/data.js` |
| Trade-Screenshots | `api/shot.js` |
| Apple-Health-Empfang | `api/ingest/health.js` |
| Datenbank | Upstash Redis (über Vercel Marketplace, Gratis-Tarif reicht) |

## Einrichten auf Vercel (ca. 10 Minuten)

1. Auf [vercel.com](https://vercel.com) mit GitHub anmelden (Hobby-Tarif, kostenlos).
2. **Add New → Project**, dieses Repository importieren. Framework: *Other*. Nichts weiter ändern, **Deploy**.
3. Im Projekt **Storage → Create Database → Upstash for Redis** (Free), mit dem Projekt verbinden. Vercel setzt `KV_REST_API_URL` und `KV_REST_API_TOKEN` automatisch.
4. **Settings → Environment Variables** anlegen:
   - `DASHBOARD_PASSWORD`: dein Login-Passwort (lang und eigen).
   - `HEALTH_TOKEN`: ein langer Zufallswert für Health Auto Export, z. B. aus einem Passwort-Generator (40+ Zeichen).
   - optional `SESSION_SECRET`: Zufallswert; sonst wird er aus dem Passwort abgeleitet (Passwort ändern meldet überall ab).
5. **Deployments → Redeploy**, damit die Variablen greifen.
6. Eigene Domain optional unter **Settings → Domains**. Ohne Domain läuft es unter `https://<projekt>.vercel.app`.

## Auf dem iPhone als App

Seite in Safari öffnen, anmelden, **Teilen → Zum Home-Bildschirm**. Startet dann im Vollbild mit eigenem Icon.

## Apple Health automatisch (Health Auto Export)

Bevel schreibt in Apple Health, daher kommen Bevel-Werte hier mit an.

1. In Health Auto Export (Premium nötig für Automationen): **Automations → New → REST API**.
2. URL: `https://<deine-domain>/api/ingest/health`
3. Header hinzufügen: `x-api-key` = dein `HEALTH_TOKEN`
4. Format **JSON**, Data Type **Health Metrics**, Metriken: Schritte, Aktive Energie, Ruhepuls, Herzfrequenzvariabilität, Schlafanalyse.
5. Period **Default** (gestern komplett plus heute bis jetzt, läuft mehrmals täglich), Interval/Aggregation **Days**. Für alte Daten einmal manuell mit Period „Previous 7 Days“ oder einem Datei-Import nachladen.
6. Mit „Manual Export“ einmal testen. Im Dashboard steht unter Gesundheit dann „Sync“ mit Uhrzeit.

Pro Tag ersetzen neue Werte die alten, doppelte Syncs schaden also nicht.

## Lokal testen

```bash
node dev/server.js      # http://localhost:3000, Passwort "test", Datenbank im Speicher
npm test
```
