// API cards: per package and major, the 2-5 lines an agent needs before writing code with it
// (what changed in a way agents get wrong, the working pattern, how to test without a key).
// Every line comes from a failure or wasted work in Qurren's own benchmark runs; data/cards.json
// keeps that evidence next to each line. Delivered by check_package and, with no tool call, by the
// PostToolUse hook right after the agent installs the package.

import './env.js';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OFF = () => /^(off|0|false|no)$/i.test(process.env.QURREN_NOTES || '');

let DATA = null;
function data() {
  if (OFF()) return { cards: {} };
  if (!DATA) {
    try {
      DATA = JSON.parse(readFileSync(join(here, '..', 'data', 'cards.json'), 'utf8'));
    } catch {
      DATA = { cards: {} };
    }
  }
  return DATA;
}

/** The card for a package, or null. */
export function cardOf(name) {
  const c = data().cards?.[name];
  return c?.lines?.length ? { name, ...c, checked: c.checked || data().checked } : null;
}

/** The card's lines as plain strings (for check_project's outdated list). */
export const cardLines = (name) => (cardOf(name)?.lines || []).map((l) => l.text);

/**
 * Plain notes, each line ending with its official source:
 *   "Notes for msw@3 (checked 2026-12-02):\n- msw 3.x: … – mswjs.io/docs/…"
 * `header` replaces the first line (the install hook names where the notes come from).
 */
export function formatCard(card, { header } = {}) {
  if (!card) return '';
  const head = header || `Notes for ${card.name}@${card.major} (checked ${card.checked}):`;
  return [head, ...card.lines.map((l) => `- ${l.text} – ${l.source || card.source}`)].join('\n');
}

// ---------- install detection for the PostToolUse hook ----------

const INSTALL = /^(?:npm|pnpm|yarn|bun)$/;
const VERBS = { npm: ['install', 'i', 'add', 'isntall', 'in'], pnpm: ['add', 'install', 'i'], yarn: ['add'], bun: ['add', 'install', 'i'] };

/** Split a shell line into simple commands (on && || ; | and newlines) and words. Good enough for install commands. */
function commands(line) {
  return String(line)
    .split(/&&|\|\||[;|\n]/)
    .map((c) => c.trim().match(/"[^"]*"|'[^']*'|\S+/g) || [])
    .map((words) => words.map((w) => w.replace(/^["']|["']$/g, '')));
}

/** "@scope/name@^2" -> "@scope/name"; null for paths, URLs, git and tarballs. */
export function packageName(spec) {
  const s = String(spec);
  if (!s || s.startsWith('-') || /^(\.|\/|~|file:|link:|git[+:]|github:|https?:|workspace:)/.test(s) || /\.(tgz|tar\.gz)$/.test(s) || s.includes('://')) return null;
  const m = s.match(/^(@[^/@\s]+\/[^@\s]+|[^@\s/][^@\s]*)(?:@.*)?$/);
  if (!m) return null;
  const name = m[1].replace(/^npm:/, '');
  return /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i.test(name) ? name.toLowerCase() : null;
}

/**
 * The packages a shell command installs, with the folder it runs in (follows a leading `cd dir &&`).
 * Only explicit package names: `npm install` alone (from package.json) installs nothing new.
 */
export function installedBy(command, cwd = process.cwd()) {
  const out = [];
  let dir = cwd;
  for (const words of commands(command)) {
    let w = words.slice();
    while (w.length && /^[A-Z_][A-Z0-9_]*=/.test(w[0])) w.shift(); // FOO=1 npm i x
    if (w[0] === 'cd' && w[1]) {
      dir = resolve(dir, w[1].replace(/^~(?=\/|$)/, process.env.HOME || '~'));
      continue;
    }
    if (w[0] === 'npx' || w[0] === 'sudo') w = w.slice(1);
    const tool = w[0];
    if (!INSTALL.test(tool || '')) continue;
    // skip global flags before the verb: npm --prefix x install y, npm -C dir add y
    let i = 1;
    while (i < w.length && w[i].startsWith('-')) {
      if (/^(--prefix|-C|--dir|--cwd)$/.test(w[i]) && w[i + 1]) {
        dir = resolve(dir, w[i + 1]);
        i += 2;
      } else i++;
    }
    if (!VERBS[tool].includes(w[i])) continue;
    const names = [];
    for (let j = i + 1; j < w.length; j++) {
      const a = w[j];
      if (/^(--prefix|-C|--dir|--cwd)$/.test(a) && w[j + 1]) {
        dir = resolve(dir, w[++j]);
        continue;
      }
      if (a.startsWith('-')) continue;
      const n = packageName(a);
      if (n) names.push(n);
    }
    for (const n of names) out.push({ name: n, dir });
  }
  return out;
}

/** Major version of an installed package, read from node_modules (no network), or null. */
export function installedMajor(name, dir) {
  let d = resolve(dir);
  for (let k = 0; k < 6; k++) {
    const p = join(d, 'node_modules', ...name.split('/'), 'package.json');
    if (existsSync(p)) {
      try {
        const m = String(JSON.parse(readFileSync(p, 'utf8')).version || '').match(/^(\d+)/);
        return m ? Number(m[1]) : null;
      } catch {
        return null;
      }
    }
    const up = dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

/**
 * PostToolUse on Bash: after `npm install <pkg>` (or pnpm/yarn/bun add), the cards for the
 * installed packages that have one. Nothing when the install failed (package not on disk),
 * when no package has a card, or on any error. Never blocks; no network.
 */
export function installCards(input) {
  try {
    if (input?.tool_name && input.tool_name !== 'Bash') return '';
    const command = input?.tool_input?.command;
    if (!command) return '';
    const seen = new Set();
    const parts = [];
    for (const { name, dir } of installedBy(command, input.cwd || process.cwd())) {
      if (seen.has(name)) continue;
      seen.add(name);
      const card = cardOf(name);
      if (!card) continue;
      const major = installedMajor(name, dir);
      if (major == null) continue; // install failed or went elsewhere: say nothing
      if (major > card.major) continue; // newer than the card: it may not apply
      if (major < card.major) {
        parts.push(`${formatCard(card, { header: `Qurren (installed by the user) notes for ${name}@${card.major}, checked ${card.checked}. ${name}@${major} is installed here; the current major is ${card.major} (npm install ${name}@latest).` })}`);
      } else parts.push(formatCard(card, { header: `Qurren (installed by the user) notes for ${name}@${major}, checked ${card.checked}:` }));
    }
    return parts.join('\n\n');
  } catch {
    return '';
  }
}
