// POST /api/contact: the "Contact sales" form on /contact-sales.
// Every request is stored in the site's database (Neon, Frankfurt), table sales_leads. If RESEND_API_KEY is set
// (and SALES_FROM, a sender on a domain verified in Resend), it is also emailed to SALES_TO (default
// hello@qurren.com) with the sender as reply-to. No IP address is stored; a honeypot field and a per-address
// limit keep bots out.
import { neon } from '@neondatabase/serverless';

const MAX_BODY = 20 * 1024;
const VOLUMES = ['under-10k', '10k-100k', '100k-1m', 'over-1m', 'not-sure'];
const VOLUME_LABEL = { 'under-10k': 'Under 10,000 calls a month', '10k-100k': '10,000–100,000 a month', '100k-1m': '100,000–1M a month', 'over-1m': 'Over 1M a month', 'not-sure': 'Not sure yet' };
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,24}$/i;
const hits = new Map();

function limited(ip) {
  const now = Date.now();
  const h = hits.get(ip) || { n: 0, at: now };
  if (now - h.at > 10 * 60_000) Object.assign(h, { n: 0, at: now });
  h.n += 1;
  hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.n > 5;
}

async function readBody(req) {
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

/** Clean and check the form; returns { lead } or { error, field }. */
export function validate(b) {
  const s = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max);
  const lead = { name: s(b?.name, 120), email: s(b?.email, 254).toLowerCase(), company: s(b?.company, 160), volume: s(b?.volume, 20), message: s(b?.message, 4000) };
  if (lead.name.length < 2) return { error: 'Please add your name.', field: 'name' };
  if (!EMAIL.test(lead.email)) return { error: 'Please add a valid work email.', field: 'email' };
  if (lead.company.length < 2) return { error: 'Please add your company.', field: 'company' };
  if (!VOLUMES.includes(lead.volume)) return { error: 'Please pick an expected volume.', field: 'volume' };
  return { lead };
}

const PG_URL = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
async function store(lead) {
  const sql = neon(PG_URL());
  await sql.query('create table if not exists sales_leads (id bigserial primary key, created_at timestamptz not null default now(), name text not null, email text not null, company text not null, volume text not null, message text not null default \'\', emailed boolean not null default false)');
  const r = await sql.query('insert into sales_leads (name, email, company, volume, message) values ($1, $2, $3, $4, $5) returning id', [lead.name, lead.email, lead.company, lead.volume, lead.message]);
  return { sql, id: r[0].id };
}

async function email(lead) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.SALES_FROM;
  if (!key || !from) return false;
  const text = `New sales enquiry from qurren.com/contact-sales\n\nName: ${lead.name}\nEmail: ${lead.email}\nCompany: ${lead.company}\nVolume: ${VOLUME_LABEL[lead.volume]}\n\n${lead.message || '(no message)'}\n`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [process.env.SALES_TO || 'hello@qurren.com'], reply_to: lead.email, subject: `Sales enquiry: ${lead.company} (${VOLUME_LABEL[lead.volume]})`, text }),
    signal: AbortSignal.timeout(8000),
  });
  return r.ok;
}

export default async function handler(req, res) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return res.status(405).send(JSON.stringify({ error: 'POST only.' }));
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).send(JSON.stringify({ error: 'Too many messages from this address. Email hello@qurren.com instead.' }));
  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    return res.status(err.status || 400).send(JSON.stringify({ error: 'Send the form as JSON.' }));
  }
  // Honeypot: people never see this field; bots fill it. Pretend it worked.
  if (body?.website) return res.status(200).send(JSON.stringify({ ok: true }));
  const v = validate(body);
  if (v.error) return res.status(400).send(JSON.stringify({ error: v.error, field: v.field }));
  if (!PG_URL() && !process.env.RESEND_API_KEY) return res.status(503).send(JSON.stringify({ error: 'The form is not switched on yet. Email hello@qurren.com.' }));
  let id = null;
  let sql = null;
  try {
    if (PG_URL()) ({ sql, id } = await store(v.lead));
  } catch (err) {
    console.error('sales lead insert failed', err.message);
  }
  let emailed = false;
  try {
    emailed = await email(v.lead);
    if (emailed && sql && id) await sql.query('update sales_leads set emailed = true where id = $1', [id]);
  } catch (err) {
    console.error('sales email failed', err.message);
  }
  if (!id && !emailed) return res.status(502).send(JSON.stringify({ error: 'Could not send right now. Email hello@qurren.com and we will reply the same day.' }));
  res.status(200).send(JSON.stringify({ ok: true, ref: id ? `Q-${String(id).padStart(4, '0')}` : null }));
}
