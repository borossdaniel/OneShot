// Storage for shared events, in this order:
//  1. Neon Postgres (DATABASE_URL, set by the Vercel Marketplace integration), over HTTPS.
//     The table is created on first use (db/schema.sql has the same definition).
//  2. Supabase over its REST API (SUPABASE_URL + SUPABASE_SERVICE_KEY).
//  3. A local JSON-lines file (QURREN_EVENTS_FILE, or the old ONESHOT_EVENTS_FILE): tests and local runs.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const COLS = ['day', 'install', 'client', 'type', 'kind', 'system', 'name', 'found', 'current', 'level', 'retired', 'retiring', 'tool', 'agent'];
const PG_URL = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
export const configured = () => !!(PG_URL() || (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) || (process.env.QURREN_EVENTS_FILE || process.env.ONESHOT_EVENTS_FILE));

const SCHEMA = [
  `create table if not exists oneshot_events (
    id bigserial primary key, received_at timestamptz not null default now(), day date not null,
    install text not null, client text not null default '', type text not null, kind text not null,
    system text not null default '', name text not null, found text not null default '', current text not null default '',
    level text not null default '', retired boolean not null default false, retiring boolean not null default false,
    tool text not null default '', agent text not null default '',
    constraint oneshot_events_once unique (install, day, type, kind, system, name, found))`,
  'create index if not exists oneshot_events_day on oneshot_events (day)',
];
let pg = null;
async function neonSql() {
  if (!pg) {
    pg = (async () => {
      const { neon } = await import('@neondatabase/serverless');
      const sql = neon(PG_URL());
      for (const q of SCHEMA) await sql.query(q);
      return sql;
    })().catch((err) => {
      pg = null;
      throw err;
    });
  }
  return pg;
}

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
  if (PG_URL()) {
    const sql = await neonSql();
    const cols = COLS.join(', ');
    const r = await sql.query(
      `insert into oneshot_events (${cols}) select ${cols} from json_populate_recordset(null::oneshot_events, $1::json) on conflict on constraint oneshot_events_once do nothing`,
      [JSON.stringify(rows)],
    );
    return r?.length ?? rows.length;
  }
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
    const r = await sb(`oneshot_events?on_conflict=${['install', 'day', 'type', 'kind', 'system', 'name', 'found'].join(',')}`, {
      method: 'POST',
      headers: { prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
    if (!r.ok) throw new Error(`database answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return rows.length;
  }
  const file = (process.env.QURREN_EVENTS_FILE || process.env.ONESHOT_EVENTS_FILE);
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
  if (PG_URL()) {
    const sql = await neonSql();
    const cols = COLS.map((c) => (c === 'day' ? 'day::text as day' : c)).join(', ');
    return sql.query(`select ${cols} from oneshot_events where day >= $1::date order by id asc limit ${Number(max) | 0}`, [sinceDay]);
  }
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
  const file = (process.env.QURREN_EVENTS_FILE || process.env.ONESHOT_EVENTS_FILE);
  return file ? readRowsFile(file).filter((r) => r.day >= sinceDay) : [];
}
