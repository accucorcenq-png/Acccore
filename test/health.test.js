import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHealthPayload } from '../api/ingest/health.js';

test('Health Auto Export JSON wird pro Tag zusammengefasst', () => {
  const days = parseHealthPayload({
    data: {
      metrics: [
        { name: 'step_count', units: 'count', data: [{ date: '2026-12-15 00:00:00 +0100', qty: 8123 }, { date: '2026-12-16 00:00:00 +0100', qty: 2100 }] },
        { name: 'active_energy', units: 'kJ', data: [{ date: '2026-12-15 00:00:00 +0100', qty: 2092 }] },
        { name: 'resting_heart_rate', units: 'count/min', data: [{ date: '2026-12-15 00:00:00 +0100', qty: 54 }, { date: '2026-12-15 12:00:00 +0100', qty: 58 }] },
        { name: 'heart_rate_variability', units: 'ms', data: [{ date: '2026-12-15 00:00:00 +0100', qty: 61.4 }] },
        { name: 'sleep_analysis', units: 'hr', data: [{ date: '2026-12-15 00:00:00 +0100', totalSleep: 7.3, inBed: 8 }] },
        { name: 'heart_rate', units: 'count/min', data: [{ date: '2026-12-15', Avg: 70 }] },
      ],
    },
  });
  const d15 = days.find((d) => d.date === '2026-12-15');
  assert.equal(d15.steps, 8123);
  assert.equal(Math.round(d15.kcal), 500);
  assert.equal(d15.rhr, 56);
  assert.equal(d15.hrv, 61.4);
  assert.equal(d15.sleep, 7.3);
  assert.equal(days.find((d) => d.date === '2026-12-16').steps, 2100);
});
