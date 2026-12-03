import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { startMockServer } from '../src/check-helpers.js';
process.env.QURREN_HOME ||= mkdtempSync(join(tmpdir(), 'qurren-home-'));
import { declaredMajor, checkProject, adviseOne } from '../src/advisor.js';
import { init, initAgents, stopHook } from '../src/install.js';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';

process.env.QURREN_FACTS_URL = 'off'; // tests use only bundled data and fake servers
// A fake npm registry so tests never touch the network.
const LATEST = { commander: '15.1.0', zod: '4.6.7', vitest: '5.1.2', '@scope/lib': '2.0.0', tiny: '0.4.1' };
let registry;
before(async () => {
  registry = await startMockServer((req) => {
    const name = decodeURIComponent(req.path.slice(1));
    return LATEST[name] ? { json: { name, 'dist-tags': { latest: LATEST[name] } } } : { status: 404, json: {} };
  });
  process.env.QURREN_REGISTRY = registry.url;
  process.env.QURREN_DEPSDEV = registry.url; // deps.dev lookups get a 404: no network in tests
});
after(() => registry.close());

const project = (pkg) => {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-adv-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  return dir;
};

test('declaredMajor reads common ranges and skips ones it cannot compare', () => {
  assert.equal(declaredMajor('^12.1.0'), 12);
  assert.equal(declaredMajor('~4.2'), 4);
  assert.equal(declaredMajor('>=3 <5'), 3);
  assert.equal(declaredMajor('2.x'), 2);
  assert.equal(declaredMajor('^1.0.0 || ^2.0.0'), 2);
  for (const r of ['latest', '*', 'file:../x', 'workspace:*', 'github:a/b', 'git+https://x/y.git', '']) assert.equal(declaredMajor(r), null, r);
});

test('checkProject flags outdated majors and leaves current or uncomparable ones alone', async () => {
  const dir = project({ dependencies: { commander: '^12.1.0', zod: '^4.0.0', local: 'file:../local', tiny: '^0.3.0' }, devDependencies: { vitest: '^2.1.9', ghost: '^1.0.0' } });
  const rep = await checkProject(dir);
  assert.deepEqual(rep.outdated.map((o) => [o.name, o.behind]), [['commander', 3], ['vitest', 3]]);
  assert.ok(rep.skipped.some((s) => s.name === 'local'));
  assert.ok(rep.skipped.some((s) => s.name === 'ghost' && s.reason === 'not on npm'));
});

test('adviseOne gives the install command and warns about invented names', async () => {
  const ok = await adviseOne('commander');
  assert.equal(ok.latest, '15.1.0');
  assert.match(ok.advice, /npm install commander@latest/);
  const missing = await adviseOne('definitely-not-a-package');
  assert.equal(missing.exists, false);
  assert.match(missing.advice, /not on npm/);
});

const hook = (dir, extra = {}) => stopHook(JSON.stringify({ cwd: dir, hook_event_name: 'Stop', stop_hook_active: false, ...extra }));
const startSession = (dir) => stopHook(JSON.stringify({ cwd: dir, hook_event_name: 'SessionStart' }));

test('Stop hook: an old dependency that was already there and not touched never blocks', async () => {
  const dir = project({ dependencies: { commander: '^12.0.0', zod: '^4.0.0' } });
  assert.equal((await startSession(dir)).code, 0);
  const r = await hook(dir);
  assert.equal(r.code, 0);
  assert.match(JSON.parse(r.stdout).systemMessage, /already has 1 outdated .*commander \^12\.0\.0.*don't block/);
  const again = await hook(dir); // mentioned once per project, then quiet
  assert.equal(again.code, 0);
  assert.equal(again.stdout, undefined);
});

test('Stop hook: a newly added old major blocks, and only that one is listed', async () => {
  const dir = project({ dependencies: { commander: '^12.0.0' } });
  await startSession(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { commander: '^12.0.0' }, devDependencies: { vitest: '^2.1.9' } }));
  const r = await hook(dir);
  assert.equal(r.code, 2);
  assert.match(r.message, /vitest "\^2\.1\.9" → current is 5\.1\.2/);
  assert.doesNotMatch(r.message, /commander/);
  assert.match(r.message, /1 older outdated item is already in this project/);
  assert.equal((await hook(dir, { stop_hook_active: true })).code, 0); // never loops
  assert.equal((await hook(dir)).code, 0); // blocked once for it; the next turn doesn't block again
});

test('Stop hook: a version bumped to another old major blocks; bumping to current does not', async () => {
  const dir = project({ dependencies: { commander: '^11.0.0', zod: '^3.0.0' } });
  await startSession(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { commander: '^12.0.0', zod: '^4.0.0' } }));
  const r = await hook(dir);
  assert.equal(r.code, 2);
  assert.match(r.message, /commander "\^12\.0\.0"/);
  assert.doesNotMatch(r.message, /zod/);
});

test('Stop hook: without a session snapshot, the previous stop is the baseline', async () => {
  const dir = project({ dependencies: { commander: '^12.0.0' } });
  assert.equal((await hook(dir)).code, 0); // first time here: what's there is treated as already there
  writeFileSync(join(dir, 'ai.mjs'), 'export const m = "claude-3-5-sonnet-20241022";\n');
  const r = await hook(dir);
  assert.equal(r.code, 2);
  assert.match(r.message, /claude-3-5-sonnet-20241022/);
  assert.doesNotMatch(r.message, /commander/);
});

test('Stop hook lets the agent stop when everything is current, or after it already blocked once', async () => {
  const current = project({ dependencies: { commander: '^15.0.0' } });
  assert.equal((await stopHook(JSON.stringify({ cwd: current }))).code, 0);
  const old = project({ dependencies: { commander: '^12.0.0' } });
  assert.equal((await stopHook(JSON.stringify({ cwd: old, stop_hook_active: true }))).code, 0);
});

test('init adds the MCP server, the Stop hook and the CLAUDE.md line, and is idempotent', () => {
  const dir = project({});
  writeFileSync(join(dir, 'CLAUDE.md'), '# Project\n');
  init(dir);
  init(dir);
  const mcp = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8'));
  assert.deepEqual(mcp.mcpServers.qurren, { command: 'npx', args: ['-y', 'qurren', 'mcp'] });
  const settings = JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'));
  assert.equal(settings.hooks.Stop.length, 1);
  assert.equal(settings.hooks.Stop[0].hooks[0].command, 'npx -y qurren hook');
  const md = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
  assert.equal(md.match(/Never write these from memory/g).length, 1);
  assert.ok(md.startsWith('# Project'));
});

test('init --codex creates AGENTS.md with one line and touches nothing else', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-codex-'));
  assert.deepEqual(initAgents(dir), ['AGENTS.md: one line on checking versions (new file)']);
  assert.deepEqual(readdirSync(dir), ['AGENTS.md']);
  assert.match(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), /^Before adding or upgrading a dependency.*Never write these from memory\.\n$/s);
  assert.deepEqual(initAgents(dir), []); // idempotent
  for (const f of ['.mcp.json', '.claude', 'CLAUDE.md']) assert.equal(existsSync(join(dir, f)), false, f);
});

test('init --codex appends to an existing AGENTS.md and keeps what was there', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-codex-'));
  writeFileSync(join(dir, 'AGENTS.md'), '# Rules\nUse tabs.');
  initAgents(dir);
  initAgents(dir);
  const md = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
  assert.ok(md.startsWith('# Rules\nUse tabs.\n\nBefore adding'));
  assert.equal(md.match(/Never write these from memory/g).length, 1);
});

test('MCP server: initialize, list tools, call check_package', async () => {
  const bin = new URL('../bin/qurren.js', import.meta.url).pathname;
  const child = spawn(process.execPath, [bin, 'mcp'], { env: { ...process.env, QURREN_REGISTRY: registry.url } });
  const replies = new Map();
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (line.trim()) { const m = JSON.parse(line); replies.set(m.id, m); }
    }
  });
  const ask = (id, method, params) => {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      const tick = () => (replies.has(id) ? resolve(replies.get(id)) : Date.now() - t0 > 5000 ? reject(new Error(`no reply to ${method}`)) : setTimeout(tick, 20));
      tick();
    });
  };
  try {
    const initR = await ask(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    assert.equal(initR.result.serverInfo.name, 'qurren');
    assert.match(initR.result.instructions, /check_package/);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const list = await ask(2, 'tools/list', {});
    assert.deepEqual(list.result.tools.map((t) => t.name), ['current_facts', 'check_package', 'check_project', 'check_request']);
    const call = await ask(3, 'tools/call', { name: 'check_package', arguments: { name: 'zod' } });
    assert.equal(call.result.isError, false);
    assert.match(call.result.content[0].text, /zod@4\.6\.7/);
  } finally {
    child.kill();
  }
});

test('Python: requirement specs are read correctly', async () => {
  const { declaredMajorPy } = await import('../src/advisor.js');
  assert.equal(declaredMajorPy('==1.10.13'), 1);
  assert.equal(declaredMajorPy('~=2.3'), 2);
  assert.equal(declaredMajorPy('>=1.10,<2'), 1);
  assert.equal(declaredMajorPy('>=1.10,<2.5'), 2);
  assert.equal(declaredMajorPy('^1.4'), 1);
  assert.equal(declaredMajorPy('>=2.31'), null, 'no upper limit cannot be outdated');
  assert.equal(declaredMajorPy(''), null);
});

test('Python: requirements.txt and pyproject.toml are checked against PyPI', async () => {
  const pypi = await startMockServer((req) => {
    const name = req.path.split('/')[2];
    const v = { pydantic: '2.14.4', requests: '2.32.5', openai: '3.60.0' }[name];
    return v ? { json: { info: { version: v } } } : { status: 404, json: {} };
  });
  process.env.QURREN_PYPI = pypi.url;
  try {
    const dir = mkdtempSync(join(tmpdir(), 'qurren-py-'));
    writeFileSync(join(dir, 'requirements.txt'), 'pydantic==1.10.13\nrequests>=2.31\n# comment\n');
    writeFileSync(join(dir, 'pyproject.toml'), '[project]\nname = "x"\ndependencies = [\n  "openai>=0.27,<1",\n]\n');
    const rep = await checkProject(dir);
    assert.deepEqual(rep.outdated.map((o) => [o.name, o.system, o.behind]).sort(), [['openai', 'pypi', 3], ['pydantic', 'pypi', 1]]);
    assert.ok(rep.skipped.some((s) => s.name === 'requests' && s.reason === 'no upper version limit'));
    assert.deepEqual(rep.outdated.find((o) => o.name === 'openai').notes, [], 'npm notes never leak onto Python packages');
  } finally {
    delete process.env.QURREN_PYPI;
    await pypi.close();
  }
});

test('facts: risk levels follow how new the current major is', async () => {
  const { riskOf } = await import('../src/facts.js');
  assert.equal(riskOf({ ageMonths: 6, majorsIn2y: 1, major: 15 }), 'high');
  assert.equal(riskOf({ ageMonths: 30, majorsIn2y: 3, major: 9 }), 'high');
  assert.equal(riskOf({ ageMonths: 18, majorsIn2y: 1, major: 4 }), 'medium');
  assert.equal(riskOf({ ageMonths: 40, majorsIn2y: 1, major: 2 }), 'low');
  assert.equal(riskOf({ ageMonths: 3, majorsIn2y: 1, major: 0 }), 'low');
  assert.equal(riskOf({ ageMonths: 3, majorsIn2y: 2, major: 2026 }), 'low', 'calendar versions');
  assert.equal(riskOf({ ageMonths: 3, majorsIn2y: 1, major: 2, deprecated: true }), 'deprecated');
});

test('live facts: runtimes, actions and models come back formatted, and stale values in a project are caught', async () => {
  const today = new Date();
  const later = `${today.getFullYear() + 2}-01-01`;
  const src = await startMockServer((req) => {
    if (req.path === '/api/nodejs.json') return { json: [{ cycle: '26', lts: '2026-10-28', latest: '26.13.1', eol: later }, { cycle: '24', lts: '2025-10-28', latest: '24.22.3', eol: later }] };
    if (req.path === '/api/python.json') return { json: [{ cycle: '3.15', latest: '3.15.2', eol: later }, { cycle: '3.8', latest: '3.8.20', eol: '2024-10-07' }] };
    const m = req.path.match(/^\/repos\/(.+)\/releases\/latest$/);
    if (m) return { json: { tag_name: m[1] === 'actions/checkout' ? 'v7.0.1' : 'v7.1.0' } };
    return { status: 404, json: {} };
  });
  const cache = join(mkdtempSync(join(tmpdir(), 'qurren-cache-')), 'facts.json');
  Object.assign(process.env, { QURREN_EOL: src.url, QURREN_GITHUB: src.url, QURREN_FACTS_CACHE: cache });
  try {
    const { currentFacts, formatFacts, scanProjectFacts } = await import('../src/livefacts.js');
    const text = formatFacts(await currentFacts());
    assert.match(text, /Node\.js: current LTS is 26/);
    assert.match(text, /actions\/checkout@v7/);
    assert.match(text, /claude-opus-5-5/);

    const dir = mkdtempSync(join(tmpdir(), 'qurren-proj-'));
    const { mkdirSync } = await import('node:fs');
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
    writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'steps:\n  - uses: actions/checkout@v4\n  - uses: actions/cache@3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c\n  - uses: actions/setup-python@main\n  - uses: actions/setup-node@v7\n    with:\n      node-version: 20\n');
    writeFileSync(join(dir, 'Dockerfile'), 'FROM python:3.8-slim\n');
    writeFileSync(join(dir, 'ai.mjs'), 'const a = "claude-opus-4-8"; const b = "claude-sonnet-5-5";\n');
    const found = (await scanProjectFacts(dir)).map((p) => p.found).sort();
    assert.deepEqual(found, ['actions/checkout@v4', 'claude-opus-4-8', 'node-version 20', 'python:3.8-slim']);
  } finally {
    for (const k of ['QURREN_EOL', 'QURREN_GITHUB', 'QURREN_FACTS_CACHE']) delete process.env[k];
    await src.close();
  }
});

test('MCP server lists the current_facts tool', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/mcp.js', import.meta.url), 'utf8');
  assert.match(src, /name: 'current_facts'/);
});

test('retirement guard: retired and soon-retired models are errors, with file and line', async () => {
  process.env.QURREN_TODAY = '2026-11-26';
  try {
    const { modelStatus, scanProjectFacts } = await import('../src/livefacts.js');
    assert.equal(modelStatus('claude-sonnet-4-5').state, 'retiring');
    assert.equal(modelStatus('claude-sonnet-4-5').days, 4);
    assert.equal(modelStatus('claude-sonnet-4-5').level, 'error');
    assert.equal(modelStatus('claude-3-5-sonnet-20241022').state, 'retired');
    assert.equal(modelStatus('gpt-5.1').level, 'warning', 'retiring in more than 60 days is a warning');
    assert.equal(modelStatus('claude-opus-5-5'), null);

    const dir = mkdtempSync(join(tmpdir(), 'qurren-ret-'));
    writeFileSync(join(dir, 'chat.ts'), 'const a = 1;\nconst m = "claude-sonnet-4-5";\n');
    writeFileSync(join(dir, '.env.example'), 'OPENAI_MODEL=gpt-5\nOTHER=claude-opus-5-5\n');
    writeFileSync(join(dir, 'notes.py'), 'model = "o1-mini"  # old reasoning model\n');
    const found = (await scanProjectFacts(dir)).map((p) => `${p.file}:${p.line}:${p.found}:${p.level}`).sort();
    assert.deepEqual(found, ['.env.example:1:gpt-5:error', 'chat.ts:2:claude-sonnet-4-5:error', 'notes.py:1:o1-mini:error']);
  } finally {
    delete process.env.QURREN_TODAY;
  }
});

test('check --format=github prints annotations and fails only on errors (unless --strict)', async () => {
  const bin = new URL('../bin/qurren.js', import.meta.url).pathname;
  const { spawnSync } = await import('node:child_process');
  const env = { ...process.env, QURREN_TODAY: '2026-11-26', QURREN_REGISTRY: registry.url, QURREN_DEPSDEV: registry.url };
  const bad = mkdtempSync(join(tmpdir(), 'qurren-gh-'));
  writeFileSync(join(bad, 'ai.mjs'), 'export const model = "claude-3-5-sonnet-20241022";\n');
  const r = spawnSync(process.execPath, [bin, 'check', '--format=github', `--path=${bad}`], { encoding: 'utf8', env });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /::error file=ai\.mjs,line=1,title=Qurren::claude-3-5-sonnet-20241022 was retired/);
  const warn = mkdtempSync(join(tmpdir(), 'qurren-gh-'));
  writeFileSync(join(warn, 'ai.mjs'), 'export const model = "claude-sonnet-4-6";\n');
  assert.equal(spawnSync(process.execPath, [bin, 'check', `--path=${warn}`], { encoding: 'utf8', env }).status, 0, 'a merely older model only warns');
  assert.equal(spawnSync(process.execPath, [bin, 'check', '--strict', `--path=${warn}`], { encoding: 'utf8', env }).status, 1, '--strict fails on warnings');
});

test('team rules (.qurren.json): approved models, blocked models and packages, minimum versions', async () => {
  const { scanProjectFacts, currentFacts, formatFacts } = await import('../src/livefacts.js');
  const { packageProblems, loadRules } = await import('../src/rules.js');
  const dir = mkdtempSync(join(tmpdir(), 'qurren-rules-'));
  writeFileSync(join(dir, '.qurren.json'), JSON.stringify({ models: { allowed: ['claude-sonnet-5-5', 'gpt-6.2-*'], blocked: ['gpt-4o*'] }, packages: { blocked: { moment: 'use date-fns' }, minMajor: { react: 19 } }, notes: ['Use @acme/ui'] }));
  writeFileSync(join(dir, 'ai.mjs'), 'a = "gpt-4o-mini"; b = "gpt-6.2-sol"; c = "claude-opus-5-5"; d = "claude-sonnet-5-5";\n');
  const found = (await scanProjectFacts(dir)).filter((p) => p.kind === 'team-rule').map((p) => p.found).sort();
  assert.deepEqual(found, ['claude-opus-5-5', 'gpt-4o-mini'], 'the rules file itself is not scanned; approved models pass');
  const rules = await loadRules(dir);
  const pk = packageProblems(rules, { moment: '^2.30.0', react: '^18.3.0', zod: '^4.0.0' }, declaredMajor).map((p) => p.found).sort();
  assert.deepEqual(pk, ['moment', 'react@^18.3.0']);
  const text = formatFacts(await currentFacts('models', dir));
  assert.match(text, /Only use these AI models: claude-sonnet-5-5, gpt-6\.2-\*/);
  assert.match(text, /Use @acme\/ui/);
});

test('check --format=github: paths are from the repo root with the right line, for --path=. and a subfolder', async () => {
  const bin = new URL('../bin/qurren.js', import.meta.url).pathname;
  const { spawnSync } = await import('node:child_process');
  const { mkdirSync } = await import('node:fs');
  const env = { ...process.env, QURREN_TODAY: '2026-11-26', QURREN_REGISTRY: registry.url, QURREN_DEPSDEV: registry.url };
  const repo = mkdtempSync(join(tmpdir(), 'qurren-repo-'));
  mkdirSync(join(repo, 'app'));
  writeFileSync(join(repo, 'app', 'ai.mjs'), '// models\nexport const model = "claude-3-5-sonnet-20241022";\n');
  writeFileSync(join(repo, 'app', 'Dockerfile'), '# build\nFROM node:16-alpine\n');
  const root = spawnSync(process.execPath, [bin, 'check', '--format=github', '--path=.'], { cwd: join(repo, 'app'), encoding: 'utf8', env });
  assert.match(root.stdout, /::error file=ai\.mjs,line=2,/);
  assert.match(root.stdout, /::error file=Dockerfile,line=2,/);
  const sub = spawnSync(process.execPath, [bin, 'check', '--format=github', '--path=app'], { cwd: repo, encoding: 'utf8', env });
  assert.match(sub.stdout, /::error file=app\/ai\.mjs,line=2,/);
  assert.match(sub.stdout, /::error file=app\/Dockerfile,line=2,/);
});

test('.qurren.json ignore: listed folders and files are not reported', async () => {
  const { mkdirSync } = await import('node:fs');
  const dir = mkdtempSync(join(tmpdir(), 'qurren-ignore-'));
  mkdirSync(join(dir, 'fixtures'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'fixtures', 'old.mjs'), 'export const m = "claude-3-5-sonnet-20241022";\n');
  writeFileSync(join(dir, 'src', 'ai.mjs'), 'export const m = "claude-3-5-sonnet-20241022";\n');
  writeFileSync(join(dir, 'CHANGELOG.md'), 'Moved off claude-3-5-sonnet-20241022.\n');
  writeFileSync(join(dir, '.qurren.json'), JSON.stringify({ ignore: ['fixtures/', '*.md'] }));
  const files = [...new Set((await checkProject(dir)).facts.map((f) => f.file))];
  assert.deepEqual(files, ['src/ai.mjs']);
});

test('o-series model names only count on a line about a model (no false alarms on test IDs like "o1")', async () => {
  const { scanProjectFacts } = await import('../src/livefacts.js');
  const dir = mkdtempSync(join(tmpdir(), 'qurren-o1-'));
  writeFileSync(join(dir, 'real.py'), 'client.chat.completions.create(model="o1", messages=[])\n');
  writeFileSync(join(dir, 'real.ts'), 'const cfg = { "model": "o3-mini" };\n');
  writeFileSync(join(dir, 'ids.test.ts'), 'expect(order.id).toBe("o1");\nconst ids = ["o1", "o2"];\n');
  writeFileSync(join(dir, 'grid.rs'), 'let cell = "o1";\n');
  const facts = await scanProjectFacts(dir);
  const files = [...new Set(facts.filter((f) => f.found === 'o1' || f.found === 'o3-mini').map((f) => f.file))].sort();
  assert.ok(files.includes('real.py'), 'model="o1" is flagged');
  assert.ok(!files.includes('ids.test.ts') && !files.includes('grid.rs'), 'plain "o1" strings are not');
});

test('init replaces what OneShot set up before the rename: .mcp.json entry, hooks and the CLAUDE.md line', () => {
  const dir = project({});
  const OLD = 'Before adding or upgrading a dependency, run `npx oneshot-agent check <package>` (or the oneshot check_package tool) and install the version it reports. Never write these from memory.';
  writeFileSync(join(dir, 'CLAUDE.md'), `# Project\n\n${OLD}\n\nMore notes.\n`);
  writeFileSync(join(dir, '.mcp.json'), JSON.stringify({ mcpServers: { oneshot: { command: 'npx', args: ['-y', 'oneshot-agent', 'mcp'] }, other: { command: 'x' } } }));
  mkdirSync(join(dir, '.claude'), { recursive: true });
  writeFileSync(join(dir, '.claude', 'settings.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'npx -y oneshot-agent hook' }] }, { hooks: [{ type: 'command', command: 'echo mine' }] }] } }));
  const done = init(dir);
  const mcp = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8'));
  assert.deepEqual(Object.keys(mcp.mcpServers).sort(), ['other', 'qurren']);
  const stop = JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8')).hooks.Stop;
  assert.deepEqual(stop.map((h) => h.hooks[0].command), ['echo mine', 'npx -y qurren hook']);
  const md = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
  assert.doesNotMatch(md, /oneshot/);
  assert.match(md, /^# Project\n\nBefore adding or upgrading a dependency, run `npx qurren check <package>`/);
  assert.match(md, /\n\nMore notes\.\n$/);
  assert.ok(done.some((d) => /replaced the old/.test(d)));
});
