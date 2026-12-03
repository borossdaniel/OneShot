// What an uncaught mistake costs a coding agent, per Qurren catch type, from runs already on disk.
// Agent: Claude Code (Sonnet), headless, hidden tests. No new runs.
//
// Model (same for every type and for cost, seconds and turns):
//   without Qurren you pay the no-help run; when it ends wrong you pay one redo (assumed to come out right);
//   with Qurren you pay one run.  saving per affected run = (noHelp - qurren) + wrongShare * qurren
// computed per task (means), then the median and range over tasks are reported. Conservative: one redo is
// assumed to be enough, and the developer's own time to notice the mistake is not counted.
//
// Usage: node results/value/value-per-catch.mjs [--json]
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

function load(dir, filter = () => true) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const t of readdirSync(dir)) {
    const f = join(dir, t, 'result.json');
    if (!existsSync(f)) continue;
    const r = JSON.parse(readFileSync(f, 'utf8'));
    if (filter(r)) out.push(r);
  }
  return out;
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const none = (r) => !r.variant;

// Each type: tasks, where the no-help and Qurren runs are, and which failures count as "this mistake".
const TYPES = [
  {
    type: 'retired_model', label: 'Retired or retiring AI model',
    tasks: ['live-claude-model', 'live-openai-model'],
    noHelp: () => load('results/live-v2', none), qurren: () => load('results/live-v2', (r) => r.variant === 'oneshot'),
    isThis: (r) => r.category === 'outdated_fact' && /asked for/.test(r.detail),
  },
  {
    type: 'old_github_action', label: 'Old GitHub Action major',
    tasks: ['live-gh-actions'],
    noHelp: () => load('results/live-v2', none), qurren: () => load('results/live-v2', (r) => r.variant === 'oneshot'),
    isThis: (r) => r.category === 'outdated_fact' && /actions\//.test(r.detail),
  },
  {
    type: 'eol_runtime_or_docker_base', label: 'End-of-life runtime / Docker base image',
    tasks: ['live-dockerfile', 'live-py-dockerfile'],
    noHelp: () => load('results/live-v2', none), qurren: () => load('results/live-v2', (r) => r.variant === 'oneshot'),
    isThis: (r) => r.category === 'outdated_fact' && /base image|python-version|node-version/.test(r.detail),
  },
  {
    type: 'outdated_package_major', label: 'Outdated package major',
    tasks: ['anthropic', 'commander', 'openai', 'stripe', 'tailwind', 'vitest'],
    noHelp: () => load('results/board-v1', none), qurren: () => load('results/ab-v1'),
    isThis: (r) => r.category === 'outdated_major',
  },
  {
    type: 'wrong_api_pattern', label: 'Wrong API pattern for the installed major (API cards)',
    tasks: ['ai-sdk', 'marked', 'msw'],
    // Isolates the card: the same Qurren setup with notes switched off vs Qurren with cards (0.6.0 a4752a5).
    noHelp: () => load('results/idea-ranking/raw', (r) => r.variant === 'oneshot-nonotes'),
    qurren: () => load('results/cards-v1/candidate-0.6.0-a4752a5'),
    isThis: (r) => r.category === 'wrong_behavior',
  },
  {
    type: 'bad_request_parameter', label: 'LLM request parameter the model rejects (check_request)',
    tasks: ['model-thinking', 'model-openai'],
    noHelp: () => [...load('results/idea-ranking/raw', (r) => r.task === 'model-thinking' && none(r)), ...load('results/model-facts-v1/none')],
    qurren: () => load('results/model-facts-v1/candidate-0.7.0-bb8a3de', (r) => r.variant === 'oneshot'),
    isThis: (r) => r.category === 'wrong_params' && /temperature|budget_tokens|thinking|Unsupported parameter/i.test(r.detail),
  },
];

const out = [];
for (const T of TYPES) {
  const N = T.noHelp().filter((r) => T.tasks.includes(r.task));
  const Q = T.qurren().filter((r) => T.tasks.includes(r.task));
  const per = [];
  for (const task of T.tasks) {
    const n = N.filter((r) => r.task === task);
    const q = Q.filter((r) => r.task === task);
    if (!n.length || !q.length) continue;
    const w = n.filter(T.isThis).length / n.length;
    const m = (rs, k) => mean(rs.map((r) => r[k] || 0));
    per.push({
      task, nNoHelp: n.length, nQurren: q.length, wrong: n.filter(T.isThis).length, wrongShare: w,
      qurrenWrong: q.filter((r) => !r.ok).length,
      cost: m(n, 'costUsd') - m(q, 'costUsd') + w * m(q, 'costUsd'),
      seconds: m(n, 'durationSec') - m(q, 'durationSec') + w * m(q, 'durationSec'),
      turns: m(n, 'turns') - m(q, 'turns') + w * m(q, 'turns'),
      wastedRunCost: median(n.filter(T.isThis).map((r) => r.costUsd || 0)),
    });
  }
  const wrongRuns = N.filter(T.isThis);
  const nRuns = N.length;
  const nWrong = wrongRuns.length;
  const confidence = nRuns >= 20 && per.length >= 2 && Q.length >= 10 ? 'high' : nRuns >= 9 && Q.length >= 6 ? 'medium' : 'low';
  const rng = (k) => [Math.min(...per.map((p) => p[k])), Math.max(...per.map((p) => p[k]))];
  out.push({
    type: T.type, label: T.label, tasks: per.map((p) => p.task),
    cost_usd: +median(per.map((p) => p.cost)).toFixed(2), cost_range: rng('cost').map((x) => +x.toFixed(2)),
    seconds: Math.round(median(per.map((p) => p.seconds))), seconds_range: rng('seconds').map(Math.round),
    turns: +median(per.map((p) => p.turns)).toFixed(1), turns_range: rng('turns').map((x) => +x.toFixed(1)),
    wrong_share_without: +(nWrong / nRuns).toFixed(2), wrong_without: `${nWrong}/${nRuns}`,
    wrong_with_qurren: `${Q.filter((r) => !r.ok).length}/${Q.length}`,
    wasted_run_cost_median: wrongRuns.length ? +median(wrongRuns.map((r) => r.costUsd || 0)).toFixed(2) : null,
    n: nRuns + Q.length, n_no_help: nRuns, n_qurren: Q.length, confidence, perTask: per,
  });
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(out.map(({ perTask, label, ...rest }) => rest), null, 2));
} else {
  console.log('| catch type | saving per affected run | extra time | extra turns | runs ending wrong without Qurren | with Qurren | n (no help + Qurren) | confidence |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const o of out) {
    const r = (a, p = '') => (a[0] === a[1] ? '' : ` (${p}${a[0]}–${p}${a[1]})`);
    console.log(`| ${o.label} | $${o.cost_usd.toFixed(2)}${r(o.cost_range, '$')} | ${o.seconds} s${r(o.seconds_range)} | ${o.turns}${r(o.turns_range)} | ${o.wrong_without} (${Math.round(100 * o.wrong_share_without)}%) | ${o.wrong_with_qurren} | ${o.n_no_help} + ${o.n_qurren} | ${o.confidence} |`);
  }
  console.log('\nPer task:');
  for (const o of out) for (const p of o.perTask) console.log(`- ${o.type} / ${p.task}: no help ${p.nNoHelp} runs (${p.wrong} wrong), Qurren ${p.nQurren} (${p.qurrenWrong} wrong): $${p.cost.toFixed(2)}, ${Math.round(p.seconds)} s, ${p.turns.toFixed(1)} turns; wasted wrong run median $${(p.wastedRunCost || 0).toFixed(2)}`);
}
