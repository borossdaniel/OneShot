// GET /api/data — public: the totals built from shared events (machines, values found and fixed, lookups),
// CC BY 4.0, cached 10 minutes. No per-name detail.
// GET /api/data?detail=1 with `Authorization: Bearer <SHARED_DATA_SECRET>` — the full detail (items per
// package/model/action, per agent, most looked-up), for Qurren's own review queue and the API. Never cached.
// GET /api/data?format=csv | json (also /dataset.csv, /dataset.json) — the raw shared events, same secret.
// The machine id is replaced by a short hash so it can't be matched with anything else.
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configured, selectEvents } from './_db.js';
import { aggregate, toCsv } from './_stats.js';

const here = dirname(fileURLToPath(import.meta.url));
const LICENSE = 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ (attribution: Qurren, qurren.com)';
const EMPTY = { machines: 0, found: 0, fixed: 0, retiredCaught: 0, lookups: 0, followed: 0, foundThisWeek: 0, fixedThisWeek: 0 };
let coverage = null;
try {
  coverage = JSON.parse(readFileSync(join(here, '_lib', 'data', 'coverage.json'), 'utf8'));
} catch {
  /* optional */
}

/** True when the request carries the shared-data secret (and one is set). */
function authorized(req) {
  const want = process.env.SHARED_DATA_SECRET;
  if (!want) return false;
  const h = req.headers || {};
  const got = String((typeof h.get === 'function' ? h.get('authorization') : h.authorization) || '').replace(/^Bearer\s+/i, '');
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const format = url.searchParams.get('format');
  const detail = url.searchParams.get('detail') === '1';
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if ((format || detail) && !authorized(req)) {
    res.setHeader('cache-control', 'no-store');
    return res.status(401).send(JSON.stringify({ error: 'private', message: 'The detail behind these numbers is private. The public totals are at /api/data (CC BY 4.0).' }));
  }
  if (!configured()) {
    res.setHeader('cache-control', 'public, s-maxage=300');
    return res.status(200).send(JSON.stringify({ live: false, license: LICENSE, generatedAt: new Date().toISOString(), totals: EMPTY }));
  }
  try {
    const since = format ? '2026-01-01' : new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
    const all = await selectEvents(since);
    // Smoke tests use agent "test" (real clients never send it): stored, but never public.
    if (url.searchParams.get('smoke') === '1') {
      res.setHeader('cache-control', 'no-store');
      return res.status(200).send(JSON.stringify({ smokeRows: all.filter((r) => r.agent === 'test').length }));
    }
    const rows = all.filter((r) => r.agent !== 'test');
    if (format === 'csv' || format === 'json') {
      const salt = process.env.DATASET_SALT || 'oneshot-public';
      const pub = rows.map((r) => ({ ...r, install: createHash('sha256').update(salt + r.install).digest('hex').slice(0, 10) }));
      res.setHeader('cache-control', 'private, no-store');
      res.setHeader('content-disposition', `inline; filename="qurren-events.${format}"`);
      if (format === 'csv') {
        res.setHeader('content-type', 'text/csv; charset=utf-8');
        return res.status(200).send(`# Qurren shared events (private)\n${toCsv(pub)}`);
      }
      return res.status(200).send(JSON.stringify({ private: true, rows: pub }));
    }
    const full = aggregate(rows, { coverage });
    if (detail) {
      res.setHeader('cache-control', 'private, no-store');
      return res.status(200).send(JSON.stringify({ live: true, private: true, ...full }));
    }
    res.setHeader('cache-control', 'public, s-maxage=600, stale-while-revalidate=3600');
    res.status(200).send(JSON.stringify({ live: true, license: LICENSE, generatedAt: full.generatedAt, minMachines: full.minMachines, totals: full.totals }));
  } catch (err) {
    console.error('data failed', err.message);
    res.setHeader('cache-control', 'no-store');
    res.status(502).send(JSON.stringify({ error: 'Data is unavailable right now.' }));
  }
}
