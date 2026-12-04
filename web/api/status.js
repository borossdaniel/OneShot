// GET /api/status: live checks of the Qurren API, the dashboard and docs, the facts feed and the website,
// run from this function (Frankfurt). Used by /status and the footer dot.
//   ?lite=1     overall state only (the footer dot)
//   ?history=1  90 days of daily uptime per component, from the database
//   ?record=1   also store this round (at most once every 4 minutes). A GitHub Action
//               (.github/workflows/status.yml, scheduled every 5 minutes; GitHub may run it late or skip it)
//               calls it; that is the uptime history. When STATUS_RECORD_SECRET is set, only a request with
//               the header x-status-secret equal to it is stored, so nobody else can add rounds.
// Responses are cached at the edge for 30 s, so page views never hammer the checked services.
import { timingSafeEqual } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

export const TARGETS = [
  { id: 'api', name: 'API', what: 'GET /v1 on api.qurren.com', url: 'https://api.qurren.com/v1', ok: (s, t) => s === 200 && t.includes('"Qurren API"') },
  { id: 'app', name: 'Dashboard and docs', what: 'api.qurren.com/docs', url: 'https://api.qurren.com/docs', ok: (s) => s === 200 },
  { id: 'facts', name: 'Facts feed', what: 'qurren.com/facts.json, used by every install', url: 'https://www.qurren.com/facts.json', ok: (s, t) => s === 200 && t.includes('"generatedAt"') },
  { id: 'site', name: 'Website', what: 'www.qurren.com', url: 'https://www.qurren.com/', ok: (s, t) => s === 200 && t.includes('Qurren') },
];
const SLOW_MS = 2500;
const TIMEOUT_MS = 8000;

async function probe(t) {
  const started = performance.now();
  try {
    const r = await fetch(t.url, { headers: { 'user-agent': 'qurren-status/1 (+https://www.qurren.com/status)', 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow' });
    const text = await r.text();
    const ms = Math.round(performance.now() - started);
    const up = t.ok(r.status, text);
    return { id: t.id, name: t.name, what: t.what, status: up ? (ms > SLOW_MS ? 'degraded' : 'up') : 'down', code: r.status, ms };
  } catch (err) {
    return { id: t.id, name: t.name, what: t.what, status: 'down', code: 0, ms: Math.round(performance.now() - started), error: err.name === 'TimeoutError' ? 'timeout' : 'unreachable' };
  }
}

export const overallOf = (cs) => (cs.some((c) => c.status === 'down') ? (cs.every((c) => c.status === 'down') ? 'down' : 'degraded') : cs.some((c) => c.status === 'degraded') ? 'degraded' : 'up');

const PG_URL = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
let sqlP = null;
function db() {
  if (!PG_URL()) return null;
  if (!sqlP) {
    sqlP = (async () => {
      const sql = neon(PG_URL());
      await sql.query('create table if not exists status_checks (id bigserial primary key, at timestamptz not null default now(), component text not null, ok boolean not null, ms integer not null)');
      await sql.query('create index if not exists status_checks_at on status_checks (at)');
      return sql;
    })().catch((e) => { sqlP = null; throw e; });
  }
  return sqlP;
}

async function record(components) {
  const sql = await db();
  if (!sql) return false;
  const last = await sql.query("select 1 from status_checks where at > now() - interval '4 minutes' limit 1");
  if (last.length) return false;
  await sql.query(
    'insert into status_checks (component, ok, ms) select c->>\'id\', (c->>\'ok\')::boolean, (c->>\'ms\')::int from json_array_elements($1::json) c',
    [JSON.stringify(components.map((c) => ({ id: c.id, ok: c.status !== 'down', ms: c.ms })))],
  );
  return true;
}

async function history() {
  const sql = await db();
  if (!sql) return null;
  const rows = await sql.query(
    "select to_char(date_trunc('day', at), 'YYYY-MM-DD') as day, component, count(*)::int as n, count(*) filter (where ok)::int as up, round(avg(ms))::int as ms from status_checks where at > now() - interval '90 days' group by 1, 2 order by 1",
  );
  const first = await sql.query('select min(at) as first from status_checks');
  return { since: first[0]?.first || null, days: rows };
}

const mayRecord = (req) => {
  const want = process.env.STATUS_RECORD_SECRET;
  if (!want) return true;
  const got = String(req.headers?.['x-status-secret'] || '');
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
};

export default async function handler(req, res) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  const q = req.query || {};
  if (q.history) {
    res.setHeader('cache-control', 'public, s-maxage=300, stale-while-revalidate=600');
    try {
      const h = await history();
      return res.status(200).send(JSON.stringify(h ? { stored: true, ...h } : { stored: false, days: [] }));
    } catch (err) {
      console.error('status history failed', err.message);
      return res.status(200).send(JSON.stringify({ stored: false, days: [], error: 'history unavailable' }));
    }
  }
  const components = await Promise.all(TARGETS.map(probe));
  const overall = overallOf(components);
  let recorded = false;
  if (q.record) {
    res.setHeader('cache-control', 'no-store');
    if (!mayRecord(req)) return res.status(401).send(JSON.stringify({ error: 'unauthorized', message: 'Storing a round needs the x-status-secret header.' }));
    try {
      recorded = await record(components);
    } catch (err) {
      console.error('status record failed', err.message);
    }
  } else res.setHeader('cache-control', 'public, s-maxage=30, stale-while-revalidate=30');
  const checkedAt = new Date().toISOString();
  if (q.lite) return res.status(200).send(JSON.stringify({ overall, checkedAt }));
  res.status(200).send(JSON.stringify({ overall, checkedAt, region: process.env.VERCEL_REGION || 'local', components, recorded }));
}
