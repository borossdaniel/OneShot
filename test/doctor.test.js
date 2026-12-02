import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { diagnose, doctor, formatDoctor, inventory, usage } from '../src/doctor.js';

const w = (p, s) => {
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, typeof s === 'string' ? s : JSON.stringify(s));
};
const skill = (name, description) => `---\nname: ${name}\ndescription: ${description}\n---\nBody that is not loaded up front.\n`;

/** A fake machine: two plugins (one used, one not), a user skill, MCP servers (one with a secret), transcripts. */
function machine() {
  const home = mkdtempSync(join(tmpdir(), 'oneshot-doc-home-'));
  const dir = mkdtempSync(join(tmpdir(), 'oneshot-doc-proj-'));
  const plug = (name) => join(home, '.claude', 'plugins', 'cache', 'mk', name, '1.0.0');
  w(join(home, '.claude', 'settings.json'), { enabledPlugins: { 'deploykit@mk': true, 'dusty@mk': true, 'off@mk': false }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'x' }] }] } });
  w(join(home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: {
    'deploykit@mk': [{ scope: 'user', installPath: plug('deploykit'), version: '1.0.0' }],
    'dusty@mk': [{ scope: 'user', installPath: plug('dusty'), version: '1.0.0' }],
    'off@mk': [{ scope: 'user', installPath: plug('off'), version: '1.0.0' }],
  } });
  w(join(plug('deploykit'), '.claude-plugin', 'plugin.json'), { name: 'deploykit', mcpServers: './mcp.json' });
  w(join(plug('deploykit'), 'mcp.json'), { mcpServers: { deploy: { command: 'npx', args: ['deploy-mcp'] } } });
  w(join(plug('deploykit'), 'skills', 'ship', 'SKILL.md'), skill('ship', 'Ship the app to production with the deploy CLI. '.repeat(4)));
  w(join(plug('deploykit'), 'hooks', 'hooks.json'), { hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'a' }, { type: 'command', command: 'b' }] }] } });
  w(join(plug('dusty'), '.claude-plugin', 'plugin.json'), { name: 'dusty' });
  w(join(plug('dusty'), 'skills', 'polish', 'SKILL.md'), skill('polish', 'Polish slides.'));
  w(join(plug('dusty'), 'agents', 'critic.md'), skill('critic', 'Reviews slide decks.'));
  w(join(plug('off'), 'skills', 'x', 'SKILL.md'), skill('x', 'disabled plugin'));
  w(join(home, '.claude', 'skills', 'notes', 'SKILL.md'), skill('notes', 'Write meeting notes.'));
  w(join(home, '.claude.json'), { mcpServers: { github: { command: 'gh-mcp', env: { GITHUB_TOKEN: 'ghp_SECRETSECRET' } } }, projects: { [dir]: { mcpServers: { figma: { url: 'https://x', headers: { Authorization: 'Bearer SECRET2' } } } } } });
  w(join(home, '.claude', 'CLAUDE.md'), 'Be brief. '.repeat(40));
  const t = join(home, '.claude', 'projects', '-proj');
  w(join(t, 'a.jsonl'), [
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__plugin_deploykit_deploy__release', input: {} }] } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'deploykit:ship' } }] } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__github__list_issues', input: {} }] } }),
    JSON.stringify({ type: 'user', message: { content: '<command-name>/notes</command-name>' } }),
  ].join('\n') + '\n');
  return { home, dir };
}

const snapshot = (root) => {
  const out = {};
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else out[p] = `${st.size}:${st.mtimeMs}`;
    }
  };
  walk(root);
  return out;
};

test('inventory reads plugins (skills, agents, MCP servers, hooks), user skills, MCP servers and memory; skips disabled plugins', () => {
  const { home, dir } = machine();
  const inv = inventory({ home, dir });
  assert.deepEqual(inv.plugins.map((p) => p.name).sort(), ['deploykit', 'dusty']);
  const dk = inv.plugins.find((p) => p.name === 'deploykit');
  assert.deepEqual(dk.mcpServers, ['deploy']);
  assert.deepEqual(dk.hooks, { SessionStart: 2 });
  assert.equal(dk.skills[0].id, 'deploykit:ship');
  assert.equal(inv.plugins.find((p) => p.name === 'dusty').agents[0].id, 'dusty:critic');
  assert.deepEqual(inv.mcpServers, [{ name: 'github', scope: 'user' }, { name: 'figma', scope: 'local, this project' }]);
  assert.deepEqual(inv.userSkills.map((s) => s.id), ['notes']);
  assert.equal(inv.memory.length, 1);
  assert.deepEqual(inv.hooks.user, { Stop: 1 });
});

test('usage counts MCP servers, skills, agents and commands from transcripts; old transcripts are ignored', () => {
  const { home } = machine();
  const u = usage({ home, days: 14 });
  assert.equal(u.sessions, 1);
  assert.deepEqual(u.counts.mcp, { plugin_deploykit_deploy: 1, github: 1 });
  assert.deepEqual(u.counts.skill, { 'deploykit:ship': 1 });
  assert.deepEqual(u.counts.command, { notes: 1 });
  assert.equal(usage({ home, days: 14, now: Date.now() + 30 * 864e5 }).sessions, 0);
});

test('the report: token estimate, unused items with the command to turn them off, SessionStart warning, no secrets', () => {
  const { home, dir } = machine();
  const inv = inventory({ home, dir });
  const use = usage({ home, days: 14 });
  const d = diagnose(inv, use);
  const text = formatDoctor(inv, use, d);
  assert.match(text, /read-only; nothing was changed/);
  assert.match(text, /plugin  deploykit: ~\d+ tokens \(1 skill, 1 MCP server, hooks: 2 SessionStart\) · used 2× in 14 days/);
  assert.match(text, /dusty: not used in 1 sessions over 14 days, ~\d+ tokens each session\. To turn it off: claude plugin disable dusty@mk/);
  assert.match(text, /figma \[local, this project\]: not used .* claude mcp remove figma -s local/);
  assert.doesNotMatch(text, /github: not used/, 'github was used');
  assert.doesNotMatch(text, /notes: not used/, 'the notes skill was used as a command');
  assert.match(text, /deploykit: 2 SessionStart hooks add text to the start of every session/);
  assert.match(text, /about \d[\d,]* tokens in every session/);
  assert.doesNotMatch(text, /SECRET|ghp_|Bearer|gh-mcp|deploy-mcp/, 'never prints commands, args, env or headers');
});

test('doctor changes nothing on disk, and --measure reports the measured difference', async () => {
  const { home, dir } = machine();
  const before = snapshot(home);
  const out = [];
  const calls = [];
  const fakeRun = async (cmd, args) => {
    calls.push([cmd, ...args].join(' '));
    const clean = args.includes('--strict-mcp-config');
    return { stdout: JSON.stringify({ type: 'result', usage: { input_tokens: 10, cache_creation_input_tokens: clean ? 28000 : 34000, cache_read_input_tokens: 0 }, modelUsage: { 'claude-haiku-5-5': { inputTokens: 300 }, 'claude-sonnet-5-5': { inputTokens: 10, cacheCreationInputTokens: 34000 } } }) };
  };
  assert.equal(await doctor(['--measure'], { home, dir, log: (s) => out.push(s), run: fakeRun }), 0);
  assert.deepEqual(snapshot(home), before);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.startsWith('claude -p Reply with the single word OK.')));
  assert.ok(calls.every((c) => !c.includes('--model')), 'measures with the user\'s default model');
  assert.match(out.join('\n'), /one "Reply OK" turn with claude-sonnet-5-5, your default model\): your setup 34,010 prompt tokens, clean Claude Code 28,010: your setup adds 6,000 tokens/);
  const out2 = [];
  const calls2 = [];
  await doctor(['--measure', '--model=haiku', '--no-usage'], { home, dir, log: (s) => out2.push(s), run: async (c, a) => (calls2.push(a.join(' ')), fakeRun(c, a)) });
  assert.ok(calls2.every((c) => c.includes('--model haiku')));
  const json = [];
  await doctor(['--json', '--no-usage'], { home, dir, log: (s) => json.push(s) });
  const j = JSON.parse(json[0]);
  assert.equal(j.usage, null);
  assert.ok(j.knownTokens > 0);
  assert.doesNotMatch(json[0], /SECRET/);
});

test('an empty machine gives a short report and no errors', async () => {
  const home = mkdtempSync(join(tmpdir(), 'oneshot-doc-empty-'));
  const out = [];
  assert.equal(await doctor([], { home, dir: home, log: (s) => out.push(s) }), 0);
  assert.match(out[0], /about 0 tokens/);
  assert.doesNotMatch(out[0], /Suggestions/);
  assert.equal(readFileSync(new URL('../package.json', import.meta.url), 'utf8').length > 0, true);
});
