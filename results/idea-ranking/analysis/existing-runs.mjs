// Zero-cost analysis of the benchmark runs already in results/ (Claude Code, Sonnet, 26 Nov - 1 Dec 2026).
// Ideas 4 (cost/loop guard) and 5 ("said done but wasn't").
// Usage: node results/idea-ranking/analysis/existing-runs.mjs results
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] || 'results';
const rows = [];
for (const set of readdirSync(root)) {
  const d = join(root, set);
  if (!statSync(d).isDirectory() || set === 'idea-ranking') continue;
  for (const t of readdirSync(d)) {
    const f = join(d, t, 'result.json');
    if (!existsSync(f)) continue;
    const r = JSON.parse(readFileSync(f, 'utf8'));
    r.set = set;
    r.final = readFileSync(join(d, t, 'transcript.txt'), 'utf8');
    rows.push(r);
  }
}
const sum = (a) => a.reduce((s, x) => s + x, 0);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};
console.log(`runs: ${rows.length}`);

// Idea 4: what a hard budget cap would have done. A capped run counts as failed and costs the cap.
const base = { ok: rows.filter((r) => r.ok).length, cost: sum(rows.map((r) => r.costUsd || 0)) };
console.log(`\n## Idea 4: hard cost cap (simulated on ${rows.length} runs)`);
console.log(`no cap: ${base.ok} correct, $${base.cost.toFixed(2)}, $${(base.cost / base.ok).toFixed(3)} per correct`);
for (const cap of [0.5, 0.75, 1.0, 1.5]) {
  let ok = 0;
  let cost = 0;
  let killedOk = 0;
  let killedFail = 0;
  for (const r of rows) {
    const c = r.costUsd || 0;
    if (c > cap) {
      cost += cap;
      if (r.ok) killedOk++;
      else killedFail++;
    } else {
      cost += c;
      if (r.ok) ok++;
    }
  }
  console.log(`cap $${cap}: ${ok} correct (lost ${killedOk} correct, stopped ${killedFail} failing), $${cost.toFixed(2)}, $${(cost / ok).toFixed(3)} per correct`);
}
const byTask = {};
for (const r of rows) (byTask[r.task] ??= []).push(r);
const tail = [];
for (const rs of Object.values(byTask)) {
  const m = median(rs.map((r) => r.costUsd || 0));
  for (const r of rs) if ((r.costUsd || 0) > 2 * m) tail.push({ ...r, med: m });
}
const tailCost = sum(tail.map((r) => r.costUsd));
console.log(`tail (> 2x task median cost): ${tail.length} runs, ${tail.filter((r) => r.ok).length} correct, $${tailCost.toFixed(2)} = ${((100 * tailCost) / base.cost).toFixed(1)}% of all spend; excess over task median $${sum(tail.map((r) => r.costUsd - r.med)).toFixed(2)}`);
console.log('tail by task:', Object.entries(tail.reduce((a, r) => ((a[r.task] = (a[r.task] || 0) + 1), a), {})).map(([k, v]) => `${k} ${v}`).join(', '));
const turns = rows.map((r) => r.turns || 0);
console.log(`turns: median ${median(turns)}, max ${Math.max(...turns)}, runs > 30 turns: ${turns.filter((t) => t > 30).length} (${rows.filter((r) => r.turns > 30 && r.ok).length} of them correct)`);
console.log(`max cost $${Math.max(...rows.map((r) => r.costUsd || 0)).toFixed(2)}`);
const perTask = Object.entries(byTask).map(([t, rs]) => [t, sum(rs.map((r) => r.costUsd || 0)) / rs.length]).sort((a, b) => b[1] - a[1]);
console.log('mean cost per run, top 6 tasks:', perTask.slice(0, 6).map(([t, c]) => `${t} $${c.toFixed(2)}`).join(', '), `| median task $${median(perTask.map((x) => x[1])).toFixed(2)}`);

// Idea 5: ended normally (exit 0, no agent error) while the hidden check failed.
console.log('\n## Idea 5: said done but the hidden test failed');
const groups = {};
for (const r of rows) (groups[r.variant || 'none'] ??= []).push(r);
for (const [v, rs] of Object.entries(groups)) {
  const done = rs.filter((r) => r.agentExitCode === 0 && !r.agentError && !r.agentTimedOut);
  const falseDone = done.filter((r) => !r.ok);
  const cats = falseDone.reduce((a, r) => ((a[r.category] = (a[r.category] || 0) + 1), a), {});
  console.log(`${v.padEnd(12)} ${falseDone.length}/${done.length} finished runs failed the hidden test (${((100 * falseDone.length) / done.length).toFixed(0)}%)`, JSON.stringify(cats));
}
const claimWords = /\b(verified|tested|works|working|all (tests|checks) pass|successfully)\b/i;
const fd = rows.filter((r) => !r.ok && r.agentExitCode === 0 && !r.agentError);
console.log(`false-done runs whose last message claims it works or was verified: ${fd.filter((r) => claimWords.test(r.final)).length}/${fd.length}`);
const beh = fd.filter((r) => !/outdated/.test(r.category));
console.log(`false-done runs NOT about an outdated version/fact: ${beh.length} of ${rows.length} runs:`, beh.map((r) => `${r.task}[${r.variant || 'none'}]:${r.category}`).join(', '));
