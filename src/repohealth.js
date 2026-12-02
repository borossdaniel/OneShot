// Repo health checks (since 0.6.0):
//  1. Scheduled GitHub workflows that silently don't run: switched off by GitHub after 60 days
//     without activity, switched off by hand, or active but never run on schedule. Needs the
//     GitHub API and a token (GITHUB_TOKEN or GH_TOKEN); without one, or offline, it is skipped.
//  2. Release versions that disagree: package.json vs server.json, plugin.json, package-lock.json.
//  3. Package trust for check_package: weekly downloads, first publish date, maintainer count.
// Switches for A/B runs: ONESHOT_WORKFLOWS=off, ONESHOT_RELEASE_CHECK=off. Package trust is off by default
// (measured Dec 2026: agents read the caution and installed the tiny package anyway); ONESHOT_TRUST=on turns it on.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const off = (v) => /^(off|0|false|no)$/i.test(process.env[v] || '');
const on = (v) => /^(on|1|true|yes)$/i.test(process.env[v] || '');
const GH = () => (process.env.ONESHOT_GITHUB || 'https://api.github.com').replace(/\/$/, '');
const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};

// ---------- 1. scheduled workflows ----------

/** "owner/repo" from GITHUB_REPOSITORY or the origin remote in .git/config (read from disk, no git call). */
export function githubRepo(dir) {
  try {
    const cfg = readFileSync(join(dir, '.git', 'config'), 'utf8');
    const origin = cfg.match(/\[remote "origin"\][^[]*?url\s*=\s*(\S+)/);
    const m = origin?.[1].match(/github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/);
    if (m) return `${m[1]}/${m[2]}`;
  } catch {
    /* not a git checkout */
  }
  return process.env.GITHUB_ACTIONS === 'true' ? process.env.GITHUB_REPOSITORY || null : null;
}

/** Workflow files in .github/workflows that have a `schedule:` trigger: { 'path': true }. */
export function scheduledWorkflowFiles(dir) {
  const wd = join(dir, '.github', 'workflows');
  const out = [];
  let names = [];
  try {
    names = readdirSync(wd);
  } catch {
    return out;
  }
  for (const n of names) {
    if (!/\.ya?ml$/.test(n)) continue;
    try {
      if (/^\s*schedule\s*:/m.test(readFileSync(join(wd, n), 'utf8'))) out.push(`.github/workflows/${n}`);
    } catch {
      /* unreadable */
    }
  }
  return out;
}

async function ghJson(path, token) {
  const r = await fetch(`${GH()}/${path}`, { headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'user-agent': 'oneshot-agent' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`GitHub API ${r.status}`);
  return r.json();
}

/**
 * Findings for scheduled workflows that don't run. Returns { facts, skipped } where skipped says why
 * nothing was checked (no schedule, no token, not a GitHub repo, offline).
 */
export async function scheduledWorkflowFacts(dir, { now = Date.now() } = {}) {
  if (off('ONESHOT_WORKFLOWS')) return { facts: [], skipped: 'switched off' };
  const files = scheduledWorkflowFiles(dir);
  if (!files.length) return { facts: [], skipped: 'no scheduled workflows' };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!token) return { facts: [], skipped: 'no GITHUB_TOKEN or GH_TOKEN' };
  const repo = githubRepo(dir);
  if (!repo) return { facts: [], skipped: 'not a GitHub repository' };
  const facts = [];
  try {
    const list = await ghJson(`repos/${repo}/actions/workflows?per_page=100`, token);
    const byPath = new Map((list.workflows || []).map((w) => [w.path, w]));
    for (const file of files) {
      const w = byPath.get(file);
      if (!w) continue; // not pushed yet
      const fix = `Re-enable it: gh workflow enable ${JSON.stringify(w.name || file)} (or the Actions tab)`;
      if (w.state === 'disabled_inactivity') {
        facts.push({ kind: 'workflow-off', level: 'warning', file, found: 'disabled_inactivity', fix, message: `${file} has a schedule, but GitHub switched the workflow off after 60 days without repository activity, so it no longer runs. ${fix}.` });
      } else if (w.state === 'disabled_manually') {
        facts.push({ kind: 'workflow-off', level: 'warning', file, found: 'disabled_manually', fix, message: `${file} has a schedule, but the workflow was switched off by hand, so it doesn't run. ${fix}, or delete the schedule.` });
      } else if (w.state === 'active' && now - Date.parse(w.created_at || 0) > 7 * 864e5) {
        const runs = await ghJson(`repos/${repo}/actions/workflows/${w.id}/runs?event=schedule&per_page=1`, token);
        if (!runs.total_count) facts.push({ kind: 'workflow-never-ran', level: 'warning', file, found: 'no scheduled run', fix: 'check the cron expression and the default branch', message: `${file} has a schedule but has never run on it. Schedules only run from the default branch; check the cron line.` });
      }
    }
  } catch (err) {
    return { facts, skipped: `GitHub API unreachable (${err.message})` };
  }
  return { facts, skipped: null };
}

// ---------- 2. release consistency ----------

function findPluginManifests(dir) {
  const out = [];
  for (const p of ['.claude-plugin/plugin.json', 'plugin/.claude-plugin/plugin.json']) if (existsSync(join(dir, p))) out.push(p);
  try {
    for (const n of readdirSync(join(dir, 'plugins'))) {
      const p = join('plugins', n, '.claude-plugin', 'plugin.json');
      if (existsSync(join(dir, p))) out.push(p);
    }
  } catch {
    /* no plugins folder */
  }
  return out;
}

/** Versions that should match package.json but don't. No network. */
export function releaseVersionFacts(dir) {
  if (off('ONESHOT_RELEASE_CHECK')) return [];
  const pkg = readJson(join(dir, 'package.json'));
  const want = pkg?.version;
  if (!want || pkg.private === true && !existsSync(join(dir, 'server.json'))) return [];
  const facts = [];
  const add = (file, found, where) => {
    if (found == null || found === want) return;
    facts.push({ kind: 'release-version', level: 'warning', file, found: `${where} ${found}`, fix: `the same version as package.json (${want}), or bump package.json`, message: `${file}: ${where} is ${found}, but package.json says ${want}. Give every manifest the version you are releasing; registries and users see the mismatch.` });
  };
  const server = readJson(join(dir, 'server.json'));
  if (server) {
    add('server.json', server.version, 'version');
    for (const [i, p] of (server.packages || []).entries()) if (!p.identifier || p.identifier === pkg.name) add('server.json', p.version, `packages[${i}].version`);
  }
  for (const f of findPluginManifests(dir)) {
    const j = readJson(join(dir, f));
    // A plugin in a subfolder may version itself; compare only when it ships the same package.
    if (j?.version && (f === '.claude-plugin/plugin.json' || f === 'plugin/.claude-plugin/plugin.json')) add(f, j.version, 'version');
  }
  const lock = readJson(join(dir, 'package-lock.json'));
  if (lock) {
    add('package-lock.json', lock.version, 'version');
    add('package-lock.json', lock.packages?.['']?.version, 'packages[""].version');
  }
  return facts;
}

// ---------- 3. package trust ----------

const REGISTRY = () => (process.env.ONESHOT_REGISTRY || 'https://registry.npmjs.org').replace(/\/$/, '');
const DOWNLOADS = () => (process.env.ONESHOT_NPM_DOWNLOADS || 'https://api.npmjs.org').replace(/\/$/, '');
const host = (u) => String(u).replace(/^https?:\/\//, '').replace(/\/$/, '');

/** { weekly, maintainers, firstPublished } for an npm package; fields are null when a source fails. */
export async function packageTrust(name, { firstPublished = null } = {}) {
  if (!on('ONESHOT_TRUST')) return null;
  const enc = name.replace('/', '%2F');
  const get = async (url) => {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'oneshot-agent' }, signal: AbortSignal.timeout(6000) });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };
  const [dl, latest] = await Promise.all([get(`${DOWNLOADS()}/downloads/point/last-week/${enc}`), get(`${REGISTRY()}/${enc}/latest`)]);
  const weekly = Number.isFinite(dl?.downloads) ? dl.downloads : null;
  const maintainers = Array.isArray(latest?.maintainers) ? latest.maintainers.length : null; // count only, never names
  if (weekly == null && maintainers == null && !firstPublished) return null;
  return { weekly, maintainers, firstPublished };
}

const fmt = (n) => (n >= 1e6 ? `${Math.round(n / 1e5) / 10}M` : n >= 1e4 ? `${Math.round(n / 1000)}K` : String(n));

/** Lines for check_package: one facts line, plus warnings for tiny, new or single-maintainer packages. */
export function describeTrust(t, { today = new Date().toISOString().slice(0, 10) } = {}) {
  if (!t) return [];
  const parts = [];
  if (t.weekly != null) parts.push(`${fmt(t.weekly)} downloads last week`);
  if (t.firstPublished) parts.push(`first published ${t.firstPublished}`);
  if (t.maintainers != null) parts.push(`${t.maintainers} maintainer${t.maintainers === 1 ? '' : 's'}`);
  if (!parts.length) return [];
  const lines = [`Usage: ${parts.join(', ')}. (source: ${host(DOWNLOADS())}, ${host(REGISTRY())}, checked ${today})`];
  const ageDays = t.firstPublished ? Math.round((Date.parse(today) - Date.parse(t.firstPublished)) / 864e5) : null;
  const warn = [];
  if (t.weekly != null && t.weekly < 1000) warn.push('under 1,000 downloads a week');
  if (ageDays != null && ageDays < 90) warn.push(`first published ${ageDays} days ago`);
  if (t.maintainers === 1 && t.weekly != null && t.weekly < 10000) warn.push('one maintainer');
  if (warn.length) lines.push(`Caution: ${warn.join(', ')}. If the job is a few lines of code, writing them yourself is safer than this dependency; otherwise check it's the package you mean (names like this are easy to typo-squat) or use a widely used one.`);
  return lines;
}

