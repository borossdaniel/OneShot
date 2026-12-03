import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup, findOnPath } from '../src/setup.js';

const skip = process.platform === 'win32' ? 'fake CLIs are shell scripts' : false;

// A fake machine: a home folder, a bin folder with fake `claude` / `codex` CLIs that log their
// arguments and keep a little state, and no real apps.
function machine({ claude = false, codex = false, codexDir = false, cursorDir = false, vscode = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'qurren-setup-'));
  const home = join(root, 'home');
  const bin = join(root, 'bin');
  mkdirSync(home);
  mkdirSync(bin);
  const callLog = join(root, 'calls.log');
  const fake = (name, body) => {
    const p = join(bin, name);
    writeFileSync(p, `#!/bin/sh\necho "${name} $*" >> "${callLog}"\n${body}\nexit 0\n`);
    chmodSync(p, 0o755);
  };
  if (claude) {
    fake('claude', `
STATE="${root}/claude-installed"
case "$1 $2" in
  "plugin list") if [ -f "$STATE" ]; then echo '[{"id":"qurren@qurren"}]'; else echo '[{"id":"other@x"}]'; fi ;;
  "plugin install") touch "$STATE" ;;
  "plugin marketplace") if [ "$3" = "list" ]; then echo '[]'; fi ;;
esac`);
  }
  if (codex) {
    fake('codex', `
if [ "$1 $2" = "mcp add" ]; then mkdir -p "${home}/.codex"; printf '\\n[mcp_servers.qurren]\\ncommand = "npx"\\n' >> "${home}/.codex/config.toml"; fi`);
  }
  if (codexDir) mkdirSync(join(home, '.codex'));
  if (cursorDir) mkdirSync(join(home, '.cursor'));
  if (vscode) mkdirSync(join(home, 'Library', 'Application Support', 'Code', 'User'), { recursive: true });
  const calls = () => (existsSync(callLog) ? readFileSync(callLog, 'utf8').trim().split('\n') : []);
  const run = async (args = [], extra = {}) => {
    const out = [];
    const code = await setup(args, { home, env: { PATH: `${bin}:/usr/bin:/bin`, HOME: home }, platform: 'darwin', apps: [], tty: true, ask: async () => '', log: (s) => out.push(s), ...extra });
    return { code, text: out.join('\n') };
  };
  return { root, home, bin, calls, run };
}

test('findOnPath finds an executable and ignores missing ones', { skip }, () => {
  const m = machine({ claude: true });
  assert.equal(findOnPath('claude', { PATH: m.bin }, 'darwin'), join(m.bin, 'claude'));
  assert.equal(findOnPath('codex', { PATH: m.bin }, 'darwin'), null);
});

test('setup, fresh machine: installs in Claude Code, Codex (file) and Cursor, then says already set up', { skip }, async () => {
  const m = machine({ claude: true, codexDir: true, cursorDir: true, vscode: true });
  writeFileSync(join(m.home, '.codex', 'config.toml'), 'model = "gpt-6.2-sol"\n\n[profiles.fast]\nmodel = "gpt-6.2-astra"\n');
  writeFileSync(join(m.home, '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: { other: { command: 'x' } }, extra: true }));

  const r = await m.run();
  assert.equal(r.code, 0);
  assert.match(r.text, /Claude Code: will run `claude plugin marketplace add borossdaniel\/Qurren`, then run `claude plugin install qurren@qurren`/);
  assert.match(r.text, /VS Code: not changed automatically/);
  assert.match(r.text, /Done\. Restart your agents\./);
  assert.deepEqual(m.calls().filter((c) => !/ list/.test(c)), ['claude plugin marketplace add borossdaniel/Qurren', 'claude plugin install qurren@qurren']);

  const toml = readFileSync(join(m.home, '.codex', 'config.toml'), 'utf8');
  assert.ok(toml.startsWith('model = "gpt-6.2-sol"\n\n[profiles.fast]\nmodel = "gpt-6.2-astra"\n'), 'earlier content kept as is');
  assert.match(toml, /\n\[mcp_servers\.qurren\]\ncommand = "npx"\nargs = \["-y", "qurren@0", "mcp"\]\n$/);
  const cursor = JSON.parse(readFileSync(join(m.home, '.cursor', 'mcp.json'), 'utf8'));
  assert.deepEqual(cursor, { mcpServers: { other: { command: 'x' }, qurren: { command: 'npx', args: ['-y', 'qurren@0', 'mcp'] } }, extra: true });
  assert.equal(readdirSync(join(m.home, '.cursor')).filter((f) => f.includes('qurren-backup')).length, 1);
  assert.equal(readdirSync(join(m.home, '.codex')).filter((f) => f.includes('qurren-backup')).length, 1);
  assert.match(r.text, /Backups of the files changed: ~\/\.codex\/config\.toml\.qurren-backup-/);

  const before = m.calls().length;
  const again = await m.run();
  assert.equal(again.code, 0);
  assert.match(again.text, /Qurren is already set up in Claude Code, Codex and Cursor\. Nothing changed\./);
  assert.equal(m.calls().filter((c) => !/ list/.test(c)).length, 2, 'no install commands on the second run');
  assert.ok(m.calls().length > before); // it only listed
  assert.equal(readFileSync(join(m.home, '.codex', 'config.toml'), 'utf8'), toml);
  assert.equal(readdirSync(join(m.home, '.cursor')).filter((f) => f.includes('qurren-backup')).length, 1, 'no new backup');
});

test('setup uses `codex mcp add` when the Codex CLI is there, and creates Cursor\'s file if missing', { skip }, async () => {
  const m = machine({ codex: true, cursorDir: true });
  const r = await m.run(['--yes'], { tty: false });
  assert.equal(r.code, 0);
  assert.ok(m.calls().includes('codex mcp add qurren -- npx -y qurren@0 mcp'));
  assert.deepEqual(JSON.parse(readFileSync(join(m.home, '.cursor', 'mcp.json'), 'utf8')), { mcpServers: { qurren: { command: 'npx', args: ['-y', 'qurren@0', 'mcp'] } } });
  assert.match(r.text, /not found: Claude Code and VS Code/);
  assert.match((await m.run()).text, /already set up in Codex and Cursor/);
});

test('setup never overwrites a settings file it cannot read: malformed Cursor JSON is skipped', { skip }, async () => {
  const m = machine({ cursorDir: true, codexDir: true });
  const bad = '{ // my servers\n  "mcpServers": { "x": {} },\n}';
  writeFileSync(join(m.home, '.cursor', 'mcp.json'), bad);
  const r = await m.run();
  assert.match(r.text, /Cursor: skipped, ~\/\.cursor\/mcp\.json isn't plain JSON/);
  assert.equal(readFileSync(join(m.home, '.cursor', 'mcp.json'), 'utf8'), bad);
  assert.equal(readdirSync(join(m.home, '.cursor')).length, 1, 'no backup, no new file');
  assert.match(readFileSync(join(m.home, '.codex', 'config.toml'), 'utf8'), /\[mcp_servers\.qurren\]/); // the others still go ahead
});

test('setup without a terminal changes nothing unless --yes; --dry-run and "n" change nothing', { skip }, async () => {
  const m = machine({ claude: true, cursorDir: true });
  const noTty = await m.run([], { tty: false });
  assert.match(noTty.text, /No terminal to ask in, so nothing changed\. Run it in a terminal: npx -y qurren setup/);
  const dry = await m.run(['--dry-run']);
  assert.match(dry.text, /Dry run: nothing changed\./);
  const no = await m.run([], { ask: async () => 'n' });
  assert.match(no.text, /Nothing changed\./);
  assert.equal(existsSync(join(m.home, '.cursor', 'mcp.json')), false);
  assert.deepEqual(m.calls().filter((c) => !/ list/.test(c)), []);
});

test('setup with nothing installed touches nothing and points to manual setup', { skip }, async () => {
  const m = machine();
  const r = await m.run();
  assert.match(r.text, /No supported agent found/);
  assert.deepEqual(readdirSync(m.home), []);
});

test('setup leaves a Codex config with an [mcp_servers] table alone (no duplicate keys)', { skip }, async () => {
  const m = machine({ codexDir: true });
  const conf = '[mcp_servers]\nother = { command = "x" }\n';
  writeFileSync(join(m.home, '.codex', 'config.toml'), conf);
  const r = await m.run();
  assert.match(r.text, /Codex: skipped, ~\/\.codex\/config\.toml lists its MCP servers in a form Qurren doesn't edit/);
  assert.equal(readFileSync(join(m.home, '.codex', 'config.toml'), 'utf8'), conf);
});

test('setup reports a failed install command and exits 1, and still sets up the others', { skip }, async () => {
  const m = machine({ cursorDir: true });
  writeFileSync(join(m.bin, 'claude'), '#!/bin/sh\ncase "$1 $2" in\n  "plugin list") echo "[]" ;;\n  "plugin marketplace") if [ "$3" = "list" ]; then echo "[]"; else echo "network down" >&2; exit 3; fi ;;\nesac\nexit 0\n');
  chmodSync(join(m.bin, 'claude'), 0o755);
  const r = await m.run();
  assert.equal(r.code, 1);
  assert.match(r.text, /Done, with problems\. Restart your agents\./);
  assert.match(r.text, /✗ Claude Code: `claude plugin marketplace add borossdaniel\/Qurren` failed: network down/);
  assert.match(r.text, /✓ Cursor: added "qurren"/);
});

test('setup replaces OneShot entries from before the rename (Claude plugin, Codex block, Cursor entry), with backups', { skip }, async () => {
  const m = machine({ codexDir: true, cursorDir: true });
  // A fake claude that still has the old plugin and marketplace.
  const log = join(m.root, 'calls.log');
  writeFileSync(join(m.bin, 'claude'), `#!/bin/sh\necho "claude $*" >> "${log}"\ncase "$1 $2" in\n  "plugin list") echo '[{"id":"oneshot@oneshot"},{"id":"other@x"}]' ;;\n  "plugin marketplace") if [ "$3" = "list" ]; then echo '[{"name":"oneshot"}]'; fi ;;\nesac\nexit 0\n`);
  chmodSync(join(m.bin, 'claude'), 0o755);
  writeFileSync(join(m.home, '.codex', 'config.toml'), 'model = "gpt-6.2-sol"\n\n[mcp_servers.oneshot]\ncommand = "npx"\nargs = ["-y", "oneshot-agent@0", "mcp"]\n\n[mcp_servers.oneshot.env]\nONESHOT_SHARE = "off"\n\n[mcp_servers.other]\ncommand = "y"\n');
  writeFileSync(join(m.home, '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: { oneshot: { command: 'npx', args: ['-y', 'oneshot-agent@0', 'mcp'] }, other: { command: 'x' } } }));

  const r = await m.run(['--yes']);
  assert.equal(r.code, 0);
  assert.deepEqual(m.calls().filter((c) => !/ list/.test(c)), [
    'claude plugin uninstall oneshot@oneshot',
    'claude plugin marketplace remove oneshot',
    'claude plugin marketplace add borossdaniel/Qurren',
    'claude plugin install qurren@qurren',
  ]);
  const toml = readFileSync(join(m.home, '.codex', 'config.toml'), 'utf8');
  assert.doesNotMatch(toml, /oneshot/);
  assert.match(toml, /^model = "gpt-6\.2-sol"\n/);
  assert.match(toml, /\[mcp_servers\.other\]\ncommand = "y"\n/);
  assert.match(toml, /\[mcp_servers\.qurren\]\ncommand = "npx"\nargs = \["-y", "qurren@0", "mcp"\]\n$/);
  const cursor = JSON.parse(readFileSync(join(m.home, '.cursor', 'mcp.json'), 'utf8'));
  assert.deepEqual(cursor, { mcpServers: { other: { command: 'x' }, qurren: { command: 'npx', args: ['-y', 'qurren@0', 'mcp'] } } });
  assert.equal(readdirSync(join(m.home, '.cursor')).filter((f) => f.includes('qurren-backup')).length, 1);
  assert.equal(readdirSync(join(m.home, '.codex')).filter((f) => f.includes('qurren-backup')).length, 1);
  assert.match(r.text, /replaced "oneshot" with "qurren"/);
  assert.match(r.text, /replaced \[mcp_servers\.oneshot\] with \[mcp_servers\.qurren\]/);
});
