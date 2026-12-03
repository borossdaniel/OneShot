// `qurren doctor`: what your Claude Code setup loads into every session (plugins, skills,
// agents, MCP servers, hooks, memory files), a token estimate, and which parts your recent sessions
// never used. It only reads: it never changes a setting, never starts an MCP server and never runs a
// hook. `--measure` runs two one-line Claude Code turns (your setup vs a clean one) for exact numbers.
// Method from the idea-ranking report (idea 6): a "Reply OK" turn in an empty folder.

import './env.js';
import { closeSync, existsSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const tok = (s) => Math.ceil(String(s || '').length / 4);
const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};
const list = (d) => {
  try {
    return readdirSync(d);
  } catch {
    return [];
  }
};

/** name + description from a SKILL.md / agent / command markdown file's front matter. */
function frontMatter(file) {
  let text = '';
  try {
    text = readFileSync(file, 'utf8').slice(0, 4000);
  } catch {
    return null;
  }
  const fm = text.match(/^---\n([\s\S]*?)\n---/);
  const get = (k) => fm?.[1].match(new RegExp(`^${k}:\\s*(.*)$`, 'm'))?.[1].replace(/^["']|["']$/g, '').trim() || '';
  return { name: get('name') || basename(file).replace(/\.md$/, ''), description: get('description') };
}

function skillsIn(dir, prefix = '') {
  return list(dir)
    .map((n) => frontMatter(join(dir, n, 'SKILL.md')))
    .filter(Boolean)
    .map((s) => ({ ...s, id: prefix + s.name, tokens: tok(`- ${prefix}${s.name}: ${s.description}`) + 2 }));
}
function mdItems(paths, root, prefix) {
  const files = Array.isArray(paths) ? paths.map((p) => join(root, p)) : list(join(root, paths)).filter((n) => n.endsWith('.md')).map((n) => join(root, paths, n));
  return files.map(frontMatter).filter(Boolean).map((x) => ({ ...x, id: prefix + x.name, tokens: tok(`- ${prefix}${x.name}: ${x.description}`) + 2 }));
}
function hookCount(hooks) {
  const out = {};
  for (const [event, groups] of Object.entries(hooks || {})) out[event] = (groups || []).reduce((n, g) => n + (g.hooks || []).length, 0);
  return out;
}
/** MCP server names (never their commands, args, env or headers: those can hold secrets). */
const serverNames = (obj) => Object.keys(obj?.mcpServers || obj || {});

/** Everything Claude Code would load for `dir`, read from disk. */
export function inventory({ home = homedir(), dir = process.cwd() } = {}) {
  const claudeDir = join(home, '.claude');
  const settings = readJson(join(claudeDir, 'settings.json')) || {};
  const local = readJson(join(claudeDir, 'settings.local.json')) || {};
  const projSettings = readJson(join(dir, '.claude', 'settings.json')) || {};
  const projLocal = readJson(join(dir, '.claude', 'settings.local.json')) || {};
  const userJson = readJson(join(home, '.claude.json')) || {};
  const enabled = { ...(settings.enabledPlugins || {}), ...(projSettings.enabledPlugins || {}) };
  const installed = readJson(join(claudeDir, 'plugins', 'installed_plugins.json'))?.plugins || {};

  const plugins = [];
  for (const [id, entries] of Object.entries(installed)) {
    if (enabled[id] === false) continue;
    const e = (entries || []).find((x) => x.scope === 'user' || resolve(x.projectPath || '') === resolve(dir)) || entries?.[0];
    const root = e?.installPath;
    if (!root || !existsSync(root)) continue;
    const name = id.split('@')[0];
    const manifest = readJson(join(root, '.claude-plugin', 'plugin.json')) || {};
    let mcp = manifest.mcpServers;
    if (typeof mcp === 'string') mcp = readJson(join(root, mcp));
    if (!mcp) mcp = readJson(join(root, '.mcp.json'));
    const hooks = manifest.hooks && typeof manifest.hooks === 'object' ? manifest.hooks : readJson(join(root, typeof manifest.hooks === 'string' ? manifest.hooks : join('hooks', 'hooks.json')))?.hooks;
    plugins.push({
      id,
      name,
      version: e.version,
      skills: skillsIn(join(root, 'skills'), `${name}:`),
      commands: mdItems(manifest.commands || 'commands', root, `${name}:`),
      agents: mdItems(manifest.agents || 'agents', root, `${name}:`),
      mcpServers: serverNames(mcp),
      hooks: hookCount(hooks),
    });
  }
  const userSkills = skillsIn(join(claudeDir, 'skills'));
  const projectSkills = skillsIn(join(dir, '.claude', 'skills'));
  const projEntry = userJson.projects?.[resolve(dir)] || {};
  const mcpServers = [
    ...serverNames(userJson.mcpServers).map((n) => ({ name: n, scope: 'user' })),
    ...serverNames(projEntry.mcpServers).map((n) => ({ name: n, scope: 'local, this project' })),
    ...serverNames(readJson(join(dir, '.mcp.json'))).map((n) => ({ name: n, scope: 'project .mcp.json' })),
  ];
  const memory = [join(claudeDir, 'CLAUDE.md'), join(dir, 'CLAUDE.md'), join(dir, '.claude', 'CLAUDE.md'), join(claudeDir, 'projects', resolve(dir).replace(/[^A-Za-z0-9]/g, '-'), 'memory', 'MEMORY.md')]
    .filter((p) => existsSync(p))
    .map((p) => ({ file: p.replace(home, '~'), tokens: tok(readFileSync(p, 'utf8')) }));
  const hooks = { user: hookCount({ ...settings.hooks, ...local.hooks }), project: hookCount({ ...projSettings.hooks, ...projLocal.hooks }) };
  return { plugins, userSkills, projectSkills, mcpServers, memory, hooks };
}

// ---------- usage from recent transcripts ----------

const MCP_RE = /"name":"mcp__([A-Za-z0-9_-]+?)__[A-Za-z0-9_-]+"/g;
const SKILL_RE = /"name":"Skill","input":\{"skill":"([^"]+)"/g;
const AGENT_RE = /"subagent_type":"([^"]+)"/g;
const CMD_RE = /<command-name>\/?([^<]+)<\/command-name>/g;

/** Counts of MCP servers, skills, agents and slash commands used in the newest transcripts. */
export function usage({ home = homedir(), days = 14, maxBytes = 1.5e9, now = Date.now() } = {}) {
  const root = join(home, '.claude', 'projects');
  const files = [];
  for (const p of list(root)) {
    for (const f of list(join(root, p))) {
      if (!f.endsWith('.jsonl')) continue;
      const full = join(root, p, f);
      try {
        const st = statSync(full);
        if (now - st.mtimeMs <= days * 864e5) files.push({ full, mtime: st.mtimeMs, size: st.size });
      } catch {
        /* gone */
      }
    }
  }
  files.sort((a, b) => b.mtime - a.mtime);
  const counts = { mcp: {}, skill: {}, agent: {}, command: {} };
  const bump = (k, v) => (counts[k][v] = (counts[k][v] || 0) + 1);
  let bytes = 0;
  let sessions = 0;
  const buf = Buffer.alloc(1 << 20);
  for (const f of files) {
    if (bytes > maxBytes) break;
    sessions++;
    let fd;
    try {
      fd = openSync(f.full, 'r');
      let carry = '';
      let n;
      while ((n = readSync(fd, buf, 0, buf.length, null)) > 0) {
        bytes += n;
        const text = carry + buf.toString('utf8', 0, n);
        const cut = text.lastIndexOf('\n');
        const chunk = cut >= 0 ? text.slice(0, cut) : '';
        carry = cut >= 0 ? text.slice(cut + 1) : text;
        if (carry.length > 4e6) carry = '';
        for (const m of chunk.matchAll(MCP_RE)) bump('mcp', m[1]);
        for (const m of chunk.matchAll(SKILL_RE)) bump('skill', m[1]);
        for (const m of chunk.matchAll(AGENT_RE)) bump('agent', m[1]);
        for (const m of chunk.matchAll(CMD_RE)) bump('command', m[1].trim());
      }
    } catch {
      /* unreadable file */
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }
  return { counts, sessions, days, bytes, partial: bytes > maxBytes };
}

/** How a configured server shows up in tool names: user/project servers by name, plugin servers as plugin_<plugin>_<server>. */
const usedServer = (counts, name, plugin) => {
  const keys = [...new Set(plugin ? [`plugin_${plugin}_${name}`] : [name, name.replace(/[^A-Za-z0-9_-]/g, '_')])];
  return keys.reduce((n, k) => n + (counts.mcp[k] || 0), 0);
};

// SessionStart hooks known to print nothing into the session (Qurren only takes a snapshot).
const SILENT_START = new Set(['qurren']);

export function diagnose(inv, use) {
  const rows = [];
  const uses = (k, id) => use?.counts[k][id] || 0;
  for (const p of inv.plugins) {
    const skillUse = [...p.skills, ...p.commands].reduce((n, s) => n + uses('skill', s.id) + uses('command', s.id), 0);
    const agentUse = p.agents.reduce((n, a) => n + uses('agent', a.id), 0);
    const mcpUse = p.mcpServers.reduce((n, s) => n + usedServer(use?.counts || { mcp: {} }, s, p.name), 0);
    const tokens = [...p.skills, ...p.commands, ...p.agents].reduce((n, s) => n + s.tokens, 0);
    const sessionStart = p.hooks.SessionStart || 0;
    rows.push({ kind: 'plugin', id: p.id, name: p.name, tokens, costly: tokens > 0 || p.mcpServers.length > 0 || Object.keys(p.hooks).length > 0, uses: skillUse + agentUse + mcpUse, detail: `${[[p.skills.length, 'skill'], [p.commands.length, 'command'], [p.agents.length, 'agent'], [p.mcpServers.length, 'MCP server']].filter(([n]) => n).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(', ') || 'no skills, agents or MCP servers'}${Object.keys(p.hooks).length ? `, hooks: ${Object.entries(p.hooks).map(([e, n]) => `${n} ${e}`).join(', ')}` : ''}`, sessionStart: SILENT_START.has(p.name) ? 0 : sessionStart });
  }
  for (const s of [...inv.userSkills, ...inv.projectSkills]) rows.push({ kind: 'skill', id: s.id, name: s.id, tokens: s.tokens, costly: true, uses: uses('skill', s.id) + uses('command', s.id) });
  for (const m of inv.mcpServers) rows.push({ kind: 'mcp', id: m.name, name: `${m.name} [${m.scope}]`, costly: true, tokens: null, uses: usedServer(use?.counts || { mcp: {} }, m.name) });
  for (const f of inv.memory) rows.push({ kind: 'memory', id: f.file, name: f.file, tokens: f.tokens, uses: null });
  const known = rows.reduce((n, r) => n + (r.tokens || 0), 0);
  return { rows, knownTokens: known };
}

const CMD = {
  plugin: (r) => `claude plugin disable ${r.id}`,
  mcp: (r) => `claude mcp remove ${r.id}${/local/.test(r.name) ? ' -s local' : ''}`,
  skill: (r) => `move ~/.claude/skills/${r.id} out of the skills folder`,
};

export function formatDoctor(inv, use, d, measured = null) {
  const L = [];
  L.push('Qurren doctor: what your Claude Code setup loads into every session (read-only; nothing was changed).');
  L.push('');
  for (const r of d.rows) {
    const t = r.tokens != null ? `~${r.tokens} tokens` : 'tool list: deferred, size unknown';
    const u = r.uses == null ? '' : use ? ` · used ${r.uses}× in ${use.days} days` : '';
    L.push(`  ${r.kind.padEnd(7)} ${r.name}: ${t}${r.detail ? ` (${r.detail})` : ''}${u}`);
  }
  const hooks = [['user', inv.hooks.user], ['project', inv.hooks.project]].filter(([, h]) => Object.keys(h).length);
  for (const [scope, h] of hooks) L.push(`  hooks   ${scope} settings: ${Object.entries(h).map(([e, n]) => `${n} ${e}`).join(', ')}`);
  L.push('');
  L.push(`Listed skills, commands, agents and memory files: about ${d.knownTokens.toLocaleString('en-US')} tokens in every session. SessionStart hooks and MCP server instructions add more; run with --measure for the exact total.`);
  if (use) L.push(`Usage: ${use.sessions} session transcripts from the last ${use.days} days${use.partial ? ' (newest only, capped)' : ''}, read locally.`);
  if (measured) {
    L.push('');
    L.push(`Measured (one "Reply OK" turn with ${measured.model}${measured.defaultModel ? ', your default model' : ''}): your setup ${measured.user.toLocaleString('en-US')} prompt tokens, clean Claude Code ${measured.clean.toLocaleString('en-US')}: your setup adds ${(measured.user - measured.clean).toLocaleString('en-US')} tokens to every turn's prompt (most of it cached after the first turn). Other models give different numbers; --model=<name> measures another.`);
  }
  const unused = use ? d.rows.filter((r) => r.uses === 0 && r.costly && CMD[r.kind] && r.id !== 'qurren@qurren') : [];
  const startHooks = d.rows.filter((r) => r.sessionStart);
  if (unused.length || startHooks.length) {
    L.push('');
    L.push('Suggestions (nothing is changed for you):');
    for (const r of unused) L.push(`  - ${r.name}: not used in ${use.sessions} sessions over ${use.days} days${r.tokens ? `, ~${r.tokens} tokens each session` : ''}. To turn it off: ${CMD[r.kind](r)}`);
    for (const r of startHooks) L.push(`  - ${r.name}: ${r.sessionStart} SessionStart hook${r.sessionStart === 1 ? ' adds' : 's add'} text to the start of every session, even unrelated ones. ${measured ? 'That text is part of the measured difference above.' : '--measure shows how much.'}`);
  }
  return L.join('\n');
}

/** Two "Reply OK" turns (your setup vs clean) in an empty folder; returns prompt tokens of each. */
// The overhead depends on the model (tool and skill listings differ, and so does tokenization), so by
// default both turns use the user's own default model; --model=<name> picks another.
export async function measure({ model = null, run } = {}) {
  run = run || (await import('./proc.js')).run;
  const ws = mkdtempSync(join(tmpdir(), 'qurren-doctor-'));
  const turn = async (extra) => {
    const r = await run('claude', ['-p', 'Reply with the single word OK.', '--output-format', 'json', ...(model ? ['--model', model] : []), '--no-session-persistence', ...extra], { cwd: ws, timeoutMs: 180_000 });
    const j = JSON.parse(String(r.stdout).trim().split('\n').pop());
    const u = j.usage || {};
    // The main model is the one with the most input; small helper models can show up in modelUsage too.
    const used = Object.entries(j.modelUsage || {}).sort((a, b) => (b[1]?.inputTokens || 0) + (b[1]?.cacheReadInputTokens || 0) + (b[1]?.cacheCreationInputTokens || 0) - ((a[1]?.inputTokens || 0) + (a[1]?.cacheReadInputTokens || 0) + (a[1]?.cacheCreationInputTokens || 0)))[0]?.[0];
    return { tokens: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), used };
  };
  const user = await turn([]);
  const clean = await turn(['--setting-sources', 'project', '--strict-mcp-config']);
  return { model: user.used || model || 'your default model', defaultModel: !model, user: user.tokens, clean: clean.tokens };
}

export async function doctor(args = [], io = {}) {
  const log = io.log || console.log;
  const home = io.home || homedir();
  const dir = io.dir || process.cwd();
  const days = Number(args.find((a) => a.startsWith('--days='))?.slice(7)) || 14;
  const inv = inventory({ home, dir });
  const use = args.includes('--no-usage') ? null : usage({ home, days });
  const d = diagnose(inv, use);
  let measured = null;
  if (args.includes('--measure')) {
    const model = args.find((a) => a.startsWith('--model='))?.slice(8) || null;
    log(`Measuring: two short Claude Code turns (your setup, then a clean one) with ${model || 'your default model'}, on your subscription or key...`);
    try {
      measured = await measure({ model, run: io.run });
    } catch (err) {
      log(`(Could not measure: ${err.message})`);
    }
  }
  const { teamStatus } = await import('./team.js');
  const team = teamStatus(); // never the whole key: the first 13 characters, like the dashboard
  if (args.includes('--json')) log(JSON.stringify({ inventory: inv, usage: use, rows: d.rows, knownTokens: d.knownTokens, measured, team: { on: team.on, key: team.key || null, source: team.source || null } }, null, 2));
  else log(`${formatDoctor(inv, use, d, measured)}\n\n${team.line}`);
  return 0;
}
