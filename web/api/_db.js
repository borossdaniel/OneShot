// Storage for shared events. Supabase (Postgres over its REST API, no dependencies) when
// SUPABASE_URL and SUPABASE_SERVICE_KEY are set; a local JSON-lines file otherwise (tests, dev).
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const COLS = ['day', 'install', 'client', 'type', 'kind', 'system', 'name', 'found', 'current', 'level', 'retired', 'retiring', 'tool', 'agent'];
export const configured = () => !!((process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) || process.env.ONESHOT_EVENTS_FILE);

function sb(path, init = {}) {
  const base = process.env.SUPABASE_URL.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_KEY;
  return fetch(`${base}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', ...(init.headers || {}) },
    signal: AbortSignal.timeout(8000),
  });
}

/** Insert rows; duplicates (same install, day, type and value) are ignored. */
export async function insertEvents(rows) {
  if (!rows.length) return 0;
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
    const r = await sb(`oneshot_events?on_conflict=${['install', 'day', 'type', 'kind', 'system', 'name', 'found'].join(',')}`, {
      method: 'POST',
      headers: { prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
    if (!r.ok) throw new Error(`database answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return rows.length;
  }
  const file = process.env.ONESHOT_EVENTS_FILE;
  if (!file) throw new Error('no database configured');
  const have = new Set(readRowsFile(file).map(onceKey));
  const fresh = rows.filter((r) => !have.has(onceKey(r)));
  if (fresh.length) appendFileSync(file, fresh.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return fresh.length;
}

const onceKey = (r) => [r.install, r.day, r.type, r.kind, r.system, r.name, r.found].join('|');
function readRowsFile(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

/** All rows since a day (YYYY-MM-DD), oldest first. Pages through Supabase's 1,000-row limit. */
export async function selectEvents(sinceDay, max = 200_000) {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
    const out = [];
    for (let from = 0; from < max; from += 1000) {
      const r = await sb(`oneshot_events?select=${COLS.join(',')}&day=gte.${sinceDay}&order=id.asc`, { headers: { range: `${from}-${from + 999}` } });
      if (!r.ok) throw new Error(`database answered ${r.status}`);
      const page = await r.json();
      out.push(...page);
      if (page.length < 1000) break;
    }
    return out;
  }
  const file = process.env.ONESHOT_EVENTS_FILE;
  return file ? readRowsFile(file).filter((r) => r.day >= sinceDay) : [];
}
