// Qurren Team: `setup --key` and `setup --remove` on a fake machine (temp home, fake `claude` CLI).
// No network: fetch is replaced. Keys are fake.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isKeyFormat, teamSetup } from '../src/team.js';

const skip = process.platform === 'win32' ? 'fake CLIs and file modes are POSIX' : false;
const KEY = 'qk_live_' + 'a'.repeat(32);
const URL_ = 'https://api.qurren.com/mcp';
const FREE = { command: 'npx', args: ['-y', 'qurren@0', 'mcp'] };
const FREE_TOML = '[mcp_servers.qurren]\ncommand = "npx"\nargs = ["-y", "qurren@0", "mcp"]\n';

const realFetch = globalThis.fetch;
let fetched = [];
const answer = (fn) => {
  fetched = [];
  globalThis.fetch = async (url, opts) => {
    fetched.push({ url: String(url), auth: opts?.headers?.authorization });
    return fn();
  };
};
afterEach(() => {
  globalThis.fetch = realFetch;
});
const ok = () => new Response('{"callsThisMonth":0}', { status: 200 });

/** A machine where the free setup already ran: Claude Code plugin, Cursor and Codex entries. */
function machine() {
  const root = mkdtempSync(join(tmpdir(), 'qurren-team-'));
  const home = join(root, 'home');
  const bin = join(root, 'bin');
  mkdirSync(join(home, '.cursor'), { recursive: true });
  mkdirSync(join(home, '.codex'), { recursive: true });
  mkdirSync(bin);
  const log = join(root, 'calls.log');
  // A fake `claude` that keeps the plugin state and writes user-scope servers to ~/.claude.json like the real one.
  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const fs = require('fs'); const a = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, a.join(' ') + '\\n');
const st = ${JSON.stringify(join(root, 'plugin.json'))}; const cj = ${JSON.stringify(join(home, '.claude.json'))};
const plugin = fs.existsSync(st) ? JSON.parse(fs.readFileSync(st)) : { installed: true, enabled: true };
const conf = fs.existsSync(cj) ? JSON.parse(fs.readFileSync(cj)) : { numStartups: 3 };
const save = () => fs.writeFileSync(st, JSON.stringify(plugin));
const k = a.slice(0, 2).join(' ');
if (k === 'plugin list') console.log(JSON.stringify(plugin.installed ? [{ id: 'qurren@qurren', enabled: plugin.enabled }] : []));
else if (k === 'plugin marketplace') console.log('[{"name":"qurren"}]');
else if (k === 'plugin disable') { plugin.enabled = false; save(); }
else if (k === 'plugin enable') { plugin.enabled = true; save(); }
else if (k === 'plugin install') { plugin.installed = plugin.enabled = true; save(); }
else if (k === 'mcp add') {
  const h = a[a.indexOf('--header') + 1]; const i = h.indexOf(':');
  conf.mcpServers = { ...conf.mcpServers, qurren: { type: 'http', url: a[a.indexOf('qurren') + 1], headers: { [h.slice(0, i)]: h.slice(i + 1).trim() } } };
  fs.writeFileSync(cj, JSON.stringify(conf), { mode: 0o644 });
} else if (k === 'mcp remove') { delete conf.mcpServers.qurren; fs.writeFileSync(cj, JSON.stringify(conf)); }
`);
  chmodSync(join(bin, 'claude'), 0o755);
  writeFileSync(join(home, '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: { other: { command: 'x' }, qurren: FREE } }));
  writeFileSync(join(home, '.codex', 'config.toml'), `model = "gpt-6.2-sol"\n\n${FREE_TOML}\n[mcp_servers.other]\ncommand = "y"\n`);
  process.env.QURREN_HOME = join(home, '.qurren');
  const run = async (args, extra = {}) => {
    const out = [];
    const code = await teamSetup(args, { home, env: { PATH: `${bin}:/usr/bin:/bin`, HOME: home }, platform: 'darwin', apps: [], tty: true, ask: async () => '', log: (s) => out.push(s), ...extra });
    return { code, text: out.join('\n') };
  };
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter((c) => c && !/ list/.test(c)) : []);
  const read = (p) => readFileSync(join(home, p), 'utf8');
  const config = () => (existsSync(join(home, '.qurren', 'config.json')) ? JSON.parse(read('.qurren/config.json')) : {});
  const backups = () => [...readdirSync(join(home, '.cursor')), ...readdirSync(join(home, '.codex'))].filter((f) => f.includes('qurren-backup')).length;
  const mode = (p) => statSync(join(home, p)).mode & 0o777;
  return { home, run, calls, read, config, backups, mode, plugin: () => (existsSync(join(root, 'plugin.json')) ? JSON.parse(readFileSync(join(root, 'plugin.json'), 'utf8')) : { installed: true, enabled: true }) };
}

test('key format: qk_live_/qk_test_ + 32 base64url characters (and old osk_test_ keys)', () => {
  assert.ok(isKeyFormat(KEY));
  assert.ok(isKeyFormat('qk_test_' + 'Ab9-_'.repeat(6) + 'xy'));
  assert.ok(isKeyFormat('osk_test_' + 'c'.repeat(32)));
  for (const bad of ['', 'qk_live_short', 'qk_prod_' + 'a'.repeat(32), 'sk-ant-' + 'a'.repeat(32), KEY + 'a', ` ${KEY}`, undefined]) assert.equal(isKeyFormat(bad), false, String(bad));
});

test('a refused key (401 or 403) gets one clean line and nothing is written', { skip }, async () => {
  for (const status of [401, 403]) {
    const m = machine();
    const cursor = m.read('.cursor/mcp.json');
    answer(() => new Response('{"error":{"code":"invalid_key"}}', { status }));
    const r = await m.run(['--key', KEY, '--yes']);
    assert.equal(r.code, 1);
    assert.equal(r.text, 'That key was refused (revoked, expired or mistyped). Create one at https://api.qurren.com/dashboard/keys, then run: npx qurren setup --key <new key>');
    assert.deepEqual(fetched, [{ url: 'https://api.qurren.com/v1/usage', auth: `Bearer ${KEY}` }]);
    assert.equal(m.config().apiKey, undefined);
    assert.equal(m.read('.cursor/mcp.json'), cursor);
    assert.deepEqual(m.calls(), []);
  }
});

test('a malformed key is never sent; an unreachable API changes nothing', { skip }, async () => {
  const m = machine();
  answer(ok);
  const bad = await m.run(['--key', 'qk_live_oops', '--yes']);
  assert.equal(bad.code, 1);
  assert.match(bad.text, /^That isn't a Qurren API key/);
  assert.equal(fetched.length, 0);
  answer(() => { throw new TypeError('fetch failed'); });
  const down = await m.run(['--key', KEY, '--yes']);
  assert.equal(down.code, 1);
  assert.equal(down.text, "Couldn't reach https://api.qurren.com to check the key (no connection). Nothing was changed; run the same command again when you're online.");
  answer(() => new Response('', { status: 503 }));
  assert.match((await m.run(['--key', KEY, '--yes'])).text, /\(it answered 503\)\. Nothing was changed/);
  assert.equal(m.config().apiKey, undefined);
  assert.deepEqual(m.calls(), []);
  assert.equal(m.backups(), 0);
});

test('setup --key: stores the key (0600, folder 0700) and wires the hosted server into Claude Code, Cursor and Codex', { skip }, async () => {
  const m = machine();
  answer(ok);
  const r = await m.run(['--key', KEY]);
  assert.equal(r.code, 0);
  assert.ok(!r.text.includes(KEY), 'the full key is never printed');
  assert.match(r.text, /Claude Code: will run `claude mcp add --transport http --scope user qurren https:\/\/api\.qurren\.com\/mcp --header "Authorization: Bearer qk_live_aaaaa…"`/);
  assert.match(r.text, /\n✓ Claude Code, Cursor and Codex now use Qurren Team \(qk_live_aaaaa…\)\. Usage shows at api\.qurren\.com\/dashboard\. Restart your agents\./);

  assert.equal(m.config().apiKey, KEY);
  assert.equal(m.mode('.qurren/config.json'), 0o600);
  assert.equal(m.mode('.qurren'), 0o700);
  // Claude Code: user scope in ~/.claude.json; the plugin stays on for its check before "done"
  assert.deepEqual(m.calls(), [`mcp add --transport http --scope user qurren ${URL_} --header Authorization: Bearer ${KEY}`]);
  assert.deepEqual(JSON.parse(m.read('.claude.json')).mcpServers.qurren, { type: 'http', url: URL_, headers: { Authorization: `Bearer ${KEY}` } });
  assert.equal(m.plugin().enabled, true);
  assert.equal(m.mode('.claude.json'), 0o600);
  // Cursor
  assert.deepEqual(JSON.parse(m.read('.cursor/mcp.json')), { mcpServers: { other: { command: 'x' }, qurren: { url: URL_, headers: { Authorization: `Bearer ${KEY}` } } } });
  assert.equal(m.mode('.cursor/mcp.json'), 0o600);
  // Codex
  assert.equal(m.read('.codex/config.toml'), `model = "gpt-6.2-sol"\n\n[mcp_servers.other]\ncommand = "y"\n\n[mcp_servers.qurren]\nurl = "${URL_}"\nhttp_headers = { "Authorization" = "Bearer ${KEY}" }\n`);
  assert.equal(m.mode('.codex/config.toml'), 0o600);
  assert.equal(m.backups(), 2);
});

test('setup --key twice changes nothing the second time', { skip }, async () => {
  const m = machine();
  answer(ok);
  await m.run(['--key', KEY, '--yes']);
  const files = ['.claude.json', '.cursor/mcp.json', '.codex/config.toml', '.qurren/config.json'].map(m.read);
  const calls = m.calls().length;
  const again = await m.run(['--key', KEY], { ask: async () => { throw new Error('should not ask'); } });
  assert.equal(again.code, 0);
  assert.equal(again.text, '✓ Claude Code, Cursor and Codex now use Qurren Team (qk_live_aaaaa…). Usage shows at api.qurren.com/dashboard. Restart your agents.');
  assert.deepEqual(['.claude.json', '.cursor/mcp.json', '.codex/config.toml', '.qurren/config.json'].map(m.read), files);
  assert.equal(m.calls().length, calls);
  assert.equal(m.backups(), 2);
});

test('answering "n" (or no terminal without --yes) changes nothing and stores no key', { skip }, async () => {
  const m = machine();
  answer(ok);
  assert.match((await m.run(['--key', KEY], { ask: async () => 'n' })).text, /Nothing changed\.$/);
  assert.match((await m.run(['--key', KEY], { tty: false })).text, /No terminal to ask in, so nothing changed\. Add --yes/);
  assert.equal(m.config().apiKey, undefined);
  assert.deepEqual(m.calls(), []);
});

test('setup --remove deletes the key and puts the free local entries back (with backups)', { skip }, async () => {
  const m = machine();
  answer(ok);
  await m.run(['--key', KEY, '--yes']);
  const r = await m.run(['--remove']);
  assert.equal(r.code, 0);
  assert.ok(!r.text.includes(KEY));
  assert.match(r.text, /\n✓ Claude Code, Cursor and Codex use the local Qurren server again; the team key was deleted\. Restart your agents\./);
  assert.equal(m.config().apiKey, undefined);
  assert.deepEqual(m.calls().slice(1), ['mcp remove qurren --scope user']);
  assert.equal(JSON.parse(m.read('.claude.json')).mcpServers.qurren, undefined);
  assert.equal(m.plugin().enabled, true);
  assert.deepEqual(JSON.parse(m.read('.cursor/mcp.json')), { mcpServers: { other: { command: 'x' }, qurren: FREE } });
  assert.equal(m.read('.codex/config.toml'), `model = "gpt-6.2-sol"\n\n[mcp_servers.other]\ncommand = "y"\n\n${FREE_TOML}`);
  assert.ok(!m.read('.cursor/mcp.json').includes(KEY) && !m.read('.codex/config.toml').includes(KEY) && !m.read('.claude.json').includes(KEY));
  assert.equal(m.backups(), 4);
  assert.equal((await m.run(['--remove'])).text, 'Qurren Team is not set up on this machine. Nothing was changed.');
  assert.equal(fetched.length, 1, '--remove makes no API call');
});

test('team mode: the plugin\'s local MCP server lists no tools (the hosted server has them); without a key it lists them all', { skip }, async () => {
  const { spawnSync } = await import('node:child_process');
  const home = mkdtempSync(join(tmpdir(), 'qurren-mcp-'));
  const bin = new URL('../bin/qurren.js', import.meta.url).pathname;
  const ask = () => spawnSync(process.execPath, [bin, 'mcp'], {
    input: ['{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","clientInfo":{"name":"claude-code"}}}',
      '{"jsonrpc":"2.0","id":2,"method":"tools/list"}',
      '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"current_facts","arguments":{}}}'].join('\n') + '\n',
    env: { ...process.env, QURREN_HOME: home, QURREN_SHARE: '0', QURREN_FACTS_URL: 'off' }, encoding: 'utf8', timeout: 20000,
  });
  const parse = (out) => Object.fromEntries(out.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((m) => [m.id, m]));
  const free = parse(ask().stdout);
  assert.ok(free[2].result.tools.length >= 4);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ apiKey: KEY }), { mode: 0o600 });
  const team = parse(ask().stdout);
  assert.deepEqual(team[2].result.tools, []);
  assert.match(team[1].result.instructions, /Qurren Team is on/);
  assert.equal(team[3].result.isError, true);
  assert.ok(!JSON.stringify(team).includes(KEY), 'the key is never sent to the agent');
});
