// Team mode (qurren setup --key): key storage, hosted answers with local fallback, run reports and the
// ROI holdout. No network: fetch is replaced by a fake that records every call. Keys are fake.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

const HOME = mkdtempSync(join(tmpdir(), 'qurren-team-home-'));
process.env.QURREN_HOME = HOME;
process.env.QURREN_FACTS_URL = 'off';
process.env.QURREN_FACTS_CACHE = join(HOME, 'facts-cache.json');
process.env.QURREN_API_URL = 'https://api.test.invalid';
process.env.QURREN_LOG = 'off';
delete process.env.QURREN_API_KEY;
delete process.env.ONESHOT_API_KEY;
delete process.env.CLAUDE_CODE_SESSION_ID;
delete process.env.QURREN_SHARE;

const team = await import('../src/team.js');
const runs = await import('../src/runs.js');
const { startMcpServer } = await import('../src/mcp.js');
const { stopHook, init } = await import('../src/install.js');
const { main } = await import('../src/cli.js');
const { config } = await import('../src/usage.js');

const KEY = 'qk_test_' + 'a'.repeat(32);
const KEY2 = 'qk_live_' + 'b'.repeat(32);
const API = 'https://api.test.invalid';

// ---------- a fake fetch ----------

let calls = [];
let routes = {};
const realFetch = globalThis.fetch;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => {
  calls = [];
  routes = {};
  team.resetNotes();
  delete process.env.QURREN_API_KEY;
  rmSync(join(HOME, 'config.json'), { force: true });
  rmSync(join(HOME, 'sessions'), { recursive: true, force: true });
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    const call = { url: u, method: opts.method || 'GET', headers: opts.headers || {}, body: opts.body ? JSON.parse(opts.body) : undefined };
    calls.push(call);
    if (u.startsWith(API)) {
      const path = u.slice(API.length);
      const route = Object.entries(routes).find(([k]) => `${call.method} ${path}`.startsWith(k));
      if (!route) return json(404, { error: { code: 'not_found', message: 'no route' } });
      return route[1](call);
    }
    throw new TypeError('fetch failed (no network in tests)'); // registries, endoflife.date, GitHub: offline
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});
const apiCalls = () => calls.filter((c) => c.url.startsWith(API));
const saveKey = (k = KEY) => writeFileSync(join(HOME, 'config.json'), JSON.stringify({ installId: 'x', apiKey: k }), { mode: 0o600 });

/** Capture stdout lines from log() and anything written to stderr. */
async function capture(fn) {
  const out = [];
  const err = [];
  const write = process.stderr.write;
  const log = console.log;
  process.stderr.write = (s) => (err.push(String(s)), true);
  console.log = (...a) => out.push(a.join(' '));
  try {
    const r = await fn((s) => out.push(s));
    return { r, out: out.join('\n'), err: err.join('') };
  } finally {
    process.stderr.write = write;
    console.log = log;
  }
}

// ---------- an MCP client over in-memory streams ----------

function mcp(opts = {}) {
  const input = new PassThrough();
  const output = new PassThrough();
  const waiting = new Map();
  let buf = '';
  output.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const msg = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      waiting.get(msg.id)?.(msg);
    }
  });
  const rl = startMcpServer({ input, output, ...opts });
  let id = 0;
  const call = (method, params) => new Promise((res) => {
    const n = ++id;
    waiting.set(n, res);
    input.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n');
  });
  return {
    call,
    init: (name = 'claude-code') => call('initialize', { clientInfo: { name }, protocolVersion: '2025-06-18' }),
    tool: async (name, args) => (await call('tools/call', { name, arguments: args })).result,
    close: () => rl.close(),
  };
}

const project = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-team-proj-'));
  for (const [f, c] of Object.entries(files)) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), typeof c === 'string' ? c : JSON.stringify(c, null, 2));
  }
  return dir;
};

// ---------- the key ----------

test('key format: the API\'s own (qk_live_/qk_test_ + 32 base64url characters, old osk_test_)', () => {
  assert.ok(team.isKeyFormat(KEY));
  assert.ok(team.isKeyFormat('qk_live_' + 'Ab9-_'.repeat(6) + 'xy'));
  assert.ok(team.isKeyFormat('osk_test_' + 'c'.repeat(32)));
  for (const bad of ['', 'qk_live_short', 'qk_prod_' + 'a'.repeat(32), 'sk-ant-' + 'a'.repeat(32), KEY + 'a', ` ${KEY}`, 'qk_live_' + 'a'.repeat(31) + '!', null, undefined]) {
    assert.equal(team.isKeyFormat(bad), false, String(bad));
  }
  assert.equal(team.maskKey(KEY2), 'qk_live_bbbbb…');
});

test('setup --key: checks with the free usage call, saves with 0600 (folder 0700), never prints the key', async () => {
  routes['GET /v1/usage'] = (c) => (c.headers.authorization === `Bearer ${KEY}` ? json(200, { callsThisMonth: 3, cardOnFile: true }) : json(401, { error: { code: 'invalid_key', message: 'no' } }));
  // an existing, world-readable config and folder get tightened
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ installId: 'x' }), { mode: 0o644 });
  chmodSync(join(HOME, 'config.json'), 0o644);
  chmodSync(HOME, 0o755);
  const { r, out, err } = await capture((log) => team.setKey(KEY, { log }));
  assert.equal(r, 0);
  assert.equal(apiCalls().length, 1);
  assert.equal(apiCalls()[0].url, `${API}/v1/usage`);
  assert.equal(config().apiKey, KEY);
  const file = join(HOME, 'config.json');
  if (process.platform !== 'win32') {
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.equal(statSync(HOME).mode & 0o777, 0o700);
  }
  assert.match(out, /Team mode is on: qk_test_aaaaa…/);
  assert.ok(!out.includes(KEY) && !err.includes(KEY), 'the full key is never printed');
  assert.equal(team.teamKey().source, 'file');
  // later writes to config.json (sharing choice, counters) keep it private
  const { saveConfig } = await import('../src/usage.js');
  saveConfig({ share: false });
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(config().apiKey, KEY);
  const st = await capture(() => main(['team']));
  assert.match(st.out, /Team mode: on \(qk_test_aaaaa…, from .*config\.json\)/);
  assert.ok(!st.out.includes(KEY));
});

test('setup --key: a refused key (401) or a malformed one is not saved', async () => {
  routes['GET /v1/usage'] = () => json(401, { error: { code: 'invalid_key', message: 'This API key is not valid or was revoked.' } });
  const a = await capture(() => main(['setup', '--key', KEY2, '--yes'])); // stops before touching any agent
  assert.equal(a.r, 1);
  assert.match(a.out, /refused the key qk_live_bbbbb… \(invalid_key\).*Nothing was saved/);
  assert.ok(!a.out.includes(KEY2));
  assert.equal(config().apiKey, undefined);
  calls = [];
  const b = await capture(() => main(['setup', '--key=qk_live_oops', '--yes']));
  assert.equal(b.r, 2);
  assert.match(b.out, /isn't a Qurren API key/);
  assert.equal(apiCalls().length, 0, 'a malformed key is never sent');
  assert.equal(config().apiKey, undefined);
});

test('QURREN_API_KEY wins over the saved key; QURREN_API_KEY=off turns team mode off for the run', () => {
  saveKey(KEY);
  assert.equal(team.teamKey().key, KEY);
  process.env.QURREN_API_KEY = KEY2;
  assert.deepEqual(team.teamKey(), { key: KEY2, source: 'env' });
  assert.match(team.teamStatus().line, /qk_live_bbbbb…, from QURREN_API_KEY/);
  process.env.QURREN_API_KEY = 'off';
  assert.equal(team.teamKey(), null);
  delete process.env.QURREN_API_KEY;
});

test('setup --key off (and team off) removes the saved key and keeps the rest of the config', async () => {
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ installId: 'keep-me', share: true, apiKey: KEY }));
  const { r, out } = await capture(() => main(['setup', '--key', 'off']));
  assert.equal(r, 0);
  assert.match(out, /Team mode is off/);
  const c = JSON.parse(readFileSync(join(HOME, 'config.json'), 'utf8'));
  assert.equal(c.apiKey, undefined);
  assert.equal(c.installId, 'keep-me');
  assert.equal(c.share, true);
  assert.equal(team.teamKey(), null);
  assert.equal(apiCalls().length, 0);
  saveKey(KEY);
  assert.equal((await capture(() => main(['team', 'off']))).r, 0);
  assert.equal(config().apiKey, undefined);
});

// ---------- hosted answers ----------

const FACTS = {
  topic: 'all',
  generatedAt: '2026-12-01T06:00:00Z',
  models: { anthropic: { newest: ['claude-opus-9-9'], alsoCurrent: [], notes: 'Hosted note.', outdatedExamples: ['claude-3-opus'], source: 'x', checkedAt: '2026-12-01' } },
  runtimes: { node: { ltsMajor: 26, ltsVersion: '26.1.0', currentMajor: 27, supportedMajors: [24, 26, 27], docker: 'node:26-alpine (or node:26-slim)', githubActions: 'node-version: 26' }, python: { latest: '3.15', latestVersion: '3.15.1', supported: ['3.12', '3.13', '3.14', '3.15'], docker: 'python:3.15-slim' } },
  githubActions: { 'actions/checkout': { major: 9, uses: 'actions/checkout@v9' } },
};

test('hosted: each MCP tool answers from the API with the same wording as the local engine', async () => {
  saveKey(KEY);
  routes['GET /v1/facts'] = () => json(200, FACTS);
  routes['GET /v1/packages/'] = (c) => json(200, { package: c.url.includes('%40scope/lib') ? '@scope/lib' : 'zod', ecosystem: 'npm', exists: true, latest: '9.0.0', latestMajor: 9, install: 'npm install zod@latest', agentNotes: [], advice: 'Current version: zod@9.0.0 (major 9; source: registry.npmjs.org). Install with: npm install zod@latest' });
  routes['POST /v1/requests/check'] = (c) => json(200, { provider: 'anthropic', model: c.body.body.model, accepted: false, errors: [{ status: 400, message: 'bad' }], cost: null, text: 'Not accepted: hosted said so.' });
  routes['POST /v1/check'] = () => json(200, {
    ok: false,
    summary: {},
    outdated: [{ name: 'zod', ecosystem: 'npm', declared: '^3.0.0', declaredMajor: 3, latest: '9.0.0', latestMajor: 9, behind: 6, fix: 'npm install zod@latest', agentNotes: [] }],
    findings: [{ kind: 'model-retired', level: 'error', file: 'src/ai.mjs', line: 2, found: 'claude-3-5-sonnet-20241022', fix: 'claude-opus-9-9', message: 'claude-3-5-sonnet-20241022 was retired. Use claude-opus-9-9.' }],
    skipped: [],
    checkedPackages: 1,
  });
  const dir = project({ 'package.json': { dependencies: { zod: '^3.0.0' } }, '.github/workflows/ci.yml': 'jobs:\n  t:\n    steps:\n      - uses: actions/checkout@v4\n' });
  const s = mcp({ session: { env: {}, parents: [], waitMs: 0 } }); // Claude Code, no session record: Qurren on
  await s.init();
  const facts = await s.tool('current_facts', { topic: 'all', detail: 'full' });
  assert.match(facts.content[0].text, /AI models, anthropic: newest claude-opus-9-9\. Hosted note\./);
  assert.match(facts.content[0].text, /Node\.js: current LTS is 26 \(26\.1\.0\)/);
  assert.match(facts.content[0].text, /actions\/checkout@v9/);
  const pkg = await s.tool('check_package', { name: 'zod @scope/lib' });
  assert.match(pkg.content[0].text, /^Current version: zod@9\.0\.0/);
  const req = await s.tool('check_request', { body: { model: 'claude-x', max_tokens: 1 } });
  assert.equal(req.content[0].text, 'Not accepted: hosted said so.');
  const chk = await s.tool('check_project', { path: dir });
  assert.match(chk.content[0].text, /✗ src\/ai\.mjs:2: claude-3-5-sonnet-20241022 was retired/);
  assert.match(chk.content[0].text, /zod "\^3\.0\.0" → current is 9\.0\.0 \(6 majors behind\)/);
  assert.match(chk.content[0].text, /Fix: npm install zod@latest/);
  s.close();

  const a = apiCalls();
  assert.ok(a.every((c) => c.headers.authorization === `Bearer ${KEY}`));
  assert.ok(a.some((c) => c.method === 'GET' && c.url === `${API}/v1/facts?topic=all`));
  assert.ok(a.some((c) => c.url === `${API}/v1/packages/zod?ecosystem=npm`));
  assert.ok(a.some((c) => c.url === `${API}/v1/packages/%40scope/lib?ecosystem=npm`));
  assert.deepEqual(a.find((c) => c.url.endsWith('/v1/requests/check')).body, { body: { model: 'claude-x', max_tokens: 1 } });
  const sent = a.find((c) => c.url.endsWith('/v1/check')).body.files;
  assert.deepEqual(sent.map((f) => f.path).sort(), ['.github/workflows/ci.yml', 'package.json']);
});

test('hosted check: sends manifests and config whole, and from code only the model names (same lines), within the limits', async () => {
  const dir = project({
    'package.json': { name: 'x', dependencies: { zod: '^3.0.0' } },
    '.qurren.json': { ignore: ['vendor/'] },
    'src/ai.mjs': 'import x from "secret-internal";\nconst m = "claude-3-5-sonnet-20241022"; // pick\nexport const ok = 1;\nconst r = { model: "o1" };\n',
    'src/plain.js': 'export const nothing = 42;\n',
    'vendor/old.js': 'const m = "claude-2.1";\n',
    '.env': 'ANTHROPIC_API_KEY=sk-ant-gpt-4-looking-secret\nMODEL=gpt-4o\n',
    Dockerfile: 'FROM node:18-alpine\nRUN echo hi\n',
  });
  const { files, left } = await team.checkPayload(dir);
  const by = Object.fromEntries(files.map((f) => [f.path, f.content]));
  assert.deepEqual(Object.keys(by).sort(), ['.env', '.qurren.json', 'Dockerfile', 'package.json', 'src/ai.mjs']);
  assert.equal(by['package.json'], readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(by.Dockerfile, 'FROM node:18-alpine\nRUN echo hi\n');
  assert.equal(by['src/ai.mjs'], '\nclaude-3-5-sonnet-20241022\n\nmodel: "o1"\n');
  assert.ok(!by['src/ai.mjs'].includes('secret-internal'));
  assert.equal(by['.env'], '\ngpt-4o\n');
  assert.deepEqual(left, []);
  // limits: a file over 512 KB is left out and named
  writeFileSync(join(dir, 'requirements.txt'), 'x'.repeat(team.CHECK_LIMITS.fileBytes + 1));
  assert.deepEqual((await team.checkPayload(dir)).left, ['requirements.txt']);
});

test('fallback: 5xx, a timeout or no connection → local answer, said once on stderr', async () => {
  saveKey(KEY);
  for (const fail of [() => json(503, { error: { code: 'unavailable', message: 'x' } }), () => json(429, { error: { code: 'rate_limited', message: 'x' } }), () => { throw new DOMException('timed out', 'TimeoutError'); }, () => { throw new TypeError('fetch failed'); }]) {
    team.resetNotes();
    routes['POST /v1/requests/check'] = fail;
    const { err } = await capture(async () => {
      const s = mcp();
      await s.init('cursor');
      const one = await s.tool('check_request', { body: { model: 'claude-x' } });
      const two = await s.tool('check_request', { body: { model: 'claude-x' } });
      s.close();
      assert.doesNotMatch(one.content[0].text, /hosted/);
      assert.equal(one.content[0].text, two.content[0].text);
    });
    assert.equal(team.notes.length, 1, err);
    assert.match(err, /Qurren team mode: the Qurren API (answered 503|is rate limiting|is unreachable \(no answer within|is unreachable \(could not connect).*answering locally/);
    assert.ok(!err.includes(KEY));
  }
});

test('fallback: 402 (no card / cap reached) → local answer and the API\'s fix, once', async () => {
  saveKey(KEY);
  routes['GET /v1/facts'] = () => json(402, { error: { code: 'need_card', message: 'The 100 free calls are used. Add a card in the dashboard to keep going.', docs: '/docs/errors#need_card' } });
  const { r, err } = await capture(async () => {
    const s = mcp();
    await s.init('cursor');
    const a = await s.tool('current_facts', {});
    await s.tool('current_facts', {});
    s.close();
    return a;
  });
  assert.match(r.content[0].text, /^Current facts/);
  assert.equal(team.notes.length, 1);
  assert.match(err, /Add a card in the dashboard to keep going\. \(https:\/\/api\.test\.invalid\/docs\/errors#need_card\) Answering locally/);
});

test('no key: no call to the Qurren API from any tool, command or hook, and no session files', async () => {
  const dir = project({ 'package.json': { dependencies: { zod: '^3.0.0' } }, 'ai.mjs': 'const m = "claude-3-5-sonnet-20241022";\n' });
  const s = mcp();
  await s.init();
  assert.equal((await s.call('tools/list')).result.tools.length >= 3, true);
  await s.tool('current_facts', {});
  await s.tool('check_package', { name: 'zod' });
  await s.tool('check_project', { path: dir });
  await s.tool('check_request', { body: { model: 'claude-x' } });
  s.close();
  await capture(async () => {
    await main(['facts']);
    await main(['check', '--path=' + dir]);
    await main(['team']);
  });
  const sid = '11111111-2222-3333-4444-555555555555';
  await stopHook(JSON.stringify({ cwd: dir, hook_event_name: 'SessionStart', session_id: sid }));
  await stopHook(JSON.stringify({ cwd: dir, hook_event_name: 'Stop', session_id: sid }));
  await stopHook(JSON.stringify({ cwd: dir, hook_event_name: 'SessionEnd', session_id: sid }));
  assert.deepEqual(apiCalls(), []);
  assert.ok(!calls.some((c) => c.url.includes('qurren.com/v1') || c.url.includes('api.qurren')));
  assert.equal(existsSync(join(HOME, 'sessions')), false);
});

// ---------- runs and the holdout ----------

const RUN_ID = '0b5f9a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
function transcript(dir) {
  const p = join(dir, 'session.jsonl');
  const e = (o) => JSON.stringify(o);
  const lines = [
    e({ type: 'user', timestamp: '2026-12-03T10:00:00.000Z', message: { role: 'user', content: 'secret prompt text' } }),
    e({ type: 'assistant', timestamp: '2026-12-03T10:00:02.000Z', message: { id: 'm1', model: 'claude-sonnet-5-5', content: [{ type: 'text', text: 'secret answer' }], usage: { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 50 } } }),
    e({ type: 'assistant', timestamp: '2026-12-03T10:00:03.000Z', message: { id: 'm1', model: 'claude-sonnet-5-5', content: [{ type: 'tool_use' }], usage: { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 50 } } }),
    e({ type: 'user', timestamp: '2026-12-03T10:00:04.000Z', message: { role: 'user', content: [{ type: 'tool_result', content: 'file contents' }] } }),
    e({ type: 'assistant', timestamp: '2026-12-03T10:00:10.000Z', message: { id: 'm2', model: 'claude-sonnet-5-5', content: [], usage: { input_tokens: 5, output_tokens: 20 } } }),
    e({ type: 'user', timestamp: '2026-12-03T11:00:00.000Z', message: { role: 'user', content: 'second prompt' } }), // an hour idle: not counted
    e({ type: 'assistant', timestamp: '2026-12-03T11:00:05.000Z', message: { id: 'm3', model: '<synthetic>', content: [], usage: { input_tokens: 0, output_tokens: 0 } } }),
  ];
  writeFileSync(p, lines.join('\n') + '\n');
  return p;
}

test('transcript numbers: each message once, active time only, the main model', () => {
  const dir = project({});
  assert.deepEqual(runs.transcriptStats(transcript(dir)), { model: 'claude-sonnet-5-5', tokens_in: 1115, tokens_out: 70, duration_ms: 15_000 });
  assert.equal(runs.transcriptStats(join(dir, 'missing.jsonl')), null);
});

test('runs: SessionStart asks /v1/runs/start, SessionEnd reports numbers only, with the run_id', async () => {
  saveKey(KEY);
  routes['POST /v1/runs/start'] = () => json(200, { run_id: RUN_ID, arm: 'qurren', use_qurren: true, measuring: true, billed: false });
  routes['POST /v1/runs'] = () => json(200, { recorded: 1, duplicates: 0, billed: false });
  const dir = project({ 'package.json': { dependencies: {} } });
  const sid = 'aaaaaaaa-0000-4000-8000-000000000001';
  const base = { cwd: dir, session_id: sid, transcript_path: transcript(dir) };
  assert.equal((await stopHook(JSON.stringify({ ...base, hook_event_name: 'SessionStart' }))).code, 0);
  assert.equal(apiCalls().filter((c) => c.url === `${API}/v1/runs/start`).length, 1);
  assert.equal(runs.readSession(sid).run_id, RUN_ID);
  assert.equal((await stopHook(JSON.stringify({ ...base, hook_event_name: 'Stop' }))).code, 0);
  assert.equal(apiCalls().filter((c) => c.url === `${API}/v1/runs`).length, 0, 'Stop only keeps the numbers');
  assert.equal(runs.readSession(sid).stats.tokens_out, 70);
  await stopHook(JSON.stringify({ ...base, hook_event_name: 'SessionEnd', reason: 'exit' }));
  const rep = apiCalls().filter((c) => c.url === `${API}/v1/runs`);
  assert.equal(rep.length, 1);
  assert.deepEqual(rep[0].body, { runs: [{ run_id: RUN_ID, model: 'claude-sonnet-5-5', tokens_in: 1115, tokens_out: 70, duration_ms: 15_000, outcome: 'unknown', used_qurren: true }] });
  for (const k of Object.keys(rep[0].body.runs[0])) assert.ok(runs.RUN_FIELDS.includes(k), k);
  assert.ok(!JSON.stringify(rep[0].body).includes('secret'));
  assert.ok(runs.readSession(sid).reported_at);
  // a resumed session keeps its run (no second start) and isn't reported twice
  await stopHook(JSON.stringify({ ...base, hook_event_name: 'SessionStart', source: 'resume' }));
  await stopHook(JSON.stringify({ ...base, hook_event_name: 'SessionEnd' }));
  assert.equal(apiCalls().filter((c) => c.url === `${API}/v1/runs/start`).length, 1);
  assert.equal(apiCalls().filter((c) => c.url === `${API}/v1/runs`).length, 1);
});

test('runs: a session whose end was missed is reported at the next start; no run_id (ROI off) → nothing reported', async () => {
  saveKey(KEY);
  routes['POST /v1/runs'] = () => json(200, { recorded: 1 });
  mkdirSync(join(HOME, 'sessions'), { recursive: true });
  const old = new Date(Date.now() - 2 * 3600e3).toISOString();
  writeFileSync(join(HOME, 'sessions', 'old-session.json'), JSON.stringify({ run_id: RUN_ID, use_qurren: false, started_at: old, last_at: old, stats: { model: 'claude-sonnet-5-5', tokens_in: 5, tokens_out: 6, duration_ms: 7 } }));
  routes['POST /v1/runs/start'] = () => json(200, { run_id: null, arm: 'qurren', use_qurren: true, measuring: false });
  const dir = project({});
  const sid = 'aaaaaaaa-0000-4000-8000-000000000002';
  await stopHook(JSON.stringify({ cwd: dir, session_id: sid, hook_event_name: 'SessionStart' }));
  const rep = apiCalls().filter((c) => c.url === `${API}/v1/runs`);
  assert.equal(rep.length, 1);
  assert.deepEqual(rep[0].body.runs, [{ run_id: RUN_ID, model: 'claude-sonnet-5-5', tokens_in: 5, tokens_out: 6, duration_ms: 7, outcome: 'unknown', used_qurren: false }]);
  await stopHook(JSON.stringify({ cwd: dir, session_id: sid, hook_event_name: 'Stop', transcript_path: transcript(dir) }));
  await stopHook(JSON.stringify({ cwd: dir, session_id: sid, hook_event_name: 'SessionEnd', transcript_path: transcript(dir) }));
  assert.equal(apiCalls().filter((c) => c.url === `${API}/v1/runs`).length, 1, 'no run_id: this session is not reported');
});

test('runs: API failures never break the hook (start unreachable → Qurren stays on; report fails → kept for later)', async () => {
  saveKey(KEY);
  routes['POST /v1/runs/start'] = () => { throw new TypeError('down'); };
  const dir = project({});
  const sid = 'aaaaaaaa-0000-4000-8000-000000000003';
  assert.equal((await stopHook(JSON.stringify({ cwd: dir, session_id: sid, hook_event_name: 'SessionStart' }))).code, 0);
  assert.equal(runs.readSession(sid), null);
  assert.equal(runs.isHoldout(sid), false);
  mkdirSync(join(HOME, 'sessions'), { recursive: true });
  writeFileSync(join(HOME, 'sessions', `${sid}.json`), JSON.stringify({ run_id: RUN_ID, use_qurren: true, started_at: new Date().toISOString() }));
  routes['POST /v1/runs'] = () => json(500, { error: { code: 'server_error', message: 'x' } });
  assert.equal((await stopHook(JSON.stringify({ cwd: dir, session_id: sid, hook_event_name: 'SessionEnd', transcript_path: transcript(dir) }))).code, 0);
  assert.equal(runs.readSession(sid).reported_at, undefined);
});

test('holdout: the MCP server lists no tools and answers "not used in this session"; Stop never blocks', async () => {
  saveKey(KEY);
  routes['POST /v1/runs/start'] = () => json(200, { run_id: RUN_ID, arm: 'holdout', use_qurren: false, measuring: true });
  const dir = project({ 'package.json': { dependencies: {} } });
  const sid = 'aaaaaaaa-0000-4000-8000-000000000004';
  const hook = (ev, extra = {}) => stopHook(JSON.stringify({ cwd: dir, session_id: sid, hook_event_name: ev, ...extra }));
  assert.equal((await hook('SessionStart')).code, 0);
  assert.equal(runs.isHoldout(sid), true);

  const s = mcp({ session: { env: { CLAUDE_CODE_SESSION_ID: sid } } });
  const init0 = await s.init();
  assert.match(init0.result.instructions, /Qurren is paused for this session/);
  assert.deepEqual((await s.call('tools/list')).result.tools, []);
  const r = await s.tool('current_facts', {});
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /paused for this session/);
  s.close();
  assert.equal(apiCalls().filter((c) => c.url.includes('/v1/facts')).length, 0);

  // A retired model added this turn blocks a normal session, but not a holdout one.
  await hook('Stop');
  writeFileSync(join(dir, 'ai.mjs'), 'export const m = "claude-3-5-sonnet-20241022";\n');
  const stop = await hook('Stop', { transcript_path: transcript(dir) });
  assert.equal(stop.code, 0);
  assert.equal(stop.message, '');
  assert.equal(runs.readSession(sid).stats.tokens_out, 70, 'its numbers are still kept for the report');
  const control = 'aaaaaaaa-0000-4000-8000-000000000005';
  routes['POST /v1/runs/start'] = () => json(200, { run_id: RUN_ID, arm: 'qurren', use_qurren: true, measuring: true });
  const dir2 = project({ 'package.json': { dependencies: {} } });
  await stopHook(JSON.stringify({ cwd: dir2, session_id: control, hook_event_name: 'SessionStart' }));
  await stopHook(JSON.stringify({ cwd: dir2, session_id: control, hook_event_name: 'Stop' }));
  writeFileSync(join(dir2, 'ai.mjs'), 'export const m = "claude-3-5-sonnet-20241022";\n');
  assert.equal((await stopHook(JSON.stringify({ cwd: dir2, session_id: control, hook_event_name: 'Stop' }))).code, 2);
});

test('holdout: the MCP server finds its session through the Claude Code process when no session ID is passed', async () => {
  saveKey(KEY);
  mkdirSync(join(HOME, 'sessions'), { recursive: true });
  writeFileSync(join(HOME, 'sessions', 'sess-a.json'), JSON.stringify({ run_id: RUN_ID, use_qurren: false, pid: 4242, started_at: new Date().toISOString() }));
  assert.equal((await runs.mcpSession({ env: {}, parents: [999, 4242], waitMs: 0 })).use_qurren, false);
  assert.equal(await runs.mcpSession({ env: {}, parents: [999], waitMs: 0 }), null);
  const s = mcp({ session: { env: {}, parents: [4242], waitMs: 0 } });
  await s.init();
  assert.deepEqual((await s.call('tools/list')).result.tools, []);
  s.close();
  // Other agents (no hooks, no reports) always get the tools.
  const c = mcp({ session: { env: {}, parents: [4242], waitMs: 0 } });
  await c.init('cursor');
  assert.ok((await c.call('tools/list')).result.tools.length >= 3);
  c.close();
});

test('init and the plugin add a SessionEnd hook that starts Qurren only when a key is set', () => {
  const dir = project({});
  init(dir);
  const s = JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'));
  assert.equal(s.hooks.SessionEnd.length, 1);
  assert.match(s.hooks.SessionEnd[0].hooks[0].command, /QURREN_API_KEY.*apiKey.*npx -y qurren hook/);
  init(dir);
  assert.equal(JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8')).hooks.SessionEnd.length, 1);
  const plugin = JSON.parse(readFileSync(new URL('../plugin/hooks/hooks.json', import.meta.url), 'utf8'));
  assert.match(plugin.hooks.SessionEnd[0].hooks[0].command, /QURREN_API_KEY.*apiKey.*npx -y qurren@0 hook/);
  assert.ok(readdirSync(HOME).length >= 0);
});
