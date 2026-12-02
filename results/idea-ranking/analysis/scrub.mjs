// Remove local details from published raw data: the machine's user name and home folder, temp and
// scratch folder paths, and e-mail addresses (npm maintainer data printed by `npm view`).
// Usage: node results/idea-ranking/analysis/scrub.mjs <results folder>   (e.g. results/idea-ranking, results/cards-v1)
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';

const root = process.argv[2] || 'results/idea-ranking';
const user = userInfo().username;
const rules = [
  [/\/(?:private\/)?tmp\/claude-\d+\/[^\s"'\\]*?\/scratchpad\/oneshot/g, '<oneshot>'],
  [/\/(?:private\/)?tmp\/claude-\d+\/[^\s"'\\]*/g, '<tmp>'],
  [/\/(?:private\/)?var\/folders\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+\/T/g, '<tmp>'],
  [/\/(?:private\/)?var\/folders\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+-T(?=[-/])/g, '<tmp>'],
  [/-private-var-folders-[A-Za-z0-9_-]+?-T-/g, '-tmp-'],
  [new RegExp(homedir().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '~'],
  [new RegExp(`-Users-${user}-`, 'g'), '-Users-user-'],
  [new RegExp(`\\b${user}\\b`, 'g'), 'user'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>'],
];
let files = 0;
let changed = 0;
function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(json|jsonl|txt|md|mjs|js|tsv|html|css)$/.test(n) || !n.includes('.')) {
      files++;
      const s = readFileSync(p, 'utf8');
      let t = s;
      for (const [re, rep] of rules) t = t.replace(re, rep);
      if (t !== s) {
        writeFileSync(p, t);
        changed++;
      }
    }
  }
}
for (const sub of ['raw', 'raw-invalid']) if (existsSync(join(root, sub))) walk(join(root, sub));
if (!existsSync(join(root, 'raw'))) walk(root); // any other results folder: scrub all of it
console.log(`scrubbed ${changed} of ${files} files`);
