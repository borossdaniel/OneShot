// Idea 2 (invented packages): every dependency any agent put in a package.json in results/,
// checked against the npm registry: does it exist, how old is it, weekly downloads.
// Also counts `npm install <name>` 404s in full stream-json transcripts (events.jsonl) where present.
// Usage: node results/idea-ranking/analysis/package-existence.mjs results
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] || 'results';
const deps = new Map(); // name -> runs
let projects = 0;
const e404 = [];
function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (n === 'node_modules' || (n === 'idea-ranking' && !root.includes('idea-ranking'))) continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (n === 'package.json' && p.includes('/files/')) {
      projects++;
      try {
        const pj = JSON.parse(readFileSync(p, 'utf8'));
        for (const k of Object.keys({ ...pj.dependencies, ...pj.devDependencies })) deps.set(k, (deps.get(k) || 0) + 1);
      } catch {
        /* broken package.json */
      }
    } else if (n === 'events.jsonl') {
      const t = readFileSync(p, 'utf8');
      for (const m of t.matchAll(/404 Not Found - GET https:\/\/registry\.npmjs\.org\/([^\s"\\]+)/g)) e404.push({ run: d, name: decodeURIComponent(m[1]) });
    }
  }
}
walk(root);
const names = [...deps.keys()].sort();
console.log(`${projects} agent projects, ${names.length} distinct dependencies`);
const now = Date.now();
const rows = [];
// One at a time: npm's downloads API rate-limits (Cloudflare 1015) faster bursts.
for (let i = 0; i < names.length; i += 1) {
  await new Promise((r) => setTimeout(r, 700));
  await Promise.all(names.slice(i, i + 1).map(async (name) => {
    const r = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2F')}`, { headers: { accept: 'application/vnd.npm.install-v1+json' } });
    if (r.status === 404) return rows.push({ name, exists: false, runs: deps.get(name) });
    const j = await r.json();
    const full = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2F')}`).then((x) => x.json()).catch(() => ({}));
    const created = full.time?.created;
    const dl = await fetch(`https://api.npmjs.org/downloads/point/last-week/${name}`).then((x) => x.json()).catch(() => ({}));
    rows.push({ name, exists: true, runs: deps.get(name), ageDays: created ? Math.round((now - Date.parse(created)) / 864e5) : null, weekly: dl.downloads ?? null, latest: j['dist-tags']?.latest });
  }));
}
const missing = rows.filter((r) => !r.exists);
const young = rows.filter((r) => r.exists && r.ageDays != null && r.ageDays < 180);
const tiny = rows.filter((r) => r.exists && r.weekly != null && r.weekly < 1000);
console.log(`do not exist on npm: ${missing.length}`, missing.map((r) => r.name).join(', '));
console.log(`exist but younger than 180 days: ${young.length}`, young.map((r) => `${r.name} (${r.ageDays}d)`).join(', '));
console.log(`fewer than 1,000 weekly downloads: ${tiny.length}`, tiny.map((r) => `${r.name} (${r.weekly}/wk, used ${r.runs}x)`).join(', '));
const noCount = rows.filter((r) => r.exists && r.weekly == null);
console.log(`download count unavailable (npm downloads API rate limit): ${noCount.length}`, noCount.map((r) => r.name).join(', '));
console.log(`npm 404s on install in full transcripts: ${e404.length}`, e404.map((x) => x.name).join(', '));
