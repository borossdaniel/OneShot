// POST /api/events — anonymous corrections from people who turned sharing on
// (oneshot-agent share on). Every event goes through the same whitelist the client uses, so
// only public names and version numbers are stored. No IP addresses are stored.
import { configured, insertEvents } from './_db.js';

const MAX_BODY = 100 * 1024;
const hits = new Map(); // per-instance, in-memory only: requests per minute per address

function limited(ip) {
  const now = Date.now();
  const h = hits.get(ip) || { n: 0, at: now };
  if (now - h.at > 60_000) Object.assign(h, { n: 0, at: now });
  h.n += 1;
  hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.n > 30;
}

/** Validate one event exactly like the client does; returns a database row or null. */
export async function toRow(e, install, client) {
  const { toShared } = await import('./_lib/src/usage.js');
  if (!e || typeof e !== 'object') return null;
  const s = toShared({ ...e, t: e.day });
  if (!s) return null;
  const today = new Date();
  const d = Date.parse(s.day);
  if (!(d <= today.getTime() + 864e5 && d >= today.getTime() - 30 * 864e5)) return null;
  return {
    day: s.day, install, client, type: s.type, kind: s.kind, system: s.system || '', name: s.name,
    found: s.found || '', current: s.current || '', level: s.level || '', retired: !!s.retired, retiring: !!s.retiring,
    tool: s.tool, agent: s.agent,
  };
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > MAX_BODY) throw Object.assign(new Error('too large'), { status: 413 });
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export default async function handler(req, res) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return res.status(405).send(JSON.stringify({ error: 'POST only. See oneshotagent.dev/data for what is collected.' }));
  if (!configured()) return res.status(503).send(JSON.stringify({ error: 'Sharing is not switched on at the server yet.' }));
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).send(JSON.stringify({ error: 'Too many requests. Try again in a minute.' }));
  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    return res.status(err.status || 400).send(JSON.stringify({ error: err.status ? 'Too large.' : 'Send JSON.' }));
  }
  const install = String(body?.install || '');
  const client = String(body?.client || '').slice(0, 20);
  if (body?.v !== 1 || !/^[a-f0-9]{16,64}$/.test(install) || !Array.isArray(body.events)) {
    return res.status(400).send(JSON.stringify({ error: 'Expected { v: 1, install, client, events: [...] }.' }));
  }
  if (body.events.length > 200) return res.status(413).send(JSON.stringify({ error: 'At most 200 events per request.' }));
  const valid = (await Promise.all(body.events.map((e) => toRow(e, install, /^[\w.+-]*$/.test(client) ? client : '')))).filter(Boolean);
  // The same machine reporting the same thing on the same day counts once.
  const rows = [...new Map(valid.map((r) => [[r.day, r.type, r.kind, r.system, r.name, r.found].join('|'), r])).values()];
  try {
    await insertEvents(rows);
  } catch (err) {
    console.error('events insert failed', err.message);
    return res.status(502).send(JSON.stringify({ error: 'Could not save right now. The client will retry later.' }));
  }
  res.status(200).send(JSON.stringify({ ok: true, accepted: rows.length, dropped: body.events.length - valid.length }));
}
