// Qurren Team: one organisation key, the hosted MCP server in every agent, usage in the team dashboard.
// `qurren setup --key <k>` checks the key, stores it and wires https://api.qurren.com/mcp into Claude Code,
// Cursor and Codex. `qurren setup --remove` undoes it. The plain `qurren setup` (setup.js) is unchanged.

import './env.js';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { askLine, backup, defaultRun, dropToml, findOnPath, names, OTHER_TOML_FORM, SERVER, tilde, TOML_BLOCK } from './setup.js';
import { config, qurrenHome, saveConfig } from './usage.js';

export const API = 'https://api.qurren.com';
export const MCP_URL = `${API}/mcp`;
export const KEYS_PAGE = `${API}/dashboard/keys`;
export const DASHBOARD = 'api.qurren.com/dashboard';

// The API's key format (oneshot-api lib/keys.ts): qk_live_ / qk_test_ + 32 base64url characters.
// Keys made before the rename start with osk_test_ and still work.
const KEY_RE = /^(?:qk_(?:test|live)|osk_test)_[A-Za-z0-9_-]{32}$/;
export const isKeyFormat = (k) => typeof k === 'string' && KEY_RE.test(k);
/** What the dashboard shows of a key: its first 13 characters. Never print more. */
export const maskKey = (k) => `${String(k).slice(0, 13)}…`;

/** Checks the key with the free GET /v1/usage. 'ok', 'refused' (401/403) or 'unreachable' (with why). */
export async function verifyKey(key, { timeoutMs = 10_000 } = {}) {
  try {
    const r = await fetch(`${API}/v1/usage`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(timeoutMs) });
    if (r.ok) return { status: 'ok' };
    if (r.status === 401 || r.status === 403) return { status: 'refused' };
    return { status: 'unreachable', why: `it answered ${r.status}` };
  } catch (err) {
    return { status: 'unreachable', why: err?.name === 'TimeoutError' ? 'no answer' : 'no connection' };
  }
}

export const savedKey = () => {
  const k = config().apiKey;
  return isKeyFormat(k) ? k : null;
};

/** ~/.qurren/config.json is written 0600 (usage.js); the folder is tightened to 0700 here. */
export function storeKey(key) {
  saveConfig({ apiKey: key });
  try {
    chmodSync(qurrenHome(), 0o700);
  } catch {
    /* Windows: fine */
  }
}

export const forgetKey = () => saveConfig({ apiKey: undefined });

// ---------- wiring the hosted server into the agents ----------
//
//   Claude Code  user scope, through its own CLI: `claude mcp add --transport http --scope user qurren
//                <url> --header "Authorization: Bearer <key>"` (~/.claude.json). The Qurren plugin stays on
//                (installed if missing) for its check before "done"; with a key saved, its local MCP server
//                lists no tools (mcp.js), so the agent sees the tools once, from the hosted server
//   Cursor       ~/.cursor/mcp.json: "qurren": { "url", "headers": { "Authorization" } }
//   Codex        ~/.codex/config.toml: [mcp_servers.qurren] url + http_headers
// Static headers, so GUI apps work without an environment variable. Every file that ends up holding the
// key is set to 0600, and every file edited is backed up first. --remove puts the free local entries back.

const QURREN_TABLE = /^\s*\[\s*mcp_servers\s*\.\s*(?:qurren|"qurren"|oneshot|"oneshot")\s*(?:\]|\.)/;
const hostedToml = (key) => `[mcp_servers.qurren]\nurl = "${MCP_URL}"\nhttp_headers = { "Authorization" = "Bearer ${key}" }\n`;
const HOSTED_TOML = /^\s*\[mcp_servers\.qurren\]\s*\n(?:[^[]*\n)?\s*url\s*=\s*"https:\/\/api\.qurren\.com\/mcp"/m;
const hostedJson = (key) => ({ url: MCP_URL, headers: { Authorization: `Bearer ${key}` } });
const isHosted = (entry) => entry?.url === MCP_URL;

function readJsonFile(p) {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return undefined;
  }
}
function tighten(p) {
  try {
    chmodSync(p, 0o600);
  } catch {
    /* Windows: fine */
  }
}

/** What --key (key given) or --remove (key null) would change, per agent found. Reads only. */
export function teamPlan(key, { home = homedir(), env = process.env, platform = process.platform, apps = ['/Applications/Cursor.app'], run = defaultRun } = {}) {
  const on = Boolean(key);
  const agents = [];
  const show = (k) => maskKey(k);

  // Claude Code
  const claude = findOnPath('claude', env, platform);
  if (claude) {
    const a = { id: 'claude', name: 'Claude Code', bin: claude, file: join(env.CLAUDE_CONFIG_DIR || home, '.claude.json') }; // where `claude mcp add --scope user` writes
    let plugin;
    let markets = [];
    try {
      const list = run(claude, ['plugin', 'list', '--json'], env);
      if (list.status !== 0) throw new Error();
      plugin = JSON.parse(list.stdout || '[]').find((p) => p.id === 'qurren@qurren') || null;
      markets = JSON.parse(run(claude, ['plugin', 'marketplace', 'list', '--json'], env).stdout || '[]');
    } catch {
      plugin = undefined;
    }
    const user = readJsonFile(a.file)?.mcpServers?.qurren;
    const pluginOn = plugin && plugin.enabled !== false;
    if (plugin === undefined) Object.assign(a, { state: 'skip', why: 'could not list Claude Code plugins (`claude plugin list --json` failed)' });
    else if (on) {
      const same = user?.type === 'http' && isHosted(user) && user.headers?.Authorization === `Bearer ${key}`;
      a.steps = [
        ...(plugin ? (pluginOn ? [] : [['plugin', 'enable', 'qurren@qurren']]) : [...(markets.some((m) => m.name === 'qurren') ? [] : [['plugin', 'marketplace', 'add', 'borossdaniel/Qurren']]), ['plugin', 'install', 'qurren@qurren']]),
        ...(user && !same ? [['mcp', 'remove', 'qurren', '--scope', 'user']] : []),
        ...(same ? [] : [['mcp', 'add', '--transport', 'http', '--scope', 'user', 'qurren', MCP_URL, '--header', `Authorization: Bearer ${key}`]]),
      ];
    } else {
      a.steps = [
        ...(isHosted(user) ? [['mcp', 'remove', 'qurren', '--scope', 'user']] : []),
        ...(isHosted(user) || plugin ? (plugin ? (pluginOn ? [] : [['plugin', 'enable', 'qurren@qurren']]) : [...(markets.some((m) => m.name === 'qurren') ? [] : [['plugin', 'marketplace', 'add', 'borossdaniel/Qurren']]), ['plugin', 'install', 'qurren@qurren']]) : []),
      ];
    }
    if (a.steps) {
      a.state = a.steps.length ? 'todo' : 'done';
      a.does = 'run ' + a.steps.map((s) => `\`claude ${s.map((x) => (key && x.includes(key) ? `"${x.replace(key, show(key))}"` : x)).join(' ')}\``).join(', then ');
    }
    agents.push(a);
  }

  // Cursor
  const cursorDir = join(home, '.cursor');
  if (existsSync(cursorDir) || apps.some((p) => existsSync(p))) {
    const file = join(cursorDir, 'mcp.json');
    const a = { id: 'cursor', name: 'Cursor', file };
    const json = existsSync(file) ? readJsonFile(file) : {};
    const servers = json?.mcpServers;
    if (!json || typeof json !== 'object' || Array.isArray(json) || (servers !== undefined && (typeof servers !== 'object' || servers === null || Array.isArray(servers)))) {
      Object.assign(a, { state: 'skip', why: `${tilde(file, home)} isn't plain JSON Qurren can safely edit. Left as is` });
    } else {
      const want = on ? hostedJson(key) : SERVER;
      const cur = servers?.qurren;
      const needed = on ? JSON.stringify(cur) !== JSON.stringify(want) || servers?.oneshot : isHosted(cur);
      Object.assign(a, needed ? { state: 'todo', does: `set "qurren" in ${tilde(file, home)} to ${on ? MCP_URL : 'the local server'}` } : { state: 'done' });
    }
    agents.push(a);
  }

  // Codex
  const codexDir = join(home, '.codex');
  if (findOnPath('codex', env, platform) || existsSync(codexDir)) {
    const file = join(codexDir, 'config.toml');
    const a = { id: 'codex', name: 'Codex', file };
    let text = '';
    try {
      text = existsSync(file) ? readFileSync(file, 'utf8') : '';
    } catch {
      text = null;
    }
    if (text === null) Object.assign(a, { state: 'skip', why: `could not read ${tilde(file, home)}` });
    else if (OTHER_TOML_FORM.test(text)) Object.assign(a, { state: 'skip', why: `${tilde(file, home)} lists its MCP servers in a form Qurren doesn't edit. Left as is` });
    else {
      const needed = on ? !text.includes(hostedToml(key)) || /^\s*\[\s*mcp_servers\s*\.\s*"?oneshot/m.test(text) : HOSTED_TOML.test(text);
      Object.assign(a, needed ? { state: 'todo', does: `set [mcp_servers.qurren] in ${tilde(file, home)} to ${on ? MCP_URL : 'the local server'}` } : { state: 'done' });
    }
    agents.push(a);
  }
  return agents;
}

/** Carry out the 'todo' items. One result per agent; the key never appears in a result. */
export function teamApply(agents, key, { home = homedir(), env = process.env, run = defaultRun } = {}) {
  const on = Boolean(key);
  const scrub = (s) => (key ? String(s).split(key).join(maskKey(key)) : String(s));
  const results = [];
  for (const a of agents) {
    if (a.state !== 'todo') continue;
    try {
      if (a.id === 'claude') {
        for (const step of a.steps) {
          const r = run(a.bin, step, env);
          if (r.status !== 0) throw new Error(`\`claude ${step[0]} ${step[1]}\` failed: ${(r.stderr || r.stdout).trim().split('\n').pop() || 'exit ' + r.status}`);
        }
        if (existsSync(a.file)) tighten(a.file);
      } else if (a.id === 'cursor') {
        mkdirSync(dirname(a.file), { recursive: true });
        let json = {};
        if (existsSync(a.file)) {
          json = JSON.parse(readFileSync(a.file, 'utf8'));
          a.backup = backup(a.file);
        }
        const servers = { ...(json.mcpServers || {}) };
        delete servers.oneshot;
        servers.qurren = on ? hostedJson(key) : { ...SERVER };
        json.mcpServers = servers;
        writeFileSync(a.file, JSON.stringify(json, null, 2) + '\n', { mode: 0o600 });
        tighten(a.file);
      } else if (a.id === 'codex') {
        mkdirSync(dirname(a.file), { recursive: true });
        let text = '';
        if (existsSync(a.file)) {
          text = readFileSync(a.file, 'utf8');
          a.backup = backup(a.file);
        }
        text = dropToml(text, QURREN_TABLE).replace(/\n*$/, '');
        writeFileSync(a.file, (text ? text + '\n\n' : '') + (on ? hostedToml(key) : TOML_BLOCK), { mode: 0o600 });
        tighten(a.file);
      }
      results.push({ a, ok: true });
    } catch (err) {
      results.push({ a, ok: false, line: scrub(err.message) });
    }
  }
  return results;
}

/** `qurren setup --key <k>` and `qurren setup --remove`. `io` is injectable for tests. */
export async function teamSetup(args = [], io = {}) {
  const log = io.log || ((s) => console.log(s));
  const tty = io.tty ?? (process.stdin.isTTY && process.stdout.isTTY);
  const opts = { home: io.home || homedir(), env: io.env || process.env, platform: io.platform || process.platform, ...(io.apps ? { apps: io.apps } : {}), ...(io.run ? { run: io.run } : {}) };
  const remove = args.includes('--remove');
  let key = null;
  if (!remove) {
    key = args[args.indexOf('--key') + 1];
    if (!isKeyFormat(key)) {
      log(`That isn't a Qurren API key (they start with qk_live_). Copy it from ${KEYS_PAGE}, then run: npx qurren setup --key <key>`);
      return 1;
    }
    const v = await verifyKey(key);
    if (v.status === 'refused') {
      log(`That key was refused (revoked, expired or mistyped). Create one at ${KEYS_PAGE}, then run: npx qurren setup --key <new key>`);
      return 1;
    }
    if (v.status === 'unreachable') {
      log(`Couldn't reach ${API} to check the key (${v.why}). Nothing was changed; run the same command again when you're online.`);
      return 1;
    }
  }

  const agents = teamPlan(key, opts);
  const label = key ? `Qurren Team (${maskKey(key)})` : 'the local Qurren server';
  if (!agents.length) {
    log('No supported agent found (Claude Code, Cursor, Codex). Nothing was changed.');
    return 0;
  }
  const todo = agents.filter((a) => a.state === 'todo');
  if (remove && !todo.length && !savedKey()) {
    log('Qurren Team is not set up on this machine. Nothing was changed.');
    return 0;
  }
  if (todo.length) {
    log(key ? `Qurren Team setup for ${maskKey(key)}\n` : 'Qurren Team removal\n');
    for (const a of agents) log(`  ${a.name}: ${a.state === 'todo' ? `will ${a.does}` : a.state === 'done' ? 'already done' : `skipped, ${a.why}`}`);
    if (!args.includes('--yes') && !args.includes('-y')) {
      if (!tty) {
        log(`\nNo terminal to ask in, so nothing changed. Add --yes to run it from a script.`);
        return 0;
      }
      const answer = ((await (io.ask || askLine)(`\n${key ? 'Switch these agents to Qurren Team' : 'Put the local Qurren server back'}? [Y/n] `)) || '').trim().toLowerCase();
      if (answer && answer !== 'y' && answer !== 'yes') {
        log('Nothing changed.');
        return 0;
      }
    }
  }
  const results = teamApply(todo, key, opts);
  if (key) storeKey(key);
  else forgetKey();
  const ok = [...results.filter((r) => r.ok).map((r) => r.a), ...agents.filter((a) => a.state === 'done')];
  if (ok.length) log(`${todo.length ? '\n' : ''}✓ ${names(ok.map((a) => a.name))} ${key ? `now use ${label}. Usage shows at ${DASHBOARD}.` : `use ${label} again; the team key was deleted.`} Restart your agents.`);
  else if (!key) log('✓ The team key was deleted.');
  for (const r of results.filter((x) => !x.ok)) log(`✗ ${r.a.name}: ${r.line}`);
  for (const a of agents.filter((x) => x.state === 'skip')) log(`- ${a.name}: skipped, ${a.why}`);
  const backups = results.filter((r) => r.a.backup).map((r) => tilde(r.a.backup, opts.home));
  if (backups.length) log(`Backups: ${backups.join(', ')}`);
  return results.some((r) => !r.ok) ? 1 : 0;
}
