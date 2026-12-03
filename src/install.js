// `qurren init`: add Qurren to a project for Claude Code (and other agents):
//   .mcp.json             -> the check_package / check_project tools
//   .claude/settings.json -> a Stop hook that blocks "done" when this turn added an outdated dependency or value,
//                            and a PostToolUse hook that shows the API card of a package right after it's installed
//   CLAUDE.md / AGENTS.md -> one line telling any agent to check versions first
// `qurren hook`: the hooks themselves (Stop, SessionStart, PostToolUse).

import './env.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { scanProjectFacts } from './livefacts.js';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkProject, formatProjectReport, readDependencySpecs } from './advisor.js';

const BIN = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'qurren.js');
export const agentLine = (checkCmd = 'npx qurren check') =>
  `Before adding or upgrading a dependency, run \`${checkCmd} <package>\` (or the qurren check_package tool) and install the version it reports. Before writing AI model names, GitHub Actions versions, Node/Python versions or Docker base images, use the qurren current_facts tool (or \`${checkCmd.replace(/ check$/, ' facts')}\`). Never write these from memory.`;
export const AGENT_LINE = agentLine();

// PostToolUse runs after every Bash command, so a tiny shell filter decides first: only commands that
// look like an install start Qurren at all (no npx start-up cost on ls, cat, node ...). Always exits 0.
export const installHookCommand = (inner) =>
  `sh -c 'i=$(cat); case "$i" in *"npm i"*|*"npm add"*|*"yarn add"*|*"bun add"*) printf "%s" "$i" | ${inner};; esac; exit 0'`;

// SessionEnd only matters in team mode (it sends the session's run report), so a shell filter starts
// Qurren only when a key is set in the environment or saved in the config. Always exits 0.
export const sessionEndHookCommand = (inner) =>
  `sh -c 'i=$(cat); if [ -n "$QURREN_API_KEY$ONESHOT_API_KEY" ] || grep -qs apiKey "\${QURREN_HOME:-$HOME/.qurren}/config.json" "$HOME/.oneshot/config.json"; then printf "%s" "$i" | ${inner}; fi; exit 0'`;

// Projects set up before the rename to Qurren have "oneshot" entries; init replaces them.
const isOld = (v) => /oneshot-agent|bin\/oneshot\.js/.test(JSON.stringify(v));
const OLD_LINE = /^.*\b(?:npx oneshot-agent check|oneshot check_package tool)\b.*$/m;

function readJson(p) {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return {};
  }
}

/** local: point at this checkout (for tests and before the npm package exists). */
export function init(dir = process.cwd(), { local = false } = {}) {
  const cmd = local ? { command: process.execPath, args: [BIN] } : { command: 'npx', args: ['-y', 'qurren'] };
  const hookCmd = local ? `"${process.execPath}" "${BIN}" hook` : 'npx -y qurren hook';
  const line = local ? agentLine(`node "${BIN}" check`) : AGENT_LINE;
  const done = [];

  const mcpPath = join(dir, '.mcp.json');
  const mcp = readJson(mcpPath);
  const servers = { ...(mcp.mcpServers || {}) };
  const oldKeys = Object.keys(servers).filter((k) => k === 'oneshot' || isOld(servers[k]));
  for (const k of oldKeys) delete servers[k];
  mcp.mcpServers = { ...servers, qurren: { command: cmd.command, args: [...cmd.args, 'mcp'] } };
  writeFileSync(mcpPath, JSON.stringify(mcp, null, 2) + '\n');
  done.push(`.mcp.json: qurren MCP server${oldKeys.length ? ' (replaced the old oneshot entry)' : ''}`);

  const setPath = join(dir, '.claude', 'settings.json');
  mkdirSync(dirname(setPath), { recursive: true });
  const settings = readJson(setPath);
  settings.hooks = settings.hooks || {};
  // Drop hooks an earlier OneShot init added (they run oneshot-agent).
  let replacedHooks = 0;
  for (const ev of ['Stop', 'SessionStart', 'PostToolUse', 'SessionEnd']) {
    if (!Array.isArray(settings.hooks[ev])) continue;
    const kept = settings.hooks[ev].filter((h) => !isOld(h));
    replacedHooks += settings.hooks[ev].length - kept.length;
    settings.hooks[ev] = kept;
  }
  const stop = (settings.hooks.Stop = settings.hooks.Stop || []);
  if (!JSON.stringify(stop).includes('qurren')) stop.push({ hooks: [{ type: 'command', command: hookCmd, timeout: 30 }] });
  const start = (settings.hooks.SessionStart = settings.hooks.SessionStart || []);
  if (!JSON.stringify(start).includes('qurren')) start.push({ hooks: [{ type: 'command', command: hookCmd, timeout: 15 }] });
  const post = (settings.hooks.PostToolUse = settings.hooks.PostToolUse || []);
  if (!JSON.stringify(post).includes('qurren')) post.push({ matcher: 'Bash', hooks: [{ type: 'command', command: installHookCommand(hookCmd), timeout: 15 }] });
  // Team mode only (qurren setup --key): reports the session's numbers when it ends. Does nothing without a key.
  const end = (settings.hooks.SessionEnd = settings.hooks.SessionEnd || []);
  if (!JSON.stringify(end).includes('qurren')) end.push({ hooks: [{ type: 'command', command: sessionEndHookCommand(hookCmd), timeout: 10 }] });
  writeFileSync(setPath, JSON.stringify(settings, null, 2) + '\n');
  done.push(`.claude/settings.json: Stop hook that catches outdated versions the agent adds (older ones never block), and API cards right after an install${replacedHooks ? ' (replaced the old oneshot hooks)' : ''}`);

  for (const f of ['CLAUDE.md', 'AGENTS.md']) {
    const p = join(dir, f);
    const cur = existsSync(p) ? readFileSync(p, 'utf8') : '';
    if (OLD_LINE.test(cur)) {
      writeFileSync(p, cur.replace(OLD_LINE, line));
      done.push(`${f}: replaced the old OneShot line`);
      continue;
    }
    if (cur.includes('qurren check')) continue;
    if (f === 'AGENTS.md' && !existsSync(p)) continue; // only touch AGENTS.md if the project uses it
    writeFileSync(p, (cur && !cur.endsWith('\n') ? cur + '\n' : cur) + (cur ? '\n' : '') + line + '\n');
    done.push(`${f}: one line on checking versions`);
  }
  return done;
}

/** `init --codex`: only the instruction line in AGENTS.md (created if missing). Touches nothing else. */
export function initAgents(dir = process.cwd()) {
  const p = join(dir, 'AGENTS.md');
  const cur = existsSync(p) ? readFileSync(p, 'utf8') : '';
  if (OLD_LINE.test(cur)) {
    writeFileSync(p, cur.replace(OLD_LINE, AGENT_LINE));
    return ['AGENTS.md: replaced the old OneShot line'];
  }
  if (cur.includes('qurren check')) return [];
  writeFileSync(p, (cur && !cur.endsWith('\n') ? cur + '\n' : cur) + (cur ? '\n' : '') + AGENT_LINE + '\n');
  return [`AGENTS.md: one line on checking versions${cur ? '' : ' (new file)'}`];
}

// The hook only blocks for what changed since the last snapshot (taken at session start and at every
// stop). Outdated things that were already in the project never block: an older project would
// otherwise hit a wall after every message. They are mentioned once per project, without blocking.

/** Each finding as a key without line numbers (edits move lines), numbered when the same value repeats. */
export function factKeys(facts = []) {
  const seen = {};
  return facts.map((f) => {
    const k = `${f.kind || ''}|${f.file || ''}|${f.found || f.message || ''}`;
    seen[k] = (seen[k] || 0) + 1;
    return `${k}#${seen[k]}`;
  });
}

async function hookStore() {
  const { qurrenHome } = await import('./usage.js');
  const file = join(qurrenHome(), 'hook-state.json');
  let all = {};
  try {
    all = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    /* first run */
  }
  return {
    get: (dir) => all[dir] || null,
    set: (dir, s) => {
      all[dir] = { ...s, at: new Date().toISOString() };
      const keys = Object.keys(all);
      if (keys.length > 500) for (const k of keys.sort((a, b) => (all[a].at < all[b].at ? -1 : 1)).slice(0, keys.length - 500)) delete all[k];
      mkdirSync(qurrenHome(), { recursive: true });
      writeFileSync(file, JSON.stringify(all) + '\n');
    },
  };
}

/** Which findings are new since the snapshot. Without a snapshot nothing counts as new. */
export function newSince(rep, prev) {
  const outdated = prev?.deps ? rep.outdated.filter((o) => prev.deps[`${o.system}:${o.name}`] !== o.range) : [];
  const facts = rep.facts || [];
  const before = new Set(prev?.facts || []);
  const keys = factKeys(facts);
  const newFacts = prev?.facts ? facts.filter((_, i) => !before.has(keys[i])) : [];
  return { outdated, facts: newFacts, older: rep.outdated.length - outdated.length + facts.length - newFacts.length };
}

/** SessionStart: remember the project as it is, so only this session's changes can block. Prints nothing. */
async function sessionStart(dir) {
  const store = await hookStore();
  const prev = store.get(dir);
  let facts = prev?.facts ?? null;
  try {
    const scanned = await Promise.race([scanProjectFacts(dir), new Promise((r) => setTimeout(() => r(null), 8000).unref())]);
    if (scanned) facts = factKeys(scanned);
  } catch {
    /* keep the earlier snapshot */
  }
  store.set(dir, { ...prev, deps: readDependencySpecs(dir), facts });
  return { code: 0, message: '' };
}

/** Claude Code hook. Stop: exit 2 with a reason (fed back to Claude) when this turn added something outdated. */
export async function stopHook(stdinText) {
  let input = {};
  try {
    input = JSON.parse(stdinText || '{}');
  } catch {
    /* no input */
  }
  const dir = resolve(input.cwd || process.cwd());
  // Team mode (qurren setup --key): which sessions use Qurren, and the run reports. Nothing here without a key.
  const team = (await import('./team.js')).teamKey() ? await import('./runs.js') : null;
  if (input.hook_event_name === 'SessionEnd') {
    if (team) await team.endSession(input);
    return { code: 0, message: '' };
  }
  if (team && input.hook_event_name === 'SessionStart') {
    let s = null;
    try {
      s = await team.ensureRun(input.session_id);
      await team.sendReports(); // earlier sessions whose end was missed
    } catch {
      /* never block the start */
    }
    if (s?.use_qurren === false) return { code: 0, message: '' }; // holdout: Qurren stays out of this session
  }
  if (team && team.isHoldout(input.session_id)) {
    if (input.hook_event_name === 'Stop') team.noteStop(input);
    return { code: 0, message: '' }; // holdout: no cards, no check, never blocks
  }
  if (team && input.hook_event_name !== 'PostToolUse' && input.hook_event_name !== 'SessionStart') team.noteStop(input);
  if (input.hook_event_name === 'PostToolUse') {
    // API cards for what was just installed. Read from disk only; never blocks, silent on any problem.
    try {
      const { installCards } = await import('./cards.js');
      const additionalContext = installCards(input);
      if (!additionalContext) return { code: 0, message: '' };
      try {
        (await import('./usage.js')).record('call', { kind: 'tool', name: 'install_card', tool: 'hook', agent: 'claude-code' });
      } catch {
        /* fine */
      }
      return { code: 0, message: '', stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext } }) };
    } catch {
      return { code: 0, message: '' };
    }
  }
  try {
    if (input.hook_event_name === 'SessionStart') return await sessionStart(dir);
  } catch {
    return { code: 0, message: '' };
  }
  if (input.stop_hook_active) return { code: 0, message: '' }; // already blocked once this turn: don't loop
  try {
    const rep = await checkProject(dir, { workflows: false }); // the hook stays local: no GitHub API on every stop
    const { recordCheck, flush } = await import('./usage.js');
    recordCheck(dir, rep, { tool: 'hook' });
    await flush({ timeoutMs: 2000 }).catch(() => {});
    const store = await hookStore();
    const prev = store.get(dir);
    const fresh = newSince(rep, prev);
    const noteNow = fresh.older > 0 && !prev?.notedAt;
    store.set(dir, { deps: readDependencySpecs(dir), facts: factKeys(rep.facts || []), notedAt: prev?.notedAt || (noteNow ? new Date().toISOString() : undefined) });
    if (rep.found && (fresh.outdated.length || fresh.facts.length)) {
      const older = fresh.older ? `\n(Only what changed this turn. ${fresh.older} older outdated item${fresh.older === 1 ? ' is' : 's are'} already in this project and won't block: npx qurren check lists them.)` : '';
      return { code: 2, message: `Qurren: ${formatProjectReport({ ...rep, outdated: fresh.outdated, facts: fresh.facts })}${older}` };
    }
    if (noteNow) {
      const names = rep.outdated.slice(0, 3).map((o) => `${o.name} ${o.range}`).concat((rep.facts || []).slice(0, 3 - Math.min(3, rep.outdated.length)).map((f) => f.found)).filter(Boolean);
      const systemMessage = `Qurren: this project already has ${fresh.older} outdated dependenc${fresh.older === 1 ? 'y or value' : 'ies or values'}${names.length ? ` (${names.join(', ')}${fresh.older > names.length ? ', …' : ''})` : ''}. They don't block your agent; Qurren only stops it for what it adds or changes. See them all: npx qurren check`;
      return { code: 0, message: '', stdout: JSON.stringify({ systemMessage }) };
    }
    return { code: 0, message: '' };
  } catch {
    try {
      (await import('./usage.js')).record('error', { kind: 'tool', name: 'stop_hook', tool: 'hook', agent: 'claude-code' });
    } catch {
      /* fine */
    }
    return { code: 0, message: '' }; // never block the agent because Qurren itself failed
  }
}
