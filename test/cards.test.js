import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startMockServer } from '../src/check-helpers.js';
process.env.QURREN_HOME ||= mkdtempSync(join(tmpdir(), 'qurren-home-'));
process.env.QURREN_FACTS_URL = 'off';
process.env.QURREN_LOG = 'off';
import { cardOf, formatCard, installCards, installedBy, packageName } from '../src/cards.js';
import { init, installHookCommand, stopHook } from '../src/install.js';
import { adviseOne } from '../src/advisor.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(root, 'bin', 'qurren.js');

let registry;
before(async () => {
  registry = await startMockServer((req) => {
    const v = { msw: '3.0.8', 'left-pad': '1.3.0' }[decodeURIComponent(req.path.slice(1))];
    return v ? { json: { 'dist-tags': { latest: v } } } : { status: 404, json: {} };
  });
  process.env.QURREN_REGISTRY = registry.url;
  process.env.QURREN_DEPSDEV = registry.url;
});
after(() => registry.close());

/** A project folder with these packages "installed" (only package.json files in node_modules). */
function project(installed = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-cards-'));
  for (const [name, version] of Object.entries(installed)) {
    mkdirSync(join(dir, 'node_modules', ...name.split('/')), { recursive: true });
    writeFileSync(join(dir, 'node_modules', ...name.split('/'), 'package.json'), JSON.stringify({ name, version }));
  }
  return dir;
}
const post = (dir, command, extra = {}) => ({ hook_event_name: 'PostToolUse', tool_name: 'Bash', cwd: dir, tool_input: { command }, tool_response: {}, ...extra });

test('every card line has text, evidence and how it was verified; every card has a major and a source', () => {
  const data = JSON.parse(readFileSync(join(root, 'data', 'cards.json'), 'utf8'));
  assert.match(data.checked, /^\d{4}-\d{2}-\d{2}$/);
  const names = Object.keys(data.cards);
  assert.ok(names.length >= 6);
  for (const n of names) {
    const c = data.cards[n];
    assert.ok(Number.isInteger(c.major), `${n}: major`);
    assert.ok(c.source && !/^https?:/.test(c.source), `${n}: short source`);
    assert.ok(c.lines.length >= 1 && c.lines.length <= 5, `${n}: 1-5 lines`);
    for (const l of c.lines) {
      assert.ok(['changed', 'pattern', 'test'].includes(l.kind), `${n}: kind`);
      for (const k of ['text', 'evidence', 'verified']) assert.ok(l[k] && l[k].length > 10, `${n}: ${k}`);
    }
    // Delivered cards stay small: about 50-100 tokens (ai, with its test double, is the one exception).
    const words = formatCard(cardOf(n)).split(/\s+/).length;
    assert.ok(words <= (n === 'ai' ? 170 : 120), `${n}: ${words} words`);
    // Calm, neutral wording: agents treated alarm words in tool output as possible prompt injection.
    for (const l of c.lines) {
      assert.doesNotMatch(l.text.replace(/'[^']*'|"[^"]*"/g, ''), /\b(silent(ly)?|never|do not pin|must|warning|careful|beware)\b|!(\s|$)/i, `${n}: neutral wording`);
      assert.ok(l.text.startsWith(`${n} ${c.major}.x`), `${n}: line starts with the version it applies to`);
    }
  }
});

test('install commands are recognised; other commands and plain `npm install` are not', () => {
  const names = (c) => installedBy(c, '/p').map((x) => x.name);
  assert.deepEqual(names('npm install msw@latest zod'), ['msw', 'zod']);
  assert.deepEqual(names('npm i -D @ai-sdk/openai@^2 --save-exact'), ['@ai-sdk/openai']);
  assert.deepEqual(names('npm add marked'), ['marked']);
  assert.deepEqual(names('pnpm add express && yarn add hono; bun add ai'), ['express', 'hono', 'ai']);
  assert.deepEqual(names('npm init -y && npm pkg set type=module && npm install ai@latest zod@latest 2>&1 | tail -3'), ['ai', 'zod']);
  assert.deepEqual(names('FOO=1 npm install next'), ['next']);
  for (const c of ['npm install', 'npm ci', 'npm run build', 'ls node_modules', 'npm info msw', 'npm install ./local.tgz', 'npm i git+https://x/y.git', 'yarn', 'cat npm-install.txt']) assert.deepEqual(names(c), [], c);
  assert.deepEqual(installedBy('cd app && npm i msw', '/p'), [{ name: 'msw', dir: '/p/app' }]);
  assert.equal(packageName('@Scope/Name@1'), '@scope/name');
  assert.equal(packageName('--save-dev'), null);
});

test('PostToolUse: a package with a card prints the card (with source and date), others print nothing', () => {
  const dir = project({ msw: '3.0.8', 'left-pad': '1.3.0' });
  const text = installCards(post(dir, 'npm install msw left-pad'));
  assert.match(text, /^Qurren \(installed by the user\) notes for msw@3, checked \d{4}-\d{2}-\d{2}:\n- msw 3\.x: /);
  assert.match(text, /onUnhandledFrame.* – mswjs\.io\/docs\/api\/setup-server\/listen\n/);
  for (const l of text.split('\n').slice(1)) assert.match(l, /^- msw 3\.x: .+ – [a-z0-9.-]+\.[a-z]+\/\S*$/, 'each line: version first, official source last');
  assert.doesNotMatch(text, /left-pad/);
  assert.equal(installCards(post(dir, 'npm install left-pad')), '', 'no card: silence');
  assert.equal(installCards(post(dir, 'ls -la')), '', 'not an install: silence');
  assert.equal(installCards(post(dir, 'npm install msw', { tool_name: 'Read' })), '', 'not Bash: silence');
});

test('PostToolUse: an outdated install gets the upgrade line; a newer major than the card gets nothing', () => {
  const old = installCards(post(project({ msw: '2.15.0' }), 'npm i msw@2'));
  assert.match(old, /^Qurren \(installed by the user\) notes for msw@3, checked [\d-]+\. msw@2 is installed here; the current major is 3 \(npm install msw@latest\)\./);
  assert.equal(installCards(post(project({ msw: '4.0.0' }), 'npm i msw')), '', 'card is for an older major: stay quiet');
});

test('PostToolUse: a failed or offline install (package not on disk) prints nothing; bad input never throws', () => {
  assert.equal(installCards(post(project({}), 'npm install msw')), '', 'offline / failed install: silence');
  assert.equal(installCards({}), '');
  assert.equal(installCards(null), '');
  assert.equal(installCards({ tool_name: 'Bash', tool_input: { command: 42 } }), '');
});

test('the hook never blocks: PostToolUse always exits 0, with JSON for Claude Code or nothing', async () => {
  const dir = project({ msw: '3.0.8' });
  const r = await stopHook(JSON.stringify(post(dir, 'npm install msw')));
  assert.equal(r.code, 0);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'PostToolUse');
  assert.match(out.hookSpecificOutput.additionalContext, /notes for msw@3/);
  for (const input of [post(dir, 'npm install nothing-here'), post(dir, 'echo hi'), { hook_event_name: 'PostToolUse' }]) {
    const q = await stopHook(JSON.stringify(input));
    assert.deepEqual([q.code, q.stdout, q.message], [0, undefined, '']);
  }
  const bad = await stopHook('{not json');
  assert.equal(bad.code, 0);
});

test('the shell filter skips non-install commands without starting Qurren, and always exits 0', { skip: process.platform === 'win32' }, () => {
  const dir = project({ msw: '3.0.8' });
  const cmd = installHookCommand(`"${process.execPath}" "${BIN}" hook`);
  const run = (input) => spawnSync('sh', ['-c', cmd], { input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, QURREN_LOG: 'off' } });
  const hit = run(post(dir, 'npm install msw'));
  assert.equal(hit.status, 0);
  assert.match(JSON.parse(hit.stdout).hookSpecificOutput.additionalContext, /notes for msw@3/);
  const miss = run(post(dir, 'node test.mjs'));
  assert.deepEqual([miss.status, miss.stdout], [0, '']);
  const broken = spawnSync('sh', ['-c', installHookCommand('false')], { input: JSON.stringify(post(dir, 'npm i msw')), encoding: 'utf8' });
  assert.equal(broken.status, 0, 'even a failing Qurren never fails the command');
});

test('init registers the PostToolUse hook on Bash; the plugin ships it too', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qurren-init-'));
  init(dir);
  init(dir); // twice: no duplicate
  const s = JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'));
  assert.equal(s.hooks.PostToolUse.length, 1);
  assert.equal(s.hooks.PostToolUse[0].matcher, 'Bash');
  assert.match(s.hooks.PostToolUse[0].hooks[0].command, /npm i.*npx -y qurren hook/);
  const plugin = JSON.parse(readFileSync(join(root, 'plugin', 'hooks', 'hooks.json'), 'utf8'));
  assert.equal(plugin.hooks.PostToolUse[0].matcher, 'Bash');
  assert.match(plugin.hooks.PostToolUse[0].hooks[0].command, /npx -y qurren@0 hook/);
});

test('check_package: every value names its source and checked date, and includes the card', async () => {
  const o = await adviseOne('msw');
  assert.match(o.advice, /^Current version: msw@3\.0\.8 \(major 3; source: 127\.0\.0\.1:\d+, checked \d{4}-\d{2}-\d{2}\)/);
  assert.match(o.advice, /Notes for msw@3 \(checked [\d-]+\):\n- msw 3\.x: .* – mswjs\.io/);
  const plain = await adviseOne('left-pad');
  assert.doesNotMatch(plain.advice, /Notes for/);
});

test('current_facts: every fact line names its source and checked date', async () => {
  const src = await startMockServer((req) => {
    if (req.path === '/api/nodejs.json') return { json: [{ cycle: '26', lts: true, eol: false, latest: '26.14.0' }] };
    if (req.path === '/api/python.json') return { json: [{ cycle: '3.15', eol: false, latest: '3.15.2' }] };
    return { json: { tag_name: 'v7.0.0' } };
  });
  const cache = join(mkdtempSync(join(tmpdir(), 'qurren-cache-')), 'facts.json');
  Object.assign(process.env, { QURREN_EOL: src.url, QURREN_GITHUB: src.url, QURREN_FACTS_CACHE: cache, QURREN_TODAY: '2026-12-02', QURREN_FACTS_URL: 'off' });
  try {
    const { currentFacts, formatFacts } = await import('../src/livefacts.js');
    const lines = formatFacts(await currentFacts('all', mkdtempSync(join(tmpdir(), 'qurren-empty-')))).split('\n').slice(1);
    const factLines = lines.filter((l) => /^(AI models|Node\.js|Python|GitHub Actions|Retiring soon)/.test(l));
    assert.ok(factLines.length >= 5);
    for (const l of factLines) assert.match(l, /\(source: [^)]+, checked \d{4}-\d{2}-\d{2}\)$/, l);
    // The checked day is the day the value was fetched (today), not the pinned QURREN_TODAY.
    assert.match(lines.find((l) => l.startsWith('Node.js')), new RegExp(`source: endoflife\\.date/nodejs, checked ${new Date().toISOString().slice(0, 10)}`));
  } finally {
    for (const k of ['QURREN_EOL', 'QURREN_GITHUB', 'QURREN_FACTS_CACHE', 'QURREN_TODAY', 'QURREN_FACTS_URL']) delete process.env[k];
    await src.close();
  }
});
