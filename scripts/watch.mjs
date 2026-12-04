#!/usr/bin/env node
// Daily watcher: compares live sources and what Qurren users share with Qurren's own data, and
// writes a review queue. Nothing changes by itself: each item is a proposal a person approves.
//
//   node scripts/watch.mjs                 print the review queue (Markdown)
//   node scripts/watch.mjs --json          the same as JSON
//   node scripts/watch.mjs --issue         create or update the "Review queue" GitHub issue (gh CLI)
//
// Checks:
//  1. Providers' deprecation pages: model names mentioned there that data/retirements.json lacks.
//  2. Newest models in the official SDK lists (via the hosted facts) vs data/models.json.
//  3. Shared data (qurren.com/api/data?detail=1, private: needs SHARED_DATA_SECRET in the environment;
//     without it this part is skipped with a note), the error-driven part:
//     - packages agents keep getting wrong with no "known agent mistake" note yet,
//     - values flagged on many machines but never fixed (likely a false positive or intended),
//     - agents with tool errors or that rarely follow version advice (instructions to tune).

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => JSON.parse(readFileSync(join(root, 'data', f), 'utf8'));
const SITE = process.env.ONESHOT_SITE || 'https://www.qurren.com';
const get = async (url, as = 'json', extra = {}) => {
  const r = await fetch(url, { headers: { 'user-agent': 'oneshot-watch', ...extra }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return as === 'json' ? r.json() : r.text();
};

const MODEL_ID = /\b((?:claude-[a-z0-9.-]*\d[a-z0-9.-]*)|(?:gpt-\d[a-z0-9.-]*)|(?:o\d(?:-(?:mini|pro|preview|deep-research)(?:-\d{4}-\d{2}-\d{2})?)?)|(?:text-embedding-[a-z0-9-]+)|(?:dall-e-\d)|(?:tts-1(?:-hd)?)|(?:whisper-1)|(?:chatgpt-4o-latest))\b/g;

/** Model names on the providers' deprecation pages. Page anchors ("claude-opus-3-model") are skipped. */
export function modelsOnPage(html, current = new Set()) {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
  const ids = new Set();
  for (const m of text.matchAll(MODEL_ID)) {
    const id = m[1].replace(/[.-]+$/, '');
    if (id.length <= 3 || /-(models?|and|completions)\b|-and-/.test(id) || /\d[a-z]$/.test(id.replace(/-(mini|pro|preview|latest|hd)$/, ''))) continue;
    if (!current.has(id)) ids.add(id);
  }
  return ids;
}

/**
 * What changed on the deprecation pages since the last run: names that weren't there before and
 * aren't in data/retirements.json yet. `seen` is the previous run's list (null on the first run).
 */
export async function deprecationProposals(retire = read('retirements.json'), fetchText = (u) => get(u, 'text'), seen = null, current = new Set()) {
  const known = new Set(retire.models.map((m) => m.model));
  const out = [];
  const nowSeen = {};
  for (const [provider, url] of Object.entries(retire.sources || {})) {
    let ids;
    try {
      ids = modelsOnPage(await fetchText(url), current);
    } catch (err) {
      out.push({ type: 'source-unreachable', provider, url, detail: `${provider} deprecation page could not be read: ${err.message}` });
      nowSeen[provider] = seen?.[provider] || [];
      continue;
    }
    nowSeen[provider] = [...ids].sort();
    if (!seen?.[provider]) continue; // first run: remember the page, nothing to compare yet
    const before = new Set(seen[provider]);
    const fresh = [...ids].filter((id) => !before.has(id) && !known.has(id)).sort();
    if (fresh.length) out.push({ type: 'retirement-check', provider, url, models: fresh, detail: `New on the ${provider} deprecation page since the last check: probably a new retirement. Add the date and replacement to data/retirements.json.` });
  }
  return { items: out, seen: nowSeen };
}

export function modelProposals(models = read('models.json'), hosted = null) {
  const out = [];
  for (const [prov, p] of Object.entries(hosted?.models?.providers || {})) {
    const mine = models.providers?.[prov]?.newest || [];
    const live = p.newest || [];
    const added = live.filter((x) => !mine.includes(x));
    if (added.length) out.push({ type: 'newest-model', provider: prov, models: added, detail: `The official ${prov} SDK lists ${added.join(', ')} as newest, but data/models.json (the offline fallback) doesn't.` });
  }
  return out;
}

export function sharedProposals(shared, notes = read('cards.json').cards || {}) {
  const out = [];
  if (!shared?.live) return out;
  for (const it of shared.items || []) {
    if (it.kind === 'package' && it.system === 'npm' && !notes[it.name]) {
      out.push({ type: 'agent-mistake-note', name: it.name, detail: `Agents wrote ${it.name} major ${it.wroteMost} (current ${it.current}) on ${it.machines} machines. Add an API card for it to data/cards.json (each line from a real failure).` });
    }
    if (it.machines >= 5 && it.fixedOn === 0) {
      out.push({ type: 'possible-false-positive', name: it.name, detail: `${it.name} ${it.wroteMost ?? ''} was flagged on ${it.machines} machines and never fixed. A false positive, or kept on purpose? Check the rule.` });
    }
  }
  for (const a of shared.agents || []) {
    if (a.errors > 0) out.push({ type: 'agent-errors', name: a.agent, detail: `${a.errors} Qurren tool error(s) on ${a.agent}. Look for a compatibility problem.` });
    if (a.lookups >= 10 && a.followedRate != null && a.followedRate < 60) out.push({ type: 'agent-instructions', name: a.agent, detail: `${a.agent} followed Qurren's version advice in only ${a.followedRate}% of ${a.lookups} lookups. Try clearer instructions for this agent.` });
    const used = Object.keys(a.toolDays || {});
    if (a.machines >= 3 && used.length && !used.includes('current_facts')) out.push({ type: 'agent-tools', name: a.agent, detail: `${a.agent} never calls current_facts. Its MCP instructions may need to name it more directly.` });
  }
  return out;
}

export function toMarkdown(items, when = new Date().toISOString().slice(0, 10)) {
  if (!items.length) return `Nothing to review (${when}). Sources, models and shared data all match Qurren's data.`;
  const title = { 'retirement-check': 'Retirements to check', 'newest-model': 'New models', 'agent-mistake-note': 'Notes to write (agents keep getting these wrong)', 'possible-false-positive': 'Possible false positives', 'agent-errors': 'Agent compatibility', 'agent-instructions': 'Agent instructions to tune', 'agent-tools': 'Agent instructions to tune', 'source-unreachable': 'Sources that failed' };
  const groups = {};
  for (const it of items) (groups[title[it.type] || it.type] ||= []).push(it);
  const L = [`Automatic review queue, ${when}. Tick an item when it's done; nothing changes without a person.`, ''];
  for (const [g, list] of Object.entries(groups)) {
    L.push(`### ${g}`);
    for (const it of list) L.push(`- [ ] ${it.detail}${it.models ? `\n  ${it.models.map((m) => `\`${m}\``).join(' ')}` : ''}${it.url ? `\n  Source: ${it.url}` : ''}`);
    L.push('');
  }
  return L.join('\n');
}

const MARK = /<!-- oneshot-watch-seen:([A-Za-z0-9+/=]+) -->/;

async function main() {
  const args = process.argv.slice(2);
  const title = 'Review queue (automatic)';
  const repo = process.env.GITHUB_REPOSITORY || 'borossdaniel/Qurren';
  let issue = null;
  let seen = null;
  if (args.includes('--issue')) {
    const list = JSON.parse(execFileSync('gh', ['issue', 'list', '-R', repo, '--state', 'open', '--search', `"${title}" in:title`, '--json', 'number,body'], { encoding: 'utf8' }) || '[]');
    issue = list[0] || null;
    const m = issue?.body?.match(MARK);
    if (m) seen = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
  }
  const secret = process.env.SHARED_DATA_SECRET;
  const [hosted, shared] = await Promise.all([
    get(`${SITE}/facts.json`).catch(() => null),
    secret ? get(`${SITE}/api/data?detail=1`, 'json', { authorization: `Bearer ${secret}` }).catch(() => null) : null,
  ]);
  const models = read('models.json');
  const current = new Set(Object.values(hosted?.models?.providers || models.providers || {}).flatMap((p) => [...(p.newest || []), ...(p.alsoCurrent || [])]));
  const dep = await deprecationProposals(read('retirements.json'), undefined, seen, current);
  const items = [...dep.items, ...modelProposals(models, hosted), ...sharedProposals(shared)];
  if (args.includes('--json')) return console.log(JSON.stringify({ items, seen: dep.seen }, null, 2));
  const md = toMarkdown(items) + (secret ? '' : '\n\nShared data skipped: set SHARED_DATA_SECRET to include it.') + (seen ? '' : '\n\nFirst run: the deprecation pages are remembered now; changes show up from the next run.');
  if (!args.includes('--issue')) return console.log(md);
  const body = `${md}\n\n<sub>Written by scripts/watch.mjs (daily GitHub Action).</sub>\n<!-- oneshot-watch-seen:${Buffer.from(JSON.stringify(dep.seen)).toString('base64')} -->`;
  if (issue) execFileSync('gh', ['issue', 'edit', String(issue.number), '-R', repo, '--body', body], { stdio: 'inherit' });
  else execFileSync('gh', ['issue', 'create', '-R', repo, '--title', title, '--body', body], { stdio: 'inherit' });
  console.log(`${items.length} item(s) in the review queue.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
