// What Qurren did for you, and (only if you opt in) anonymous sharing of what agents got wrong.
//
// Local log: ~/.qurren/events.jsonl. Always on (turn off with QURREN_LOG=off), never leaves
// your machine unless sharing is on. `qurren stats` reads it.
//
// Sharing: OFF unless you turn it on (`qurren share on`, or QURREN_SHARE=1). Only a
// whitelisted summary is sent: the kind of value (package / model / GitHub Action / runtime),
// its public name, the version written, the current version, whether it was later fixed, which
// Qurren tool saw it, which agent ran it, Qurren's version and the day. Never code, file paths,
// repo or project names, private package names or team rules. `qurren share preview`
// prints exactly what would be sent. Totals are public at qurren.com/data; the detail stays private.

import './env.js';
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

// Read the version without importing runner.js, so this file also works inside the website's functions.
const VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return '0';
  }
})();

// ~/.qurren; a machine that used OneShot before the rename keeps its ~/.oneshot (log, sharing choice, ID).
const HOME = () => {
  if (process.env.QURREN_HOME) return process.env.QURREN_HOME;
  const now = join(homedir(), '.qurren');
  const before = join(homedir(), '.oneshot');
  return !existsSync(now) && existsSync(before) ? before : now;
};
export const qurrenHome = HOME;
const LOG = () => join(HOME(), 'events.jsonl');
const CONF = () => join(HOME(), 'config.json');
const PROJ = () => join(HOME(), 'projects.json');
const EVENTS_URL = () => process.env.QURREN_EVENTS_URL || 'https://www.qurren.com/api/events';
const MAX_LOG = 5 * 1024 * 1024;
const logOff = () => /^(off|0|false|no)$/i.test(process.env.QURREN_LOG || '');

function readJson(p, fallback) {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
}
function writeJson(p, v, { mode } = {}) {
  mkdirSync(HOME(), { recursive: true, ...(mode ? { mode: 0o700 } : {}) });
  if (mode && existsSync(p)) {
    // writeFileSync's mode only applies to a new file: tighten an existing one before writing to it.
    try {
      chmodSync(p, mode);
    } catch {
      /* not supported here (Windows): fine */
    }
  }
  writeFileSync(p, JSON.stringify(v, null, 2) + '\n', mode ? { mode } : undefined);
}
// config.json can hold a team API key (qurren setup --key): only this user may read it.
const CONF_MODE = 0o600;

export function config() {
  const c = readJson(CONF(), {});
  if (!c.installId) {
    c.installId = randomUUID();
    try {
      writeJson(CONF(), c, { mode: CONF_MODE });
    } catch {
      /* read-only home: fine */
    }
  }
  return c;
}
export function saveConfig(patch) {
  const c = { ...config(), ...patch };
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete c[k];
  writeJson(CONF(), c, { mode: CONF_MODE });
  return c;
}

/** true / false / null (never asked). The env var wins over the saved choice. */
export function shareState() {
  const env = process.env.QURREN_SHARE;
  if (env) return /^(1|on|true|yes)$/i.test(env);
  const s = config().share;
  return typeof s === 'boolean' ? s : null;
}

/** Which agent is running Qurren. MCP clients tell us their name; otherwise, environment hints. */
export function detectAgent(clientName = '') {
  const n = String(clientName).toLowerCase();
  const known = [['claude', 'claude-code'], ['cursor', 'cursor'], ['codex', 'codex'], ['windsurf', 'windsurf'], ['gemini', 'gemini'], ['copilot', 'copilot'], ['vscode', 'vscode'], ['visual studio code', 'vscode'], ['zed', 'zed'], ['cline', 'cline']];
  for (const [k, v] of known) if (n.includes(k)) return v;
  const e = process.env;
  if (e.GITHUB_ACTIONS === 'true') return 'ci';
  if (e.CLAUDECODE === '1' || e.CLAUDE_CODE_ENTRYPOINT) return 'claude-code';
  if (Object.keys(e).some((k) => k.startsWith('CURSOR_'))) return 'cursor';
  if (Object.keys(e).some((k) => k.startsWith('CODEX_'))) return 'codex';
  if (e.GEMINI_CLI) return 'gemini';
  return process.stdout.isTTY ? 'terminal' : 'unknown';
}

export function record(type, data = {}) {
  if (logOff()) return;
  try {
    mkdirSync(HOME(), { recursive: true });
    if (existsSync(LOG()) && statSync(LOG()).size > MAX_LOG) trimLog();
    appendFileSync(LOG(), JSON.stringify({ t: new Date().toISOString(), type, ...data }) + '\n');
  } catch {
    /* never let the log break a check */
  }
}

function trimLog() {
  const lines = readFileSync(LOG(), 'utf8').split('\n').filter(Boolean);
  const keep = lines.slice(-Math.floor(lines.length / 2));
  writeFileSync(LOG(), keep.join('\n') + '\n');
  const c = config();
  // Everything before the kept half has either been sent or will never be: start counting again.
  saveConfig({ sentLines: Math.max(0, (c.sentLines || 0) - (lines.length - keep.length)) });
}

export function readLog() {
  try {
    return readFileSync(LOG(), 'utf8').split('\n').filter(Boolean).map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    }).filter(Boolean);
  } catch {
    return [];
  }
}

const projectKey = (dir) => createHash('sha256').update(resolve(dir)).digest('hex').slice(0, 16);

/** One finding → a small record with the public facts only (no file, no line, no project). */
function findingOf(f) {
  if (f.kind === 'team-rule') return null; // a company's own rules stay private
  if (f.kind === 'github-action') {
    const [name, ref] = String(f.found).split('@');
    return { kind: 'action', name, found: ref, current: String(f.fix).split('@')[1] || null, level: f.level };
  }
  if (f.kind === 'runtime') {
    const s = String(f.found);
    const name = /python/i.test(s) ? 'python' : 'node';
    return { kind: 'runtime', name, found: (s.match(/(\d+(?:\.\d+)?)/) || [])[1] || s, current: (String(f.fix).match(/(\d+(?:\.\d+)?)/) || [])[1] || null, level: f.level };
  }
  if (/^model/.test(f.kind)) return { kind: 'model', name: f.found, found: f.found, current: f.fix, level: f.level, retired: f.kind === 'model-retired' || undefined, retiring: f.kind === 'model-retiring' || undefined };
  return null;
}
const pkgOf = (o) => ({ kind: 'package', system: o.system || 'npm', name: o.name, found: String(o.declaredMajor ?? ''), current: String(o.latestMajor ?? ''), level: 'warning' });
const keyOf = (x) => [x.kind, x.system || '', x.name, x.found].join('|');

/**
 * Log what a project check found, and which earlier findings in the same project are gone now
 * (the agent fixed them after Qurren pointed them out). Returns { found, fixed }.
 */
export function recordCheck(dir, rep, { tool = 'cli', agent = detectAgent() } = {}) {
  if (logOff() || !rep) return { found: [], fixed: [] };
  const found = [...(rep.facts || []).map(findingOf), ...(rep.outdated || []).map(pkgOf)].filter(Boolean);
  const uniq = [...new Map(found.map((x) => [keyOf(x), x])).values()];
  const pk = projectKey(dir);
  const projects = readJson(PROJ(), {});
  const before = projects[pk];
  const now = new Set(uniq.map(keyOf));
  // Only count a fix when the last check of this project was recent (same piece of work).
  const recent = before && Date.now() - Date.parse(before.at) < 7 * 864e5;
  const fixed = recent ? (before.items || []).filter((x) => !now.has(keyOf(x))) : [];
  // Log each finding once per piece of work, not on every re-check.
  const seen = new Set(recent ? (before.items || []).map(keyOf) : []);
  for (const x of uniq) if (!seen.has(keyOf(x))) record('found', { ...x, tool, agent, project: pk });
  for (const x of fixed) record('fixed', { ...x, tool, agent, project: pk });
  // Did the agent follow Qurren's advice? A package it looked up in the last 2 days is now on the current major.
  const since = Date.now() - 2 * 864e5;
  const asked = new Set(readLog().filter((e) => e.type === 'lookup' && Date.parse(e.t) >= since).map((e) => `${e.system}|${e.name}`));
  const already = new Set((before?.followed || []));
  const followed = [];
  for (const c of rep.checked || []) {
    const k = `${c.system || 'npm'}|${c.name}`;
    if (asked.has(k) && !already.has(k) && c.declaredMajor != null && c.declaredMajor === c.latestMajor) {
      followed.push(k);
      record('followed', { kind: 'package', system: c.system || 'npm', name: c.name, found: String(c.declaredMajor), current: String(c.latestMajor), tool, agent, project: pk });
    }
  }
  record('check', { tool, agent, project: pk, found: uniq.length, fixed: fixed.length });
  try {
    projects[pk] = { at: new Date().toISOString(), items: uniq, followed: [...already, ...followed] };
    const keys = Object.keys(projects);
    if (keys.length > 500) for (const k of keys.sort((a, b) => projects[a].at.localeCompare(projects[b].at)).slice(0, keys.length - 500)) delete projects[k];
    writeJson(PROJ(), projects);
  } catch {
    /* fine */
  }
  return { found: uniq, fixed };
}

// ---------- sharing ----------

const SAFE_NAME = /^(@[a-z0-9][\w.-]{0,100}\/)?[a-z0-9][\w.-]{0,100}$/i;
const SAFE_ACTION = /^[a-z0-9][\w.-]{0,60}\/[a-z0-9][\w.-]{0,100}$/i;
const SAFE_VER = /^[\w.+-]{0,40}$/;
// No ':' allowed: fine-tuned model IDs (ft:gpt-4o:acme:...) contain an organisation name.
const MODEL = /^(claude|gpt|o\d|chatgpt|gemini|text-embedding|dall-e|whisper|tts|davinci|babbage|mistral|llama)[\w.-]{0,80}$/i;

const TOOL_NAMES = ['current_facts', 'check_package', 'check_project', 'stop_hook', 'cli_check'];

/** The exact shape that leaves the machine. Anything that doesn't fit the whitelist is dropped. */
export function toShared(e) {
  if (!['found', 'fixed', 'lookup', 'followed', 'call', 'error'].includes(e.type)) return null;
  const out = { day: String(e.t || '').slice(0, 10), type: e.type, kind: e.kind, name: e.name, tool: e.tool, agent: e.agent };
  if (e.type === 'call' || e.type === 'error') {
    // Which Qurren tools each agent uses, and which fail: only our own tool names.
    if (e.kind !== 'tool' || !TOOL_NAMES.includes(e.name)) return null;
  } else if (e.kind === 'package') {
    if (!SAFE_NAME.test(e.name || '') || !['npm', 'pypi'].includes(e.system)) return null;
    out.system = e.system;
  } else if (e.kind === 'model') {
    if (!MODEL.test(e.name || '')) return null;
  } else if (e.kind === 'action') {
    if (!SAFE_ACTION.test(e.name || '')) return null;
  } else if (e.kind === 'runtime') {
    if (!['node', 'python'].includes(e.name)) return null;
  } else return null;
  for (const k of ['found', 'current']) {
    if (e[k] == null || e[k] === '') continue;
    const v = String(e[k]);
    if (e.kind === 'model' ? !MODEL.test(v) : !SAFE_VER.test(v)) return null;
    out[k] = v;
  }
  if (e.level === 'error' || e.level === 'warning') out.level = e.level;
  if (e.retired) out.retired = true;
  if (e.retiring) out.retiring = true;
  if (!/^[a-z-]{1,20}$/.test(out.tool || '') || !/^[a-z-]{1,20}$/.test(out.agent || '')) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.day)) return null;
  return out;
}

/** Events not sent yet, in the shape they'd be sent. */
export function pendingShared() {
  const lines = readLog();
  const start = Math.min(config().sentLines || 0, lines.length);
  return { events: lines.slice(start).map(toShared).filter(Boolean), upTo: lines.length };
}

export const installHash = () => createHash('sha256').update(`qurren:${config().installId}`).digest('hex').slice(0, 24);

/** Send what's pending if sharing is on. Never throws, gives up after a few seconds. */
export async function flush({ force = false, timeoutMs = 3000 } = {}) {
  if (shareState() !== true) return { sent: 0, skipped: 'sharing is off' };
  const c = config();
  if (!force && c.sentAt && Date.now() - Date.parse(c.sentAt) < 10 * 60 * 1000) return { sent: 0, skipped: 'sent recently' };
  const { events, upTo } = pendingShared();
  if (!events.length) {
    saveConfig({ sentLines: upTo });
    return { sent: 0 };
  }
  let sent = 0;
  try {
    for (let i = 0; i < events.length; i += 200) {
      const batch = events.slice(i, i + 200);
      const r = await fetch(EVENTS_URL(), {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': `qurren/${VERSION}` },
        body: JSON.stringify({ v: 1, install: installHash(), client: VERSION, events: batch }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!r.ok) throw new Error(`server answered ${r.status}`);
      sent += batch.length;
    }
    saveConfig({ sentLines: upTo, sentAt: new Date().toISOString(), sentTotal: (c.sentTotal || 0) + sent });
    return { sent };
  } catch (err) {
    return { sent, error: err.message };
  }
}

// ---------- stats ----------

export function stats({ days = 7 } = {}) {
  const all = readLog();
  const since = days ? Date.now() - days * 864e5 : 0;
  const rows = all.filter((e) => Date.parse(e.t) >= since);
  const count = (type) => rows.filter((e) => e.type === type);
  const found = count('found');
  const fixed = count('fixed');
  const by = (list, f) => Object.entries(list.reduce((m, e) => ((m[f(e)] = (m[f(e)] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
  return {
    days,
    checks: count('check').length,
    lookups: count('lookup').length,
    followed: count('followed').length,
    found: found.length,
    fixed: fixed.length,
    retiredModels: fixed.filter((e) => e.retired || e.retiring).length,
    projects: new Set(rows.filter((e) => e.project).map((e) => e.project)).size,
    topFixed: by(fixed, (e) => `${e.name}${e.found && e.kind !== 'model' ? ` ${e.found}` : ''} → ${e.current}`).slice(0, 5),
    byAgent: by(count('check'), (e) => e.agent),
    share: shareState(),
    sentTotal: config().sentTotal || 0,
  };
}

export function formatStats(s) {
  const span = s.days ? `the last ${s.days} days` : 'all time';
  if (!s.checks && !s.lookups) return `Qurren hasn't run on this machine in ${span} yet. It logs here when your agent uses it (or when you run qurren check).`;
  const L = [];
  L.push(`Qurren on this machine, ${span}:`);
  L.push(`  ${s.fixed} outdated value${s.fixed === 1 ? '' : 's'} fixed after Qurren flagged them${s.retiredModels ? ` (${s.retiredModels} retired or retiring AI model${s.retiredModels === 1 ? '' : 's'})` : ''}`);
  L.push(`  ${s.found} outdated value${s.found === 1 ? '' : 's'} found in ${s.projects} project${s.projects === 1 ? '' : 's'}, over ${s.checks} check${s.checks === 1 ? '' : 's'}`);
  L.push(`  ${s.lookups} lookup${s.lookups === 1 ? '' : 's'} of current versions before writing code${s.followed ? `; ${s.followed} package${s.followed === 1 ? '' : 's'} then written on the current major` : ''}`);
  if (s.topFixed.length) L.push('', 'Fixed most often:', ...s.topFixed.map(([k, n]) => `  ${k}${n > 1 ? ` (${n}×)` : ''}`));
  if (s.byAgent.length) L.push('', `Checks by agent: ${s.byAgent.map(([a, n]) => `${a} ${n}`).join(', ')}`);
  L.push('', 'In our benchmark, getting it right the first time took 31% less time and 33% less cost than an agent looking things up on the web.');
  L.push(s.share === true
    ? `Sharing is on: ${s.sentTotal} anonymous corrections shared so far. Thank you. See qurren.com/data.`
    : 'Help the public data on which versions agents get wrong: qurren share on (anonymous, opt-in; preview with qurren share preview).');
  return L.join('\n');
}
