// GET /field.json — the latest public-repo field study. The weekly GitHub Action publishes it to
// the field-data branch, so the site updates without a deploy; the copy built into the site is
// the fallback.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const LIVE = (process.env.QURREN_FIELD_URL || process.env.ONESHOT_FIELD_URL) || 'https://raw.githubusercontent.com/borossdaniel/Qurren/field-data/data/field.json';

export default async function handler(req, res) {
  let body = null;
  try {
    const r = await fetch(LIVE, { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const j = await r.json();
      if (j?.repos > 0 && j.withAnything && Array.isArray(j.top)) body = j;
    }
  } catch {
    /* fall back to the built-in copy */
  }
  if (!body) body = JSON.parse(readFileSync(join(here, '_lib', 'data', 'field.json'), 'utf8'));
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', 'public, s-maxage=21600, stale-while-revalidate=86400');
  res.status(200).send(JSON.stringify(body));
}
