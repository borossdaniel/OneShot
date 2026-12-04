import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

process.env.QURREN_HOME = mkdtempSync(join(tmpdir(), 'qurren-home-'));
process.env.QURREN_FACTS_URL = 'off';
process.env.QURREN_TODAY = '2026-11-26';
delete process.env.QURREN_SHARE;
const U = await import('../src/usage.js');
const { checkProject } = await import('../src/advisor.js');

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-proj-'));
  mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
  writeFileSync(join(dir, 'ai.mjs'), 'export const m = "claude-3-5-sonnet-20241022";\n');
  writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'on: push\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v3\n');
  return dir;
}

test('a check logs each finding once, and a later check logs what got fixed', async () => {
  const dir = project();
  const first = U.recordCheck(dir, await checkProject(dir), { tool: 'hook', agent: 'claude-code' });
  assert.ok(first.found.some((f) => f.kind === 'model' && f.name === 'claude-3-5-sonnet-20241022'));
  assert.ok(first.found.some((f) => f.kind === 'action' && f.name === 'actions/checkout' && f.found === 'v3'));
  assert.equal(first.fixed.length, 0);
  const again = U.recordCheck(dir, await checkProject(dir), { tool: 'hook', agent: 'claude-code' });
  assert.equal(again.fixed.length, 0);
  writeFileSync(join(dir, 'ai.mjs'), 'export const m = "claude-sonnet-5-5";\n');
  const after = U.recordCheck(dir, await checkProject(dir), { tool: 'hook', agent: 'claude-code' });
  assert.deepEqual(after.fixed.map((f) => f.name), ['claude-3-5-sonnet-20241022']);
  const log = U.readLog();
  assert.equal(log.filter((e) => e.type === 'found' && e.name === 'actions/checkout').length, 1, 'logged once, not per check');
  const s = U.stats({ days: 7 });
  assert.equal(s.fixed, 1);
  assert.equal(s.retiredModels, 1);
  assert.match(U.formatStats(s), /1 outdated value fixed/);
});

test('only whitelisted public facts can leave the machine', () => {
  const base = { t: '2026-12-01T10:00:00Z', type: 'found', tool: 'cli', agent: 'cursor' };
  const ok = U.toShared({ ...base, kind: 'package', system: 'npm', name: '@supabase/supabase-js', found: '1', current: '2', project: 'abc', file: 'src/x.js' });
  assert.deepEqual(Object.keys(ok).sort(), ['agent', 'current', 'day', 'found', 'kind', 'name', 'system', 'tool', 'type']);
  assert.equal(ok.day, '2026-12-01');
  for (const bad of [
    { ...base, kind: 'team-rule', name: 'gpt-4o' },
    { ...base, kind: 'model', name: 'ft:gpt-4o:acme-corp:custom:abc', found: 'ft:gpt-4o:acme-corp:custom:abc' },
    { ...base, kind: 'model', name: 'my-company-llm' },
    { ...base, kind: 'package', system: 'npm', name: '../../etc/passwd', found: '1' },
    { ...base, kind: 'package', system: 'maven', name: 'x', found: '1' },
    { ...base, kind: 'action', name: 'acme/private-action/sub/dir', found: 'v1' },
    { ...base, kind: 'runtime', name: 'ruby', found: '2' },
    { ...base, kind: 'package', system: 'npm', name: 'zod', found: '3 /Users/dan/secret' },
    { ...base, type: 'check', kind: 'package', system: 'npm', name: 'zod' },
    { ...base, agent: 'Claude Code <dan@example.com>', kind: 'package', system: 'npm', name: 'zod', found: '3' },
  ]) assert.equal(U.toShared(bad), null, JSON.stringify(bad));
});

test('sharing: nothing is sent while off; when on, exactly the preview is sent, once', async () => {
  const got = [];
  const srv = createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      got.push(JSON.parse(b));
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
    });
  });
  await new Promise((r) => srv.listen(0, r));
  process.env.QURREN_EVENTS_URL = `http://127.0.0.1:${srv.address().port}/api/events`;
  try {
    U.saveConfig({ share: false });
    assert.equal((await U.flush({ force: true })).sent, 0);
    assert.equal(got.length, 0);
    const preview = U.pendingShared().events;
    assert.ok(preview.length >= 3);
    U.saveConfig({ share: true });
    const r = await U.flush({ force: true });
    assert.equal(r.sent, preview.length);
    assert.equal(got.length, 1);
    assert.deepEqual(got[0].events, preview);
    assert.match(got[0].install, /^[a-f0-9]{24}$/);
    const text = JSON.stringify(got[0]);
    for (const leak of ['project', 'file', 'ai.mjs', 'qurren-proj', tmpdir()]) assert.ok(!text.includes(leak), `payload must not contain ${leak}`);
    assert.equal((await U.flush({ force: true })).sent, 0, 'already sent');
    process.env.QURREN_SHARE = '0';
    assert.equal(U.shareState(), false, 'the env var wins');
  } finally {
    delete process.env.QURREN_SHARE;
    delete process.env.QURREN_EVENTS_URL;
    srv.close();
  }
});

test('CLI: share status / preview / off, and stats', () => {
  const bin = new URL('../bin/qurren.js', import.meta.url).pathname;
  const run = (...a) => spawnSync(process.execPath, [bin, ...a], { encoding: 'utf8', env: process.env });
  assert.match(run('share', 'off').stdout, /Sharing is off/);
  assert.match(run('share', 'status').stdout, /Sharing: off/);
  const p = run('share', 'preview').stdout;
  assert.match(p, /"v": 1/);
  assert.match(p, /exactly what would be sent if you turn sharing on/);
  assert.match(run('stats', '--all').stdout, /outdated value/);
  assert.equal(JSON.parse(run('stats', '--json').stdout).share, false);
});

test('server: intake validates, de-duplicates, and the public numbers need 3 machines', async () => {
  const site = spawnSync(process.execPath, [new URL('../web/build-site.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  assert.equal(site.status, 0, site.stderr);
  const out = new URL('../deploy/oneshot/api/', import.meta.url).pathname;
  process.env.QURREN_EVENTS_FILE = join(mkdtempSync(join(tmpdir(), 'qurren-db-')), 'events.jsonl');
  const { default: events } = await import(join(out, 'events.js'));
  const { default: data } = await import(join(out, 'data.js'));
  const call = async (h, method, body, url = '/api/x', headers = {}) => {
    let status = 0;
    let sent = '';
    const res = { setHeader() {}, status(s) { status = s; return this; }, send(b) { sent = b; return this; } };
    await h({ method, url, body, headers: { 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 200)}`, ...headers } }, res);
    return { status, json: (() => { try { return JSON.parse(sent); } catch { return sent; } })() };
  };
  const day = new Date().toISOString().slice(0, 10);
  const ev = (o) => ({ day, type: 'found', kind: 'package', system: 'npm', name: 'zod', found: '3', current: '4', tool: 'mcp', agent: 'cursor', ...o });
  const post = (install, list) => call(events, 'POST', { v: 1, install, client: '0.5.0', events: list });
  assert.equal((await call(events, 'GET')).status, 405);
  assert.equal((await post('nothex!', [ev()])).status, 400);
  const r1 = await post('a'.repeat(24), [ev(), ev(), ev({ name: '../x' }), ev({ kind: 'team-rule' }), ev({ type: 'fixed' })]);
  assert.equal(r1.status, 200);
  assert.equal(r1.json.dropped, 2);
  const rows = readFileSync(process.env.QURREN_EVENTS_FILE, 'utf8').trim().split('\n');
  assert.equal(rows.length, 2, 'the duplicate found counts once');
  assert.ok(!rows.join('').includes('10.0.0.'), 'no IP stored');
  let s = await call(data, 'GET', null, '/api/data');
  assert.equal(s.json.totals.machines, 1);
  assert.equal(s.json.items, undefined, 'the public endpoint has totals only');
  await post('b'.repeat(24), [ev()]);
  await post('c'.repeat(24), [ev({ found: '2' })]);
  s = await call(data, 'GET', null, '/api/data');
  assert.equal(s.json.totals.machines, 3);
  assert.match(s.json.license, /^CC BY 4\.0/);
  for (const k of ['items', 'agents', 'lookedUp']) assert.equal(s.json[k], undefined, `no ${k} in public data`);
  assert.ok(!JSON.stringify(s.json).includes('zod'), 'no package names in public data');
  // The detail and the raw dataset need the shared-data secret.
  assert.equal((await call(data, 'GET', null, '/api/data?detail=1')).status, 401, 'no secret set: no detail');
  process.env.SHARED_DATA_SECRET = 's3cret-for-tests';
  try {
    assert.equal((await call(data, 'GET', null, '/api/data?detail=1', { authorization: 'Bearer wrong' })).status, 401);
    assert.equal((await call(data, 'GET', null, '/api/data?format=csv')).status, 401);
    s = await call(data, 'GET', null, '/api/data?detail=1', { authorization: 'Bearer s3cret-for-tests' });
    assert.equal(s.json.items[0].name, 'zod');
    assert.equal(s.json.items[0].machines, 3);
    assert.equal(s.json.items[0].fixedOn, 1);
    assert.equal(s.json.items[0].wroteMost, '3');
    const csv = await call(data, 'GET', null, '/api/data?format=csv', { authorization: 'Bearer s3cret-for-tests' });
    assert.equal(csv.status, 200);
    assert.ok(!String(csv.json).includes('a'.repeat(24)), 'machine ids are re-hashed in the dataset');
  } finally {
    delete process.env.SHARED_DATA_SECRET;
  }
  delete process.env.QURREN_EVENTS_FILE;
});

test('flywheel: mistakes shared by 3+ machines come back in every agent\'s package advice', async () => {
  const srv = createServer((req, res) => res.end(JSON.stringify({ generatedAt: new Date().toISOString(), models: { providers: {} }, agentMistakes: { 'npm:zod': { wrote: '3', current: '4', machines: 12 } } })));
  await new Promise((r) => srv.listen(0, r));
  const reg = createServer((req, res) => res.end(JSON.stringify({ 'dist-tags': { latest: '4.6.7' }, versions: { '4.6.7': {} } })));
  await new Promise((r) => reg.listen(0, r));
  const env = { ...process.env };
  process.env.QURREN_FACTS_URL = `http://127.0.0.1:${srv.address().port}/facts.json`;
  process.env.QURREN_FACTS_CACHE = join(mkdtempSync(join(tmpdir(), 'qurren-cache-')), 'c.json');
  process.env.QURREN_REGISTRY = `http://127.0.0.1:${reg.address().port}`;
  process.env.QURREN_DEPSDEV = `http://127.0.0.1:${reg.address().port}`;
  try {
    const { adviseOne } = await import('../src/advisor.js?flywheel');
    const o = await adviseOne('zod', 'npm');
    assert.match(o.advice, /Agents of Qurren users wrote zod major 3 on 12 machines \(current major: 4\)/);
  } finally {
    Object.assign(process.env, { QURREN_FACTS_URL: env.QURREN_FACTS_URL });
    delete process.env.QURREN_REGISTRY;
    delete process.env.QURREN_DEPSDEV;
    srv.close();
    reg.close();
  }
});

test('learning per agent: followed advice, tool calls and tool errors are logged and shareable (only our own tool names)', async () => {
  const { mkdirSync: mk } = await import('node:fs');
  const dir = mkdtempSync(join(tmpdir(), 'qurren-follow-'));
  mk(join(dir, 'x'), { recursive: true });
  U.record('lookup', { kind: 'package', system: 'npm', name: 'zod', current: '4', tool: 'mcp', agent: 'codex' });
  const rep = { facts: [], outdated: [], checked: [{ name: 'zod', system: 'npm', declaredMajor: 4, latestMajor: 4, latest: '4.6.7' }] };
  U.recordCheck(dir, rep, { tool: 'mcp', agent: 'codex' });
  U.recordCheck(dir, rep, { tool: 'mcp', agent: 'codex' });
  const followed = U.readLog().filter((e) => e.type === 'followed' && e.name === 'zod');
  assert.equal(followed.length, 1, 'counted once per project');
  assert.equal(U.stats({ days: 7 }).followed >= 1, true);
  const base = { t: '2026-12-01T10:00:00Z', tool: 'mcp', agent: 'codex' };
  assert.deepEqual(U.toShared({ ...base, type: 'call', kind: 'tool', name: 'current_facts' }), { day: '2026-12-01', type: 'call', kind: 'tool', name: 'current_facts', tool: 'mcp', agent: 'codex' });
  assert.ok(U.toShared({ ...base, type: 'error', kind: 'tool', name: 'check_project' }));
  assert.equal(U.toShared({ ...base, type: 'call', kind: 'tool', name: 'some_other_tool' }), null);
  assert.ok(U.toShared({ ...followed[0] }));
});

test('share ask without a terminal never waits and keeps sharing off', () => {
  const home = mkdtempSync(join(tmpdir(), 'qurren-ask-'));
  const r = spawnSync(process.execPath, [new URL('../bin/qurren.js', import.meta.url).pathname, 'share', 'ask'], { input: 'y\n', env: { ...process.env, QURREN_HOME: home }, encoding: 'utf8', timeout: 10_000 });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /sharing stays off/);
  const conf = JSON.parse(readFileSync(join(home, 'config.json'), 'utf8'));
  assert.equal(conf.share, undefined);
});

test('settings: QURREN_* wins, the old ONESHOT_* names still work', async () => {
  const { spawnSync } = await import('node:child_process');
  const code = "import './src/env.js'; console.log(process.env.QURREN_SHARE, process.env.QURREN_NOTES);";
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8', env: { PATH: process.env.PATH, ONESHOT_SHARE: 'off', ONESHOT_NOTES: 'off', QURREN_NOTES: 'on' } });
  assert.equal(r.stdout.trim(), 'off on');
});
