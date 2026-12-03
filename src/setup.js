// `qurren setup`: add Qurren to every coding agent found on this machine, the official way.
//
//   Claude Code  `claude plugin marketplace add` + `claude plugin install` (its own commands)
//   Codex        `codex mcp add` when the CLI is there; otherwise one [mcp_servers.qurren] block
//                appended to ~/.codex/config.toml (backup first, nothing else rewritten)
//   Cursor       one "qurren" entry merged into ~/.cursor/mcp.json (backup first, rest kept)
//   VS Code      found and reported, but not changed: its docs currently name two different
//                config files, so the user adds it by hand
//
// Machines set up before the rename to Qurren have "oneshot" entries (plugin oneshot@oneshot, an
// [mcp_servers.oneshot] block, a "oneshot" server in mcp.json). Setup replaces them with the qurren
// ones, with a backup of every file it edits.
//
// Plan first, then one [Y/n] question. Without a terminal it changes nothing unless --yes is given.
// It never overwrites settings it can't read, never touches agents it doesn't find, and a second
// run changes nothing.

import './env.js';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

export const SERVER = { command: 'npx', args: ['-y', 'qurren@0', 'mcp'] };
export const TOML_BLOCK = '[mcp_servers.qurren]\ncommand = "npx"\nargs = ["-y", "qurren@0", "mcp"]\n';
const HAS_TOML = /^\s*\[\s*mcp_servers\s*\.\s*(?:qurren|"qurren")\s*[\].]/m;
const OLD_TOML = /^\s*\[\s*mcp_servers\s*\.\s*(?:oneshot|"oneshot")\s*[\].]/m;
const OLD_TABLE = /^\s*\[\s*mcp_servers\s*\.\s*(?:oneshot|"oneshot")\s*(?:\]|\.)/;

/** The config without its [mcp_servers.oneshot] table (and sub-tables); everything else kept as written. */
export const dropOldToml = (text) => dropToml(text, OLD_TABLE);

/** The config without the tables whose header matches `table` (and their sub-tables). */
export function dropToml(text, table) {
  const out = [];
  let skipping = false;
  for (const line of text.split('\n')) {
    if (/^\s*\[/.test(line)) skipping = table.test(line);
    if (!skipping) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** Entries an earlier OneShot setup wrote: the "oneshot" key, or any server that runs oneshot-agent. */
const oldServerKeys = (servers) => Object.keys(servers || {}).filter((k) => k === 'oneshot' || /oneshot-agent/.test(JSON.stringify(servers[k])));
// Server lists written as one [mcp_servers] table or an inline table: appending our block could clash.
export const OTHER_TOML_FORM = /^\s*(?:\[\s*mcp_servers\s*\]|mcp_servers\s*=)/m;

/** Path of an executable on PATH, or null. */
export function findOnPath(name, env = process.env, platform = process.platform) {
  const exts = platform === 'win32' ? (env.PATHEXT || '.EXE;.CMD;.BAT').split(';').map((e) => e.toLowerCase()).concat('') : [''];
  for (const dir of (env.PATH || env.Path || '').split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const p = join(dir, name + ext);
      try {
        if (statSync(p).isFile()) return p;
      } catch {
        /* not here */
      }
    }
  }
  return null;
}

export const tilde = (p, home) => (p.startsWith(home) ? '~' + p.slice(home.length) : p);
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');

export function backup(file) {
  let to = `${file}.qurren-backup-${stamp()}`;
  for (let i = 2; existsSync(to); i++) to = `${file}.qurren-backup-${stamp()}-${i}`; // never overwrite an earlier backup
  copyFileSync(file, to);
  return to;
}

function vscodeUserDir(home, platform, env) {
  if (platform === 'darwin') return join(home, 'Library', 'Application Support', 'Code', 'User');
  if (platform === 'win32') return join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'Code', 'User');
  return join(home, '.config', 'Code', 'User');
}

/** What is on this machine, and what setup would do for each agent. Reads only. */
export function plan({ home = homedir(), env = process.env, platform = process.platform, apps = ['/Applications/Cursor.app'], run = defaultRun } = {}) {
  const agents = [];

  // Claude Code
  const claude = findOnPath('claude', env, platform);
  if (claude) {
    const a = { id: 'claude', name: 'Claude Code', found: 'claude on PATH', bin: claude };
    const list = run(claude, ['plugin', 'list', '--json'], env);
    let installed = null;
    let old = false;
    try {
      const plugins = JSON.parse(list.stdout || '[]');
      installed = plugins.some((p) => p.id === 'qurren@qurren');
      old = plugins.some((p) => p.id === 'oneshot@oneshot');
    } catch {
      installed = null;
    }
    if (list.status !== 0 || installed === null) Object.assign(a, { state: 'skip', why: 'could not list Claude Code plugins (`claude plugin list --json` failed)' });
    else {
      const mk = run(claude, ['plugin', 'marketplace', 'list', '--json'], env);
      let hasMarket = false;
      let oldMarket = false;
      try {
        const markets = JSON.parse(mk.stdout || '[]');
        hasMarket = markets.some((m) => m.name === 'qurren');
        oldMarket = markets.some((m) => m.name === 'oneshot');
      } catch {
        /* add it */
      }
      if (installed && !old && !oldMarket) a.state = 'done';
      else {
        a.state = 'todo';
        a.migrate = old || oldMarket;
        a.steps = [
          ...(old ? [['plugin', 'uninstall', 'oneshot@oneshot']] : []),
          ...(oldMarket ? [['plugin', 'marketplace', 'remove', 'oneshot']] : []),
          ...(hasMarket ? [] : [['plugin', 'marketplace', 'add', 'borossdaniel/Qurren']]),
          ...(installed ? [] : [['plugin', 'install', 'qurren@qurren']]),
        ];
        a.does = a.steps.map((s) => `run \`claude ${s.join(' ')}\``).join(', then ');
      }
    }
    agents.push(a);
  } else agents.push({ id: 'claude', name: 'Claude Code', state: 'missing' });

  // Codex
  const codex = findOnPath('codex', env, platform);
  const codexDir = join(home, '.codex');
  if (codex || existsSync(codexDir)) {
    const conf = join(codexDir, 'config.toml');
    const a = { id: 'codex', name: 'Codex', found: codex ? 'codex on PATH' : tilde(codexDir, home), bin: codex, file: conf };
    let text = '';
    let readable = true;
    if (existsSync(conf)) {
      try {
        text = readFileSync(conf, 'utf8');
      } catch {
        readable = false;
      }
    }
    if (!readable) Object.assign(a, { state: 'skip', why: `could not read ${tilde(conf, home)}` });
    else if (OLD_TOML.test(text)) Object.assign(a, { state: 'todo', how: 'file', migrate: true, does: `replace the old [mcp_servers.oneshot] block in ${tilde(conf, home)} with [mcp_servers.qurren] (backup first; nothing else changes)` });
    else if (HAS_TOML.test(text)) a.state = 'done';
    else if (OTHER_TOML_FORM.test(text)) Object.assign(a, { state: 'skip', why: `${tilde(conf, home)} lists its MCP servers in a form Qurren doesn't edit. Left as is; run \`codex mcp add qurren -- npx -y qurren@0 mcp\` or add it by hand` });
    else if (codex) Object.assign(a, { state: 'todo', how: 'cli', does: 'run `codex mcp add qurren -- npx -y qurren@0 mcp`' });
    else Object.assign(a, { state: 'todo', how: 'file', does: `add a [mcp_servers.qurren] block to ${tilde(conf, home)}${text ? ' (backup first; nothing else changes)' : ' (new file)'}` });
    agents.push(a);
  } else agents.push({ id: 'codex', name: 'Codex', state: 'missing' });

  // Cursor
  const cursorDir = join(home, '.cursor');
  const cursorApp = apps.find((p) => existsSync(p));
  if (existsSync(cursorDir) || cursorApp) {
    const file = join(cursorDir, 'mcp.json');
    const a = { id: 'cursor', name: 'Cursor', found: existsSync(cursorDir) ? tilde(cursorDir, home) : cursorApp, file };
    if (!existsSync(file)) Object.assign(a, { state: 'todo', does: `create ${tilde(file, home)} with the qurren server` });
    else {
      let json;
      try {
        json = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        json = undefined;
      }
      const servers = json?.mcpServers;
      if (!json || typeof json !== 'object' || Array.isArray(json) || (servers !== undefined && (typeof servers !== 'object' || servers === null || Array.isArray(servers)))) {
        Object.assign(a, { state: 'skip', why: `${tilde(file, home)} isn't plain JSON Qurren can safely edit (comments or a typo?). Left as is; add the qurren entry by hand` });
      } else if (oldServerKeys(servers).length) Object.assign(a, { state: 'todo', migrate: true, does: `replace the old "oneshot" entry in ${tilde(file, home)} with "qurren" (backup first; everything else kept)` });
      else if (servers?.qurren) a.state = 'done';
      else Object.assign(a, { state: 'todo', does: `add "qurren" to ${tilde(file, home)} (backup first; everything else kept)` });
    }
    agents.push(a);
  } else agents.push({ id: 'cursor', name: 'Cursor', state: 'missing' });

  // VS Code: report only
  const code = findOnPath('code', env, platform);
  const vsDir = vscodeUserDir(home, platform, env);
  if (code || existsSync(vsDir)) agents.push({ id: 'vscode', name: 'VS Code', found: code ? 'code on PATH' : tilde(vsDir, home), state: 'manual', why: 'not changed automatically. Add the JSON from qurren.com (Cursor / MCP) to .mcp.json in your project' });
  else agents.push({ id: 'vscode', name: 'VS Code', state: 'missing' });

  return agents;
}

export function defaultRun(bin, args, env) {
  const r = spawnSync(bin, args, { encoding: 'utf8', env, timeout: 180_000, shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin) });
  return { status: r.status ?? 1, stdout: r.stdout || '', stderr: r.stderr || (r.error ? String(r.error.message) : '') };
}

/** Carry out the 'todo' items. Returns one result line per agent. */
export function apply(agents, { home = homedir(), env = process.env, run = defaultRun } = {}) {
  const results = [];
  for (const a of agents) {
    if (a.state !== 'todo') continue;
    try {
      if (a.id === 'claude') {
        for (const step of a.steps) {
          const r = run(a.bin, step, env);
          if (r.status !== 0) throw new Error(`\`claude ${step.join(' ')}\` failed: ${(r.stderr || r.stdout).trim().split('\n').pop() || 'exit ' + r.status}`);
        }
        results.push({ a, ok: true, line: a.migrate ? 'OneShot plugin replaced by Qurren (tools, the check before "done", instructions)' : 'plugin installed (tools, the check before "done", instructions)' });
      } else if (a.id === 'codex' && a.how === 'cli') {
        const r = run(a.bin, ['mcp', 'add', 'qurren', '--', ...[SERVER.command, ...SERVER.args]], env);
        if (r.status !== 0) throw new Error(`\`codex mcp add\` failed: ${(r.stderr || r.stdout).trim().split('\n').pop() || 'exit ' + r.status}`);
        results.push({ a, ok: true, line: 'qurren MCP server added (codex mcp add)' });
      } else if (a.id === 'codex') {
        mkdirSync(join(home, '.codex'), { recursive: true });
        let saved = null;
        let text = '';
        if (existsSync(a.file)) {
          text = readFileSync(a.file, 'utf8');
          const hadOld = OLD_TOML.test(text);
          if (HAS_TOML.test(text) && !hadOld) {
            results.push({ a, ok: true, line: 'already set up' });
            continue;
          }
          saved = backup(a.file);
          if (hadOld) text = dropOldToml(text);
        }
        if (!HAS_TOML.test(text)) {
          const sep = text && !text.endsWith('\n') ? '\n\n' : text ? '\n' : '';
          text = text + sep + TOML_BLOCK;
        }
        writeFileSync(a.file, text);
        results.push({ a, ok: true, line: `${a.migrate ? 'replaced [mcp_servers.oneshot] with' : 'added'} [mcp_servers.qurren] ${a.migrate ? 'in' : 'to'} ${tilde(a.file, home)}`, backup: saved });
      } else if (a.id === 'cursor') {
        mkdirSync(join(home, '.cursor'), { recursive: true });
        let json = {};
        let saved = null;
        if (existsSync(a.file)) {
          json = JSON.parse(readFileSync(a.file, 'utf8')); // plan() already checked it parses
          const old = oldServerKeys(json.mcpServers);
          if (json.mcpServers?.qurren && !old.length) {
            results.push({ a, ok: true, line: 'already set up' });
            continue;
          }
          saved = backup(a.file);
          for (const k of old) delete json.mcpServers[k];
        }
        json.mcpServers = { ...(json.mcpServers || {}), qurren: { ...SERVER } };
        writeFileSync(a.file, JSON.stringify(json, null, 2) + '\n');
        results.push({ a, ok: true, line: `${a.migrate ? 'replaced "oneshot" with' : 'added'} "qurren" ${a.migrate ? 'in' : 'to'} ${tilde(a.file, home)}`, backup: saved });
      }
    } catch (err) {
      results.push({ a, ok: false, line: err.message });
    }
  }
  return results;
}

export const names = (list) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

/** The whole command. `io` is injectable for tests. */
export async function setup(args = [], io = {}) {
  const log = io.log || ((s) => console.log(s));
  const tty = io.tty ?? (process.stdin.isTTY && process.stdout.isTTY);
  const home = io.home || homedir();
  const opts = { home, env: io.env || process.env, platform: io.platform || process.platform, apps: io.apps, run: io.run };
  if (!opts.apps) delete opts.apps;
  if (!opts.run) delete opts.run;
  const dry = args.includes('--dry-run');
  const yes = args.includes('--yes') || args.includes('-y');

  const agents = plan(opts);
  const found = agents.filter((a) => a.state !== 'missing');
  log('Qurren setup\n');
  if (!found.length) {
    log('No supported agent found (Claude Code, Codex, Cursor, VS Code).\nManual setup for any MCP app: https://www.qurren.com/#install');
    return 0;
  }
  for (const a of found) log(`  found  ${a.name.padEnd(13)}${a.found}`);
  const missing = agents.filter((a) => a.state === 'missing').map((a) => a.name);
  if (missing.length) log(`  not found: ${names(missing)}`);

  const todo = found.filter((a) => a.state === 'todo');
  log('');
  for (const a of found) {
    if (a.state === 'done') log(`  ${a.name}: already set up`);
    else if (a.state === 'todo') log(`  ${a.name}: will ${a.does}`);
    else if (a.state === 'manual') log(`  ${a.name}: ${a.why}`);
    else log(`  ${a.name}: skipped, ${a.why}`);
  }

  if (!todo.length) {
    const done = found.filter((a) => a.state === 'done').map((a) => a.name);
    log(`\n${done.length ? `Qurren is already set up in ${names(done)}. Nothing changed.` : 'Nothing to change.'}`);
    return 0;
  }
  if (dry) {
    log('\nDry run: nothing changed.');
    return 0;
  }
  if (!yes) {
    if (!tty) {
      log('\nNo terminal to ask in, so nothing changed. Run it in a terminal: npx -y qurren setup (or add --yes)');
      return 0;
    }
    const answer = ((await (io.ask || askLine)(`\nAdd Qurren to ${names(todo.map((a) => a.name))}? [Y/n] `)) || '').trim().toLowerCase();
    if (answer && answer !== 'y' && answer !== 'yes') {
      log('Nothing changed.');
      return 0;
    }
  }

  const results = apply(todo, opts);
  const failed = results.filter((r) => !r.ok);
  if (io.afterApply) await io.afterApply();
  log(`\n${failed.length ? 'Done, with problems.' : 'Done.'} Restart your agents.`);
  for (const r of results) log(`  ${r.ok ? '✓' : '✗'} ${r.a.name}: ${r.line}`);
  for (const a of found.filter((x) => x.state === 'done')) log(`  ✓ ${a.name}: already set up`);
  const backups = results.filter((r) => r.backup).map((r) => tilde(r.backup, home));
  if (backups.length) log(`Backups of the files changed: ${backups.join(', ')}`);
  return failed.length ? 1 : 0;
}

export async function askLine(q) {
  const { createInterface } = await import('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(q);
  } catch {
    return 'n'; // Ctrl+D / Ctrl+C: change nothing
  } finally {
    rl.close();
  }
}
