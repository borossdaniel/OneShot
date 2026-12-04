import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startMockServer } from '../src/check-helpers.js';
process.env.QURREN_HOME ||= mkdtempSync(join(tmpdir(), 'qurren-home-'));
process.env.QURREN_FACTS_URL = 'off';
process.env.QURREN_LOG = 'off';
import { describeTrust, githubRepo, packageTrust, releaseVersionFacts, scheduledWorkflowFacts } from '../src/repohealth.js';

const DAY = 864e5;
function repo({ remote = 'git@github.com:acme/app.git', workflows = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-repo-'));
  mkdirSync(join(dir, '.git'));
  writeFileSync(join(dir, '.git', 'config'), `[core]\n\tbare = false\n[remote "origin"]\n\turl = ${remote}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`);
  mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
  for (const [n, body] of Object.entries(workflows)) writeFileSync(join(dir, '.github', 'workflows', n), body);
  return dir;
}
const SCHED = 'on:\n  schedule:\n    - cron: "0 3 * * 1"\njobs: {}\n';

test('githubRepo reads the origin remote (ssh and https forms)', (t) => {
  // Inside GitHub Actions, a non-GitHub remote falls back to GITHUB_REPOSITORY; test the plain case here.
  const saved = process.env.GITHUB_ACTIONS;
  delete process.env.GITHUB_ACTIONS;
  t.after(() => { if (saved !== undefined) process.env.GITHUB_ACTIONS = saved; });
  assert.equal(githubRepo(repo()), 'acme/app');
  assert.equal(githubRepo(repo({ remote: 'https://github.com/acme/web-app.git' })), 'acme/web-app');
  assert.equal(githubRepo(repo({ remote: 'https://gitlab.com/acme/x.git' })), null);
});

test('scheduled workflows: switched off by GitHub, switched off by hand, and never ran are flagged; healthy ones are not', async () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const wf = (id, path, state, created = '2026-01-01T00:00:00Z') => ({ id, name: path, path, state, created_at: created });
  const gh = await startMockServer((req) => {
    const path = req.path.split('?')[0];
    if (path === '/repos/acme/app/actions/workflows') {
      return { json: { workflows: [
        wf(1, '.github/workflows/audit.yml', 'disabled_inactivity'),
        wf(2, '.github/workflows/nightly.yml', 'disabled_manually'),
        wf(3, '.github/workflows/codeql.yml', 'active'),
        wf(4, '.github/workflows/ok.yml', 'active'),
        wf(5, '.github/workflows/new.yml', 'active', new Date(now - 2 * DAY).toISOString()),
        wf(6, '.github/workflows/ci.yml', 'disabled_manually'), // no schedule: not our business
      ] } };
    }
    if (path === '/repos/acme/app/actions/workflows/3/runs') return { json: { total_count: 0, workflow_runs: [] } };
    if (path === '/repos/acme/app/actions/workflows/4/runs') return { json: { total_count: 12, workflow_runs: [{ created_at: '2026-11-30T03:00:00Z' }] } };
    return { status: 404, json: {} };
  });
  Object.assign(process.env, { QURREN_GITHUB: gh.url, GITHUB_TOKEN: 'test-token' });
  try {
    const dir = repo({ workflows: { 'audit.yml': SCHED, 'nightly.yml': SCHED, 'codeql.yml': SCHED, 'ok.yml': SCHED, 'new.yml': SCHED, 'ci.yml': 'on: push\njobs: {}\n' } });
    const r = await scheduledWorkflowFacts(dir, { now });
    assert.equal(r.skipped, null);
    assert.deepEqual(r.facts.map((f) => [f.file, f.kind, f.found]), [
      ['.github/workflows/audit.yml', 'workflow-off', 'disabled_inactivity'],
      ['.github/workflows/codeql.yml', 'workflow-never-ran', 'no scheduled run'],
      ['.github/workflows/nightly.yml', 'workflow-off', 'disabled_manually'],
    ]);
    assert.match(r.facts[0].message, /switched the workflow off after 60 days without repository activity/);
    assert.match(r.facts[0].fix, /gh workflow enable/);
  } finally {
    delete process.env.QURREN_GITHUB;
    delete process.env.GITHUB_TOKEN;
    await gh.close();
  }
});

test('scheduled workflows: skipped quietly without a token, offline, or with no schedule', async () => {
  delete process.env.GITHUB_TOKEN;
  delete process.env.GH_TOKEN;
  const dir = repo({ workflows: { 'audit.yml': SCHED } });
  assert.deepEqual(await scheduledWorkflowFacts(dir), { facts: [], skipped: 'no GITHUB_TOKEN or GH_TOKEN' });
  assert.equal((await scheduledWorkflowFacts(repo())).skipped, 'no scheduled workflows');
  Object.assign(process.env, { QURREN_GITHUB: 'http://127.0.0.1:9', GITHUB_TOKEN: 'x' });
  try {
    const r = await scheduledWorkflowFacts(dir);
    assert.deepEqual(r.facts, []);
    assert.match(r.skipped, /GitHub API unreachable/);
  } finally {
    delete process.env.QURREN_GITHUB;
    delete process.env.GITHUB_TOKEN;
  }
});

test('release versions: server.json, plugin.json and package-lock.json must match package.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-rel-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'my-mcp', version: '0.4.4' }));
  writeFileSync(join(dir, 'server.json'), JSON.stringify({ version: '0.5.3', packages: [{ identifier: 'my-mcp', version: '0.5.3' }, { identifier: 'other', version: '9.9.9' }] }));
  mkdirSync(join(dir, '.claude-plugin'));
  writeFileSync(join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'x', version: '0.4.4' }));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ version: '0.4.3', packages: { '': { version: '0.4.3' } } }));
  const facts = releaseVersionFacts(dir);
  assert.deepEqual(facts.map((f) => `${f.file}: ${f.found}`), ['server.json: version 0.5.3', 'server.json: packages[0].version 0.5.3', 'package-lock.json: version 0.4.3', 'package-lock.json: packages[""].version 0.4.3']);
  assert.ok(facts.every((f) => f.level === 'warning' && /package\.json says 0\.4\.4/.test(f.message)));
  writeFileSync(join(dir, 'server.json'), JSON.stringify({ version: '0.4.4' }));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ version: '0.4.4' }));
  assert.deepEqual(releaseVersionFacts(dir), []);
  process.env.QURREN_RELEASE_CHECK = 'off';
  writeFileSync(join(dir, 'server.json'), JSON.stringify({ version: '1.0.0' }));
  assert.deepEqual(releaseVersionFacts(dir), []);
  delete process.env.QURREN_RELEASE_CHECK;
});

test('package trust: downloads, age and maintainer count; warnings for tiny, new or one-maintainer packages', async () => {
  const srv = await startMockServer((req) => {
    if (req.path === '/downloads/point/last-week/validate-bsn') return { json: { downloads: 4 } };
    if (req.path === '/validate-bsn/latest') return { json: { version: '1.0.0', maintainers: [{ name: 'someone', email: 'x@y.z' }] } };
    if (req.path === '/downloads/point/last-week/@scope%2Fbig') return { json: { downloads: 2500000 } };
    if (req.path === '/@scope%2Fbig/latest') return { json: { maintainers: [{}, {}, {}] } };
    return { status: 404, json: {} };
  });
  Object.assign(process.env, { QURREN_REGISTRY: srv.url, QURREN_NPM_DOWNLOADS: srv.url });
  try {
    assert.equal(await packageTrust('validate-bsn'), null, 'off by default');
    process.env.QURREN_TRUST = 'on';
    const tiny = await packageTrust('validate-bsn', { firstPublished: '2026-10-20' });
    assert.deepEqual(tiny, { weekly: 4, maintainers: 1, firstPublished: '2026-10-20' });
    const lines = describeTrust(tiny, { today: '2026-12-02' });
    assert.match(lines[0], /^Usage: 4 downloads last week, first published 2026-10-20, 1 maintainer\. \(source: 127\.0\.0\.1:\d+, 127\.0\.0\.1:\d+, checked 2026-12-02\)$/);
    assert.match(lines[1], /^Caution: under 1,000 downloads a week, first published 43 days ago, one maintainer\. If the job is a few lines of code, writing them yourself/);
    assert.doesNotMatch(JSON.stringify(lines), /someone|x@y\.z/, 'maintainer names and emails never appear');
    const big = describeTrust(await packageTrust('@scope/big', { firstPublished: '2019-01-01' }), { today: '2026-12-02' });
    assert.equal(big.length, 1);
    assert.match(big[0], /2\.5M downloads last week, first published 2019-01-01, 3 maintainers/);
    process.env.QURREN_TRUST = 'off';
    assert.equal(await packageTrust('validate-bsn'), null);
    process.env.QURREN_TRUST = 'on';
    process.env.QURREN_NPM_DOWNLOADS = 'http://127.0.0.1:9';
    process.env.QURREN_REGISTRY = 'http://127.0.0.1:9';
    assert.equal(await packageTrust('validate-bsn'), null, 'offline: nothing, no error');
  } finally {
    delete process.env.QURREN_TRUST;
    delete process.env.QURREN_REGISTRY;
    delete process.env.QURREN_NPM_DOWNLOADS;
    await srv.close();
  }
});

test('the Stop hook never calls the GitHub API (stays local and fast)', async () => {
  let calls = 0;
  const gh = await startMockServer(() => {
    calls++;
    return { json: { workflows: [] } };
  });
  Object.assign(process.env, { QURREN_GITHUB: gh.url, GITHUB_TOKEN: 'x', QURREN_REGISTRY: gh.url, QURREN_DEPSDEV: gh.url });
  try {
    const { stopHook } = await import('../src/install.js');
    const dir = repo({ workflows: { 'audit.yml': SCHED } });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'a', version: '1.0.0' }));
    const r = await stopHook(JSON.stringify({ cwd: dir, hook_event_name: 'Stop' }));
    assert.equal(r.code, 0);
    assert.equal(calls, 0);
  } finally {
    for (const k of ['QURREN_GITHUB', 'GITHUB_TOKEN', 'QURREN_REGISTRY', 'QURREN_DEPSDEV']) delete process.env[k];
    await gh.close();
  }
});
