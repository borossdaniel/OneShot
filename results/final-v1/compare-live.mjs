// Overall selling-point table: the six live-facts tasks.
//   no help / "look it up" (CLAUDE.md line, web allowed) / OneShot 0.4.x: results/live-v2 (10 runs per task, late Nov)
//   OneShot final (0.9.0, all features): results/final-v1/oneshot-* (3 runs per task, 2 Dec)
// Cost per correct result = cost of all runs / correct runs; time likewise.
// Usage: node results/final-v1/compare-live.mjs [<extra results dir> <label>]
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const TASKS = ['live-claude-model', 'live-openai-model', 'live-gh-actions', 'live-dockerfile', 'live-py-ci', 'live-py-dockerfile'];
function load(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const t of readdirSync(dir)) {
    const f = join(dir, t, 'result.json');
    if (existsSync(f)) out.push(JSON.parse(readFileSync(f, 'utf8')));
  }
  return out;
}
const live = load('results/live-v2');
const finalDir = existsSync('results/final-v1') ? readdirSync('results/final-v1').filter((d) => d.startsWith('oneshot-')).map((d) => join('results/final-v1', d)) : [];
const fin = finalDir.flatMap(load);
// Optional extra arm: node compare-live.mjs <results dir> <label>
const extraDir = process.argv[2];
const extraLabel = process.argv[3] || extraDir;
const extra = (extraDir ? load(extraDir) : []).filter((r) => TASKS.includes(r.task)); // live tasks only
const arms = {
  'no help': live.filter((r) => !r.variant),
  'look it up (web)': live.filter((r) => r.variant === 'oneline-all'),
  'OneShot 0.4.x': live.filter((r) => r.variant === 'oneshot'),
  'OneShot final (0.9.0)': fin,
  ...(extraDir ? { [extraLabel]: extra } : {}),
};
const st = (rs) => {
  const ok = rs.filter((r) => r.ok).length;
  const cost = rs.reduce((s, r) => s + (r.costUsd || 0), 0);
  const sec = rs.reduce((s, r) => s + r.durationSec, 0);
  return { n: rs.length, ok, cpc: ok ? cost / ok : Infinity, tpc: ok ? sec / ok : Infinity, cpr: rs.length ? cost / rs.length : 0 };
};
const f = (x, d = 2) => (isFinite(x) ? x.toFixed(d) : '–');
console.log('| setup | runs | correct | cost / correct | time / correct | cost / run |');
console.log('|---|---|---|---|---|---|');
for (const [k, rs] of Object.entries(arms)) {
  const s = st(rs);
  console.log(`| ${k} | ${s.n} | ${s.ok}/${s.n} (${s.n ? Math.round((100 * s.ok) / s.n) : 0}%) | $${f(s.cpc)} | ${f(s.tpc, 0)} s | $${f(s.cpr)} |`);
}
console.log('\nPer task, correct (cost / correct):');
console.log(`| task | ${Object.keys(arms).join(' | ')} |`);
console.log(`|---|${Object.keys(arms).map(() => '---').join('|')}|`);
for (const t of TASKS) {
  console.log(`| ${t} | ${Object.values(arms).map((rs) => { const s = st(rs.filter((r) => r.task === t)); return s.n ? `${s.ok}/${s.n} ($${f(s.cpc)})` : '–'; }).join(' | ')} |`);
}
