// Compare a candidate OneShot version with the baseline on the cards task set, and apply the ship rule:
// ship if cost per correct result drops on at least 4 of 6 tasks AND no task gets less accurate
// (fewer correct runs). Cost per correct = cost of ALL runs ÷ correct runs; time likewise.
// Usage: node results/cards-v1/compare.mjs results/cards-v1/baseline-0.5.3 results/cards-v1/candidate-<v>
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const TASKS = ['ai-sdk', 'marked', 'msw', 'next16', 'tailwind', 'express'];
const [baseDir, candDir] = process.argv.slice(2);
function load(dir) {
  const by = {};
  if (!dir || !existsSync(dir)) return by;
  for (const t of readdirSync(dir)) {
    const f = join(dir, t, 'result.json');
    if (!existsSync(f)) continue;
    const r = JSON.parse(readFileSync(f, 'utf8'));
    (by[r.task] ??= []).push(r);
  }
  return by;
}
function stats(rs = []) {
  const ok = rs.filter((r) => r.ok).length;
  const cost = rs.reduce((s, r) => s + (r.costUsd || 0), 0);
  const sec = rs.reduce((s, r) => s + r.durationSec, 0);
  return { n: rs.length, ok, cpc: ok ? cost / ok : Infinity, tpc: ok ? sec / ok : Infinity, versions: [...new Set(rs.map((r) => r.addon?.version || r.oneshot))].join('/'), fails: rs.filter((r) => !r.ok).map((r) => r.category) };
}
const B = load(baseDir);
const C = load(candDir);
const f = (x, d = 2) => (isFinite(x) ? x.toFixed(d) : '∞');
console.log('| task | baseline correct | candidate correct | baseline $/correct | candidate $/correct | change | baseline s/correct | candidate s/correct |');
console.log('|---|---|---|---|---|---|---|---|');
let cheaper = 0;
let lessAccurate = [];
let complete = true;
for (const t of TASKS) {
  const b = stats(B[t]);
  const c = stats(C[t]);
  if (!b.n || !c.n) complete = false;
  const ch = b.cpc && isFinite(b.cpc) && isFinite(c.cpc) ? (100 * (c.cpc - b.cpc)) / b.cpc : NaN;
  if (c.n && c.cpc < b.cpc) cheaper++;
  if (c.n && b.n && c.ok / c.n < b.ok / b.n) lessAccurate.push(t);
  console.log(`| ${t} | ${b.ok}/${b.n}${b.fails.length ? ` (${b.fails.join(', ')})` : ''} | ${c.ok}/${c.n}${c.fails.length ? ` (${c.fails.join(', ')})` : ''} | $${f(b.cpc)} | $${f(c.cpc)} | ${isNaN(ch) ? '–' : (ch > 0 ? '+' : '') + ch.toFixed(0) + '%'} | ${f(b.tpc, 0)} | ${f(c.tpc, 0)} |`);
}
const pool = (S) => {
  const rs = TASKS.flatMap((t) => S[t] || []);
  return stats(rs);
};
const pb = pool(B);
const pc = pool(C);
console.log(`| **all 6** | ${pb.ok}/${pb.n} | ${pc.ok}/${pc.n} | $${f(pb.cpc)} | $${f(pc.cpc)} | ${isFinite(pb.cpc) && isFinite(pc.cpc) ? (((pc.cpc - pb.cpc) / pb.cpc) * 100).toFixed(0) + '%' : '–'} | ${f(pb.tpc, 0)} | ${f(pc.tpc, 0)} |`);
console.log(`\nbaseline version(s): ${pb.versions}; candidate version(s): ${pc.versions || '–'}`);
console.log(`Ship rule: cheaper per correct result on ${cheaper}/6 tasks (need ≥4); less accurate on: ${lessAccurate.join(', ') || 'none'}.`);
console.log(complete ? (cheaper >= 4 && !lessAccurate.length ? 'VERDICT: SHIP' : 'VERDICT: DO NOT SHIP (yet)') : 'VERDICT: incomplete data');
