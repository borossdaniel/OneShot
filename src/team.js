// Team mode: one Qurren API key for every engineer, so a company sees all usage in its dashboard.
//
//   qurren setup --key qk_live_…   checks the key with a free call (GET /v1/usage) and saves it in
//                                  ~/.qurren/config.json (file 0600, folder 0700). Never in a project.
//   QURREN_API_KEY=qk_live_…       the same without saving; the environment wins over the file.
//   qurren setup --key off         removes the saved key (qurren team off does the same).
//
// With a key, the MCP tools and the CLI answer from the hosted API (api.qurren.com) instead of the
// local engine, with the same wording. If the API can't answer (unreachable, 5xx, 429, a refused
// key, no card), Qurren answers locally and says why once on stderr. Without a key nothing here
// runs and nothing is sent. Only the MCP server and the CLI commands use this module: the engine
// itself (advisor, livefacts, requests) stays local, because the hosted API runs it too.

import './env.js';
import { chmodSync, existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { config, qurrenHome, saveConfig } from './usage.js';

const VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return '0';
  }
})();

// The API's own format (oneshot-api lib/keys.ts): qk_test_ / qk_live_ + 32 base64url characters.
// Keys from before the rename start with osk_test_ and still work.
export const KEY_RE = /^(?:qk_(?:test|live)|osk_test)_[A-Za-z0-9_-]{32}$/;
export const isKeyFormat = (k) => typeof k === 'string' && KEY_RE.test(k);
/** What the dashboard shows of a key: its first 13 characters. Never print more. */
export const maskKey = (k) => (k ? `${String(k).slice(0, 13)}…` : '');
export const apiBase = () => (process.env.QURREN_API_URL || 'https://api.qurren.com').replace(/\/$/, '');

/** The key in use: QURREN_API_KEY wins over the saved one. { key, source } or null. */
export function teamKey() {
  const env = (process.env.QURREN_API_KEY || '').trim();
  if (env) {
    if (/^(off|0|false|no)$/i.test(env)) return null; // QURREN_API_KEY=off: team mode off for this run
    if (isKeyFormat(env)) return { key: env, source: 'env' };
    note('bad-env-key', 'Qurren: QURREN_API_KEY is set but is not a Qurren API key (qk_live_… or qk_test_… and 32 more characters). Answering locally.');
    return null;
  }
  try {
    const k = config().apiKey;
    if (isKeyFormat(k)) return { key: k, source: 'file' };
  } catch {
    /* no config: no key */
  }
  return null;
}

/** For `qurren team` and `qurren doctor`: one line, never the whole key. */
export function teamStatus() {
  const t = teamKey();
  if (!t) return { on: false, line: 'Team mode: off (answers come from the local engine; nothing is sent to the Qurren API).' };
  const from = t.source === 'env' ? 'QURREN_API_KEY' : `${tilde(join(qurrenHome(), 'config.json'))}`;
  return { on: true, key: maskKey(t.key), source: t.source, line: `Team mode: on (${maskKey(t.key)}, from ${from}). Tools answer from ${apiBase().replace(/^https?:\/\//, '')}; usage shows in your team's dashboard.` };
}

const tilde = (p) => {
  const home = process.env.HOME || process.env.USERPROFILE || '';
  return home && p.startsWith(home) ? '~' + p.slice(home.length) : p;
};

// ---------- notes on stderr, each once per process ----------

const said = new Set();
export const notes = []; // what was said, for tests
export function note(id, text) {
  if (said.has(id)) return;
  said.add(id);
  notes.push(text);
  try {
    process.stderr.write(text + '\n');
  } catch {
    /* no stderr: fine */
  }
}
export function resetNotes() {
  said.clear();
  notes.length = 0;
}

// ---------- the API ----------

export class ApiFailure extends Error {
  constructor(status, code, message, docs) {
    super(message);
    this.status = status;
    this.code = code;
    this.docs = docs;
  }
}

/** One call to the hosted API. Resolves to the JSON body; throws ApiFailure (status 0 = unreachable). */
export async function apiCall(method, path, { key, body, timeoutMs = 10_000 } = {}) {
  let res;
  try {
    res = await fetch(apiBase() + path, {
      method,
      headers: { authorization: `Bearer ${key}`, 'user-agent': `qurren/${VERSION}`, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new ApiFailure(0, err?.name === 'TimeoutError' ? 'timeout' : 'unreachable', err?.name === 'TimeoutError' ? `no answer within ${Math.round(timeoutMs / 1000)} s` : 'could not connect');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const e = data?.error || {};
    const docs = e.docs ? (/^https?:/.test(e.docs) ? e.docs : apiBase() + e.docs) : undefined;
    throw new ApiFailure(res.status, e.code || `http_${res.status}`, e.message || `answered ${res.status}`, docs);
  }
  if (!data || typeof data !== 'object') throw new ApiFailure(res.status, 'bad_answer', 'answered with something that is not JSON');
  return data;
}

/** Say once why this answer came from the local engine. */
function explain(err, key) {
  const s = err.status;
  if (s === 402) return note(`api-${err.code}`, `Qurren team mode: ${err.message}${err.docs ? ` (${err.docs})` : ''} Answering locally until then.`);
  if (s === 401 || s === 403) return note('api-key', `Qurren team mode: the API refused the key ${maskKey(key)} (${err.code}: ${err.message}) Answering locally. Set a new key with: qurren setup --key <key>, or turn team mode off: qurren setup --key off`);
  if (s === 0 || s >= 500 || s === 429) return note('api-down', `Qurren team mode: the Qurren API ${s === 429 ? 'is rate limiting this key' : s ? `answered ${s}` : `is unreachable (${err.message})`}; answering locally.`);
  return note(`api-${err.code}`, `Qurren team mode: the API refused this request (${err.code}: ${err.message}); answered locally.`);
}

/**
 * The hosted answer when team mode is on, else (or when the API can't answer) the local one.
 * hosted(key) and local() return the same shape.
 */
export async function hostedOr(hosted, local) {
  const t = teamKey();
  if (!t) return local();
  try {
    return (await hosted(t.key)) ?? local();
  } catch (err) {
    if (!(err instanceof ApiFailure)) {
      note('api-bad', `Qurren team mode: could not read the API's answer (${err.message}); answering locally.`);
      return local();
    }
    explain(err, t.key);
    return local();
  }
}

// ---------- setup --key / team off ----------

/** `qurren setup --key <k|off|->`. Checks and saves the key, or removes it. Returns an exit code. */
export async function setKey(value, { log = console.log, readStdin } = {}) {
  if (value === undefined || value === '' || value === true) {
    log('Give the key: qurren setup --key qk_live_…  (or --key - to read it from stdin; --key off removes it)');
    return 2;
  }
  if (/^(off|none|remove)$/i.test(value)) return teamOff({ log });
  let key = String(value).trim();
  if (key === '-') key = String((await (readStdin || readAllStdin)()) || '').trim();
  if (!isKeyFormat(key)) {
    log("That isn't a Qurren API key: keys look like qk_live_… or qk_test_… followed by 32 letters, digits, - or _. Copy the whole key from the dashboard (API keys). Nothing was saved.");
    return 2;
  }
  let usage;
  try {
    usage = await apiCall('GET', '/v1/usage', { key, timeoutMs: 10_000 }); // free, not counted
  } catch (err) {
    if (err.status === 401 || err.status === 403) log(`The Qurren API refused the key ${maskKey(key)} (${err.code}): ${err.message} Nothing was saved.`);
    else log(`Could not check the key with ${apiBase()} (${err.status ? `answered ${err.status}` : err.message}). Nothing was saved. Try again, or set QURREN_API_KEY in the environment instead.`);
    return 1;
  }
  saveConfig({ apiKey: key, apiKeySavedAt: new Date().toISOString() });
  try {
    chmodSync(qurrenHome(), 0o700);
  } catch {
    /* Windows: fine */
  }
  const file = tilde(join(qurrenHome(), 'config.json'));
  log(`Team mode is on: ${maskKey(key)} saved to ${file} (readable only by you; never in a project).`);
  log("Qurren's tools and commands now answer from the Qurren API, so your team sees the usage in its dashboard.");
  if (usage?.cardOnFile === false) log('Note: this organisation has no card yet. After the free calls Qurren answers locally until an owner adds one (dashboard → Billing).');
  if (process.env.QURREN_API_KEY && teamKey()?.source === 'env') log('Note: QURREN_API_KEY is set in this environment and wins over the saved key.');
  log('Turn it off any time: qurren setup --key off');
  return 0;
}

export function teamOff({ log = console.log } = {}) {
  const had = Boolean(config().apiKey);
  if (had) saveConfig({ apiKey: undefined, apiKeySavedAt: undefined });
  log(had ? 'Team mode is off: the saved key was removed. Qurren answers from the local engine again.' : 'No saved key; team mode was already off.');
  if ((process.env.QURREN_API_KEY || '').trim() && teamKey()) log('Note: QURREN_API_KEY is still set in this environment, so team mode stays on where it is set. Unset it to turn it off there.');
  return 0;
}

async function readAllStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

// ---------- hosted answers, mapped to the local shapes ----------

/** current_facts: GET /v1/facts, turned into what formatFacts reads. Project-specific parts stay local. */
export async function hostedFacts(key, topic = 'all', dir = process.cwd()) {
  const lf = await import('./livefacts.js');
  const data = await apiCall('GET', `/v1/facts?topic=${encodeURIComponent(topic)}`, { key });
  await lf.loadHosted(); // the public facts file: retirement dates for the "retiring soon" line
  const want = (t) => topic === 'all' || topic === t;
  const day = (s) => (s ? String(s).slice(0, 10) : undefined);
  const out = {};
  if (data.models) {
    const providers = {};
    for (const [p, m] of Object.entries(data.models)) providers[p] = { newest: m.newest || [], alsoCurrent: m.alsoCurrent || [], notes: m.notes, outdatedExamples: m.outdatedExamples || [], source: m.source };
    out.models = { providers, checkedAt: day(Object.values(data.models)[0]?.checkedAt || data.generatedAt) };
  }
  if (want('models') && !/^(off|0|false|no)$/i.test(process.env.QURREN_MODEL_DETAILS || '')) {
    try {
      out.modelDetails = (await import('./requests.js')).modelDetailLines();
    } catch {
      /* optional */
    }
  }
  if (data.runtimes) out.runtimes = data.runtimes;
  if (data.githubActions) out.actions = Object.fromEntries(Object.entries(data.githubActions).map(([a, v]) => [a, Number(v?.major ?? v)]));
  out.rules = await (await import('./rules.js')).loadRules(dir);
  out.topic = topic;
  out.providers = lf.projectProviders(dir);
  out.usedActions = lf.projectActions(dir);
  out.checked = { models: out.models?.checkedAt || day(data.generatedAt), runtimes: day(data.generatedAt), actions: day(data.generatedAt) };
  return { ...out, errors: [], hosted: true };
}

/** check_package: GET /v1/packages/{name}?ecosystem=. The API returns the engine's own advice text. */
export async function hostedPackage(key, name, system = 'npm') {
  const path = String(name).split('/').map(encodeURIComponent).join('/');
  const d = await apiCall('GET', `/v1/packages/${path}?ecosystem=${system === 'pypi' ? 'pypi' : 'npm'}`, { key });
  if (typeof d.advice !== 'string') throw new ApiFailure(200, 'bad_answer', 'the package answer had no advice text');
  return { package: d.package || name, system: d.ecosystem || system, exists: d.exists !== false, latest: d.latest ?? undefined, latestMajor: d.latestMajor ?? null, install: d.install ?? undefined, notes: d.agentNotes || [], advice: d.advice, hosted: true };
}

/** check_request: POST /v1/requests/check. body may be an object or the JSON text. */
export async function hostedRequest(key, body, { provider } = {}) {
  const d = await apiCall('POST', '/v1/requests/check', { key, body: { body, ...(provider ? { provider } : {}) } });
  if (typeof d.text !== 'string') throw new ApiFailure(200, 'bad_answer', 'the request check had no text');
  return { provider: d.provider ?? undefined, model: d.model ?? undefined, accepted: d.accepted ?? null, errors: d.errors || [], cost: d.cost ?? null, text: d.text, hosted: true };
}

// POST /v1/check limits (oneshot-api lib/endpoints.ts CHECK_LIMITS).
export const CHECK_LIMITS = { files: 500, fileBytes: 512 * 1024, totalBytes: 3 * 1024 * 1024 };
const MANIFESTS = ['package.json', 'requirements.txt', 'requirements-dev.txt', 'requirements/base.txt', 'pyproject.toml'];
const SECRETISH = /(key|token|secret|passw|credential|auth)/i;

/**
 * What the hosted check needs, read the way the local scanner reads the project:
 *   - manifests (package.json, requirements*.txt, pyproject.toml) and the team rules (.qurren.json) as they are
 *   - workflow files and Dockerfiles as they are
 *   - every other file the scanner reads only when it names an AI model, and then only the model names:
 *     each line becomes the model IDs on it (or stays empty), so line numbers match and no code is sent
 * Files the team rules ignore aren't sent. Stays inside the API's limits (500 files, 512 KB each, 3 MB).
 */
export async function checkPayload(dir) {
  const lf = await import('./livefacts.js');
  const { loadRules } = await import('./rules.js');
  const { ignoreMatcher } = await import('./advisor.js');
  dir = resolve(dir);
  const rel = (f) => relative(dir, f).split(sep).join('/');
  const rules = await loadRules(dir);
  const skip = ignoreMatcher(rules?.ignore);
  const files = [];
  const left = [];
  let total = 0;
  const add = (path, content) => {
    if (!path || path.startsWith('..') || path.length > 300 || /[\0-\x1f\\]/.test(path) || path.split('/').includes('node_modules') || files.some((f) => f.path === path)) return;
    const bytes = Buffer.byteLength(content, 'utf8');
    if (files.length >= CHECK_LIMITS.files || bytes > CHECK_LIMITS.fileBytes || total + bytes > CHECK_LIMITS.totalBytes) return left.push(path);
    total += bytes;
    files.push({ path, content });
  };
  const read = (p) => {
    try {
      return readFileSync(p, 'utf8');
    } catch {
      return null;
    }
  };
  for (const m of [...MANIFESTS, rules?.source && !/^https?:/.test(rules.source) ? rules.source : null].filter(Boolean)) {
    const p = join(dir, m);
    const t = existsSync(p) ? read(p) : null;
    if (t != null) add(m, t);
  }
  const { code, workflows, dockerfiles } = lf.scanFiles(dir);
  for (const f of [...workflows, ...dockerfiles]) {
    const r = rel(f);
    if (skip(r)) continue;
    const t = read(f);
    if (t != null) add(r, t);
  }
  for (const f of code) {
    const r = rel(f);
    if (skip(r) || files.some((x) => x.path === r)) continue;
    const t = read(f);
    if (t == null) continue;
    const env = /(^|\/)\.env(\.[\w-]+)?$/.test(r);
    let any = false;
    const lines = t.split('\n').map((line) => {
      if (env && SECRETISH.test(line.split('=')[0] || '')) return '';
      const ids = [...line.matchAll(lf.MODEL_ID)].map((x) => x[1]);
      const os = lf.MODEL_CONTEXT.test(line) ? [...line.matchAll(lf.O_MODEL_ID)].map((x) => x[1]) : [];
      if (!ids.length && !os.length) return '';
      any = true;
      return [...new Set(ids)].join(' ') + (os.length ? `${ids.length ? ' ' : ''}model: ${[...new Set(os)].map((o) => `"${o}"`).join(' ')}` : '');
    });
    if (any) add(r, lines.join('\n'));
  }
  return { files, left };
}

/** check_project: POST /v1/check, mapped back to checkProject's report so formatProjectReport reads it. */
export async function hostedCheck(key, dir = process.cwd(), { workflows = true } = {}) {
  const { files, left } = await checkPayload(dir);
  if (!files.length) return null; // nothing to check: the local answer says so, without a call
  const d = await apiCall('POST', '/v1/check', { key, body: { files }, timeoutMs: 30_000 });
  if (!Array.isArray(d.findings) || !Array.isArray(d.outdated)) throw new ApiFailure(200, 'bad_answer', 'the check answer had no findings');
  // Checks that need this machine (other manifests' versions, GitHub's workflow state) stay local.
  const { releaseVersionFacts, scheduledWorkflowFacts } = await import('./repohealth.js');
  const { loadRules } = await import('./rules.js');
  const { ignoreMatcher } = await import('./advisor.js');
  const skip = ignoreMatcher((await loadRules(dir))?.ignore);
  const facts = d.findings.map((f) => ({ ...f }));
  const seen = new Set(facts.map((f) => `${f.kind}|${f.file}|${f.found}`));
  const extra = releaseVersionFacts(dir).filter((f) => !skip(f.file));
  let workflowsSkipped = null;
  if (workflows) {
    const wf = await scheduledWorkflowFacts(dir).catch((e) => ({ facts: [], skipped: e.message }));
    extra.push(...wf.facts.filter((f) => !skip(f.file)));
    if (wf.skipped && !/^(no scheduled workflows|switched off)$/.test(wf.skipped)) workflowsSkipped = wf.skipped;
  }
  for (const f of extra) if (!seen.has(`${f.kind}|${f.file}|${f.found}`)) facts.push(f);
  const outdated = d.outdated.map((o) => ({ name: o.name, range: o.declared, system: o.ecosystem || 'npm', declaredMajor: o.declaredMajor, latest: o.latest, latestMajor: o.latestMajor, behind: o.behind, notes: o.agentNotes || [] }));
  const hasDeps = files.some((f) => MANIFESTS.includes(f.path));
  return {
    dir,
    found: hasDeps || facts.length > 0 || outdated.length > 0,
    outdated,
    checked: Array.from({ length: Number(d.checkedPackages) || 0 }, () => ({})), // the API sends the count only
    skipped: (d.skipped || []).map((s) => ({ name: s.name, range: s.declared, system: s.ecosystem || 'npm', reason: s.reason })),
    facts,
    workflowsSkipped,
    notSent: left,
    hosted: true,
  };
}
