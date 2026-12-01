// GET /api/data — the public numbers built from shared events (cached 10 minutes).
// GET /api/data?format=csv | json — the whole open dataset, CC BY 4.0. The machine id is
// replaced by a short hash so it can't be matched with anything else.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configured, selectEvents } from './_db.js';
import { aggregate, toCsv } from './_stats.js';

const here = dirname(fileURLToPath(import.meta.url));
const LICENSE = 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ (attribution: OneShot, oneshotagent.dev)';
let coverage = null;
try {
  coverage = JSON.parse(readFileSync(join(here, '_lib', 'data', 'coverage.json'), 'utf8'));
} catch {
  /* optional */
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const format = url.searchParams.get('format');
  if (!configured()) {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=300');
    return res.status(200).send(JSON.stringify({ live: false, totals: { machines: 0, found: 0, fixed: 0, retiredCaught: 0, lookups: 0, foundThisWeek: 0, fixedThisWeek: 0 }, items: [], agents: [], lookedUp: [] }));
  }
  try {
    const since = format ? '2026-01-01' : new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
    const all = await selectEvents(since);
    // Smoke tests use agent "test" (real clients never send it): stored, but never public.
    if (url.searchParams.get('smoke') === '1') {
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      return res.status(200).send(JSON.stringify({ smokeRows: all.filter((r) => r.agent === 'test').length }));
    }
    const rows = all.filter((r) => r.agent !== 'test');
    if (format === 'csv' || format === 'json') {
      const salt = process.env.DATASET_SALT || 'oneshot-public';
      const pub = rows.map((r) => ({ ...r, install: createHash('sha256').update(salt + r.install).digest('hex').slice(0, 10) }));
      res.setHeader('cache-control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      res.setHeader('content-disposition', `inline; filename="oneshot-events.${format}"`);
      if (format === 'csv') {
        res.setHeader('content-type', 'text/csv; charset=utf-8');
        return res.status(200).send(`# OneShot shared events. License: ${LICENSE}\n${toCsv(pub)}`);
      }
      res.setHeader('content-type', 'application/json; charset=utf-8');
      return res.status(200).send(JSON.stringify({ license: LICENSE, about: 'https://www.oneshotagent.dev/data', rows: pub }));
    }
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=600, stale-while-revalidate=3600');
    res.status(200).send(JSON.stringify({ live: true, license: LICENSE, ...aggregate(rows, { coverage }) }));
  } catch (err) {
    console.error('data failed', err.message);
    res.setHeader('cache-control', 'no-store');
    res.status(502).send(JSON.stringify({ error: 'Data is unavailable right now.' }));
  }
}
